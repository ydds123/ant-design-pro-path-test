/**
 * 流程审批集中页与可参与审批人员的数据组装（Q03 第 2 节）。
 * 只做读模型与纯规则调用，所有入口由 service/workflow.ts 用 run() 包装。
 */
import { DASH } from '../../shared/format';
import { DEFAULT_WORKFLOW_STATUS_LABELS } from '../constants';
import {
  allowedOps,
  canSeeRecord,
  isPendingTaskForUser,
  latestInstanceOf,
} from '../rules/dataScope';
import { formatFieldValue, formatSystemValue } from '../rules/fieldDisplay';
import { currentSnapshotOf } from '../rules/publishPreview';
import { normalizeSingleLine } from '../rules/valueRules';
import { resolveAssignees } from '../rules/workflowAssignees';
import { docOps, isEditableStage } from '../rules/workflowOps';
import {
  type NodeCandidatePage,
  ServiceError,
  type WorkflowDocFilters,
  type WorkflowDocPage,
  type WorkflowDocQuery,
  type WorkflowDocRow,
  type WorkflowDocTab,
} from '../serviceContract';
import type {
  ConfigSnapshot,
  DemoState,
  ID,
  LedgerFunction,
  LedgerRecord,
  User,
  WorkflowAction,
} from '../types';

const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_RECORD = '记录已删除';
const FORBIDDEN_DETAIL = '当前无权查看该记录的审批记录';
const NOT_FOUND_NODE = '审批节点不存在';

export const WORKFLOW_DOC_TABS: readonly WorkflowDocTab[] = [
  'draft',
  'started',
  'todo',
  'done',
  'all',
];

const DONE_ACTIONS = new Set<WorkflowAction['action']>([
  'approve',
  'back',
  'terminate',
  'transfer',
]);

interface DocCandidate {
  row: WorkflowDocRow;
  tabs: Record<WorkflowDocTab, boolean>;
}

function emptyTabs(): Record<WorkflowDocTab, boolean> {
  return { draft: false, started: false, todo: false, done: false, all: false };
}

function displayContext(
  state: DemoState,
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
) {
  return {
    users: state.platform.users,
    depts: state.platform.depts,
    currentVersion: ledger.currentVersion,
    optionSources: state.platform.optionSources,
    statusSourceId: snapshot.workflow.statusSourceId,
  };
}

function isEmptyDisplay(text: string): boolean {
  return text.length === 0 || text === DASH;
}

/**
 * 单据名称 / 编号 / 所属部门按流程配置 document 取字段显示值；
 * 字段缺失或值为空时返回 null，由调用方按契约注释回退。
 */
function documentDisplayValue(
  state: DemoState,
  snapshot: ConfigSnapshot,
  record: LedgerRecord,
  fieldId: ID | null,
): string | null {
  if (!fieldId) {
    return null;
  }
  const field = snapshot.form.fields[fieldId];
  if (!field) {
    return null;
  }
  const ctx = displayContext(state, ledgerOfRecord(state, record), snapshot);
  const text =
    field.type === 'system'
      ? formatSystemValue(field.systemKey, record, ctx)
      : formatFieldValue(field, record.values[field.id], ctx);
  return isEmptyDisplay(text) ? null : text;
}

function ledgerOfRecord(
  state: DemoState,
  record: LedgerRecord,
): LedgerFunction {
  const ledger = state.ledgers.find((item) => item.id === record.ledgerId);
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  return ledger;
}

function statusOf(
  state: DemoState,
  snapshot: ConfigSnapshot,
  statusOptionId: ID | null,
): WorkflowDocRow['status'] {
  if (!statusOptionId) {
    return null;
  }
  const source = state.platform.optionSources.find(
    (item) => item.id === snapshot.workflow.statusSourceId,
  );
  const option = source?.items.find((item) => item.id === statusOptionId);
  return {
    optionId: statusOptionId,
    label:
      option?.label ??
      DEFAULT_WORKFLOW_STATUS_LABELS[statusOptionId] ??
      statusOptionId,
    color: option?.color ?? 'default',
  };
}

function buildCandidates(
  state: DemoState,
  terminal: 'web' | 'app',
  user: User,
): DocCandidate[] {
  const candidates: DocCandidate[] = [];
  for (const ledger of state.ledgers) {
    const snapshot = currentSnapshotOf(ledger);
    if (!snapshot?.menu.involveApproval) {
      continue;
    }
    const ledgerOps = allowedOps(state, ledger, terminal);
    const configuredRowOps = snapshot.list.rowOps
      .filter((item) => item.enabled)
      .map((item) => item.key);
    const ledgerName = snapshot.menu.name;
    const records = state.records.filter(
      (record) => !record.deleted && record.ledgerId === ledger.id,
    );
    for (const record of records) {
      const latest = latestInstanceOf(state, ledger.id, record.id);
      const stage = latest?.status ?? null;
      const inDataScope = canSeeRecord(state, record);
      const isCreator = record.sys.createBy === user.id;
      const isInitiator = latest ? latest.startedBy === user.id : false;
      const pendingTask =
        latest !== null && latest.status === 'running'
          ? state.workflowTasks.find(
              (task) =>
                task.instanceId === latest.id &&
                isPendingTaskForUser(task, user.id),
            )
          : undefined;
      const hasPendingTask = pendingTask !== undefined;
      const done = state.workflowActions.some(
        (action) =>
          action.recordId === record.id &&
          action.operatorId === user.id &&
          DONE_ACTIONS.has(action.action),
      );
      const initiatorId = latest?.startedBy ?? record.sys.createBy;
      const initiator = state.platform.users.find(
        (item) => item.id === initiatorId,
      );
      const initiatorDept = state.platform.depts.find(
        (item) => item.id === initiator?.deptId,
      );
      const title =
        documentDisplayValue(
          state,
          snapshot,
          record,
          snapshot.workflow.document.titleFieldId,
        ) ?? ledgerName;
      const code =
        documentDisplayValue(
          state,
          snapshot,
          record,
          snapshot.workflow.document.codeFieldId,
        ) ??
        (record.sys.businessNo && record.sys.businessNo.trim().length > 0
          ? record.sys.businessNo
          : null);
      const deptName =
        documentDisplayValue(
          state,
          snapshot,
          record,
          snapshot.workflow.document.deptFieldId,
        ) ??
        initiatorDept?.name ??
        '';
      const currentNodeName =
        record.sys.taskNodeName && record.sys.taskNodeName.trim().length > 0
          ? record.sys.taskNodeName
          : null;
      // Q04 补充：界面打开审批弹窗/撤回/新增抽屉需要 taskId、最近实例 id 与台账编码。
      // 契约 WorkflowDocRow 尚未声明这三个字段，暂以附加属性返回（见 Q04 报告待确认）。
      const row: WorkflowDocRow & {
        taskId: ID | null;
        instanceId: ID | null;
        ledgerCode: string;
      } = {
        ledgerId: ledger.id,
        ledgerName,
        ledgerCode: ledger.code,
        recordId: record.id,
        title,
        code,
        initiatorId,
        initiatorName: initiator?.name ?? initiatorId,
        deptName,
        currentNodeName,
        status: statusOf(state, snapshot, record.sys.status),
        startedAt: latest?.startedAt ?? null,
        updatedAt: record.sys.updateTime,
        taskId: pendingTask?.id ?? null,
        instanceId: latest?.id ?? null,
        ops: docOps({
          involveApproval: true,
          stage,
          inDataScope,
          isCreator,
          isInitiator,
          hasPendingTask,
          allowedOps: ledgerOps,
          configuredRowOps,
        }),
      };
      const tabs = emptyTabs();
      tabs.draft = isCreator && isEditableStage(stage);
      tabs.started = latest !== null && latest.startedBy === user.id;
      tabs.todo = hasPendingTask;
      tabs.done = done;
      tabs.all = inDataScope && ledgerOps.includes('view');
      candidates.push({ row, tabs });
    }
  }
  return candidates;
}

function sortCandidates(candidates: DocCandidate[]): DocCandidate[] {
  return candidates.slice().sort((left, right) => {
    const leftTime = left.row.updatedAt;
    const rightTime = right.row.updatedAt;
    if (leftTime !== rightTime) {
      return leftTime < rightTime ? 1 : -1;
    }
    const leftId = left.row.recordId;
    const rightId = right.row.recordId;
    if (/^\d+$/.test(leftId) && /^\d+$/.test(rightId)) {
      return Number(rightId) - Number(leftId);
    }
    if (leftId === rightId) {
      return 0;
    }
    return leftId < rightId ? 1 : -1;
  });
}

function matchesFilters(row: WorkflowDocRow, query: WorkflowDocQuery): boolean {
  const keyword = query.keyword ? normalizeSingleLine(query.keyword) : '';
  if (
    keyword.length > 0 &&
    !row.title.includes(keyword) &&
    !(row.code ?? '').includes(keyword)
  ) {
    return false;
  }
  if (
    query.initiatorIds &&
    query.initiatorIds.length > 0 &&
    !query.initiatorIds.includes(row.initiatorId)
  ) {
    return false;
  }
  if (
    query.nodeNames &&
    query.nodeNames.length > 0 &&
    (row.currentNodeName === null ||
      !query.nodeNames.includes(row.currentNodeName))
  ) {
    return false;
  }
  if (
    query.statusOptionIds &&
    query.statusOptionIds.length > 0 &&
    (row.status === null ||
      !query.statusOptionIds.includes(row.status.optionId))
  ) {
    return false;
  }
  return true;
}

export function listWorkflowDocsImpl(
  state: DemoState,
  query: WorkflowDocQuery,
  user: User,
): WorkflowDocPage {
  const candidates = buildCandidates(state, query.terminal, user);
  const tabCounts: Record<WorkflowDocTab, number> = {
    draft: 0,
    started: 0,
    todo: 0,
    done: 0,
    all: 0,
  };
  for (const candidate of candidates) {
    for (const tab of WORKFLOW_DOC_TABS) {
      if (candidate.tabs[tab]) {
        tabCounts[tab] += 1;
      }
    }
  }
  const sorted = sortCandidates(candidates);
  const filtered = sorted.filter(
    (candidate) =>
      candidate.tabs[query.tab] && matchesFilters(candidate.row, query),
  );
  const total = filtered.length;
  const page = Math.max(1, query.page);
  const pageSize = Math.max(1, query.pageSize);
  const start = (page - 1) * pageSize;
  return {
    rows: filtered.slice(start, start + pageSize).map((item) => item.row),
    total,
    tabCounts,
  };
}

export function listWorkflowDocFiltersImpl(
  state: DemoState,
  terminal: 'web' | 'app',
  user: User,
): WorkflowDocFilters {
  const candidates = sortCandidates(
    buildCandidates(state, terminal, user),
  ).filter((candidate) => candidate.tabs.all);
  const initiators: WorkflowDocFilters['initiators'] = [];
  const initiatorSeen = new Set<ID>();
  const nodeNames: string[] = [];
  const statuses: WorkflowDocFilters['statuses'] = [];
  const statusSeen = new Set<ID>();
  for (const candidate of candidates) {
    const { row } = candidate;
    if (!initiatorSeen.has(row.initiatorId)) {
      initiatorSeen.add(row.initiatorId);
      initiators.push({ id: row.initiatorId, name: row.initiatorName });
    }
    if (
      row.currentNodeName !== null &&
      !nodeNames.includes(row.currentNodeName)
    ) {
      nodeNames.push(row.currentNodeName);
    }
    if (row.status && !statusSeen.has(row.status.optionId)) {
      statusSeen.add(row.status.optionId);
      statuses.push({
        optionId: row.status.optionId,
        label: row.status.label,
      });
    }
  }
  return { initiators, nodeNames, statuses };
}

export function listNodeCandidatesImpl(
  state: DemoState,
  input: {
    ledgerId: ID;
    recordId: ID;
    nodeId: ID;
    terminal: 'web' | 'app';
    keyword?: string;
    page: number;
    pageSize: number;
  },
): NodeCandidatePage {
  const ledger = state.ledgers.find((item) => item.id === input.ledgerId);
  const snapshot = ledger ? currentSnapshotOf(ledger) : null;
  if (!ledger || !snapshot) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  const record = state.records.find(
    (item) =>
      item.id === input.recordId &&
      item.ledgerId === ledger.id &&
      !item.deleted,
  );
  if (!record) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
  }
  if (
    !canSeeRecord(state, record) ||
    !allowedOps(state, ledger, input.terminal).includes('approvalRecord')
  ) {
    throw new ServiceError('FORBIDDEN', FORBIDDEN_DETAIL);
  }
  const instance = latestInstanceOf(state, ledger.id, record.id);
  const definitionSnapshot = instance
    ? (ledger.versions.find(
        (item) => item.version === instance.definitionVersion,
      )?.snapshot ?? snapshot)
    : snapshot;
  const node = definitionSnapshot.workflow.nodes.find(
    (item) => item.id === input.nodeId,
  );
  if (!node || node.kind !== 'approval') {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_NODE);
  }
  const resolved = resolveAssignees(node.assignee, {
    users: state.platform.users,
    posts: state.platform.posts,
    depts: state.platform.depts,
    roles: state.platform.roles,
    form: definitionSnapshot.form,
    values: record.values,
    record,
  });
  if (resolved.openToAll) {
    return { total: 0, openToAll: true, rows: [] };
  }
  const keyword = normalizeSingleLine(input.keyword ?? '');
  const seen = new Set<ID>();
  const allRows = resolved.userIds
    .filter((userId) => {
      if (seen.has(userId)) {
        return false;
      }
      seen.add(userId);
      return true;
    })
    .map((userId) => {
      const user = state.platform.users.find((item) => item.id === userId);
      if (!user) {
        return null;
      }
      const dept = state.platform.depts.find((item) => item.id === user.deptId);
      const postNames = user.postIds
        .map(
          (postId) =>
            state.platform.posts.find((item) => item.id === postId)?.name,
        )
        .filter((name): name is string => Boolean(name));
      return {
        userId,
        name: user.name,
        deptName: dept?.name ?? '',
        postNames,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const filtered =
    keyword.length > 0
      ? allRows.filter(
          (item) =>
            item.name.includes(keyword) ||
            item.deptName.includes(keyword) ||
            item.postNames.some((name) => name.includes(keyword)),
        )
      : allRows;
  const page = Math.max(1, input.page);
  const pageSize = Math.max(1, input.pageSize);
  const start = (page - 1) * pageSize;
  return {
    total: filtered.length,
    openToAll: false,
    rows: filtered.slice(start, start + pageSize),
  };
}
