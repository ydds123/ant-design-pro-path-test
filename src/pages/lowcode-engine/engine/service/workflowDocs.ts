/**
 * 流程审批集中页与可参与审批人员的数据组装（Q03 第 2 节）。
 * 只做读模型与纯规则调用，所有入口由 service/workflow.ts 用 run() 包装。
 */
import { DASH } from '../../shared/format';
import { DEFAULT_WORKFLOW_STATUS_LABELS } from '../constants';
import {
  effectiveCountScope,
  matchCategory,
  resolveCategoryNodes,
} from '../rules/category';
import {
  allowedOps,
  canEnterLedger,
  canSeeRecord,
  isPendingTaskForUser,
  latestInstanceOf,
} from '../rules/dataScope';
import { formatFieldValue, formatSystemValue } from '../rules/fieldDisplay';
import { currentSnapshotOf } from '../rules/publishPreview';
import { compareRecords, matchFilter } from '../rules/recordQuery';
import { normalizeSingleLine } from '../rules/valueRules';
import { resolveAssignees } from '../rules/workflowAssignees';
import { docOps, isEditableStage } from '../rules/workflowOps';
import { workflowParticipants } from '../rules/workflowParticipants';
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
  FormConfig,
  ID,
  LedgerFunction,
  LedgerRecord,
  User,
  WorkflowAction,
} from '../types';

const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_RECORD = '记录已删除';
const FORBIDDEN_DETAIL = '当前无权查看该记录的审批记录';
const FORBIDDEN_VIEW = '当前无权查看该记录';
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
  record: LedgerRecord;
  snapshot: ConfigSnapshot;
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
  ledgerId?: ID,
): DocCandidate[] {
  const candidates: DocCandidate[] = [];
  for (const ledger of state.ledgers) {
    if (ledgerId !== undefined && ledger.id !== ledgerId) {
      continue;
    }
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
      const participants = workflowParticipants(
        record.id,
        state.workflowInstances,
        state.workflowTasks,
        state.workflowActions,
      );
      const isParticipant = participants.has(user.id);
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
      const row: WorkflowDocRow = {
        ledgerId: ledger.id,
        ledgerCode: ledger.code,
        ledgerName,
        recordId: record.id,
        instanceId: latest?.id ?? null,
        taskId: pendingTask?.id ?? null,
        title,
        code,
        initiatorId,
        initiatorName: initiator?.name ?? initiatorId,
        deptName,
        currentNodeName,
        status: statusOf(state, snapshot, record.sys.status),
        startedAt: latest?.startedAt ?? null,
        updatedAt: record.sys.updateTime,
        ops: docOps({
          involveApproval: true,
          stage,
          inDataScope,
          isCreator,
          isInitiator,
          hasPendingTask,
          allowedOps: ledgerOps,
          configuredRowOps,
          isParticipant,
        }),
        pendingOperationKey: latest?.pendingOperation?.key ?? null,
      };
      const tabs = emptyTabs();
      tabs.draft = isCreator && isEditableStage(stage);
      tabs.started = latest !== null && latest.startedBy === user.id;
      tabs.todo = hasPendingTask;
      tabs.done = done;
      // 「全部」：原数据范围 + 查看权限，加上我参与的记录（v2.1），按记录去重。
      tabs.all = (inDataScope && ledgerOps.includes('view')) || isParticipant;
      candidates.push({ row, tabs, record, snapshot });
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
  const ledgerScoped = query.ledgerId !== undefined;
  const candidates = buildCandidates(
    state,
    query.terminal,
    user,
    query.ledgerId,
  );
  let scoped = candidates;
  if (ledgerScoped) {
    // v2.4 台账内审批列表：复用运行端记录查询的筛选、分类与排序纯函数。
    const ledger = state.ledgers.find((item) => item.id === query.ledgerId);
    const snapshot = ledger ? currentSnapshotOf(ledger) : null;
    const filters = query.filters ?? {};
    const filterEntries = Object.entries(filters);
    if (filterEntries.length > 0 && snapshot) {
      const form = snapshot.form;
      scoped = scoped.filter((candidate) =>
        filterEntries.every(([refKey, value]) =>
          matchFilter(candidate.record, refKey, value, form),
        ),
      );
    }
    const selection = query.category ?? 'all';
    if (snapshot && snapshot.list.category && selection !== 'all') {
      const resolved = resolveCategoryNodes(
        snapshot,
        state.platform.optionSources,
      );
      if (resolved) {
        const known =
          selection === 'uncategorized' ||
          resolved.nodes.some((node) => node.id === selection);
        // 分类选择失效（节点已不存在）时按「全部」处理，由页面提示。
        if (known) {
          const scope = effectiveCountScope(
            snapshot.list.category,
            resolved.hierarchical,
          );
          scoped = scoped.filter((candidate) =>
            matchCategory(candidate.record, selection, resolved, scope),
          );
        }
      }
    }
  }
  const tabCounts: Record<WorkflowDocTab, number> = {
    draft: 0,
    started: 0,
    todo: 0,
    done: 0,
    all: 0,
  };
  for (const candidate of scoped) {
    for (const tab of WORKFLOW_DOC_TABS) {
      if (candidate.tabs[tab]) {
        tabCounts[tab] += 1;
      }
    }
  }
  const sort = query.sort;
  const sorted =
    ledgerScoped && sort
      ? scoped
          .slice()
          .sort((left, right) =>
            compareRecords(left.record, right.record, sort, left.snapshot.form),
          )
      : sortCandidates(scoped);
  const filtered = sorted.filter(
    (candidate) =>
      candidate.tabs[query.tab] && matchesFilters(candidate.row, query),
  );
  const total = filtered.length;
  const page = Math.max(1, query.page);
  const pageSize = Math.max(1, query.pageSize);
  const start = (page - 1) * pageSize;
  return {
    rows: filtered
      .slice(start, start + pageSize)
      .map((item) =>
        ledgerScoped ? { ...item.row, record: item.record } : item.row,
      ),
    total,
    tabCounts,
  };
}

export function listWorkflowDocFiltersImpl(
  state: DemoState,
  terminal: 'web' | 'app',
  user: User,
  ledgerId?: ID,
): WorkflowDocFilters {
  const candidates = sortCandidates(
    buildCandidates(state, terminal, user, ledgerId),
  ).filter((candidate) => candidate.tabs.all);
  const initiators: WorkflowDocFilters['initiators'] = [];
  const initiatorSeen = new Set<ID>();
  const nodeNames: string[] = [];
  const statuses: WorkflowDocFilters['statuses'] = [];
  const statusSeen = new Set<ID>();
  const statusOrder = new Map<ID, number>();
  for (const source of state.platform.optionSources) {
    source.items.forEach((item, index) => {
      if (!statusOrder.has(item.id)) {
        statusOrder.set(item.id, item.order ?? index);
      }
    });
  }
  // v2.4 台账内审批列表：状态候选取本台账菜单配置选的状态字典。
  if (ledgerId !== undefined) {
    const ledger = state.ledgers.find((item) => item.id === ledgerId);
    const snapshot = ledger ? currentSnapshotOf(ledger) : null;
    const source = snapshot
      ? state.platform.optionSources.find(
          (item) => item.id === snapshot.workflow.statusSourceId,
        )
      : undefined;
    if (source) {
      const items = source.items
        .filter((item) => item.enabled && item.selectable)
        .slice()
        .sort((left, right) => left.order - right.order);
      for (const item of items) {
        statuses.push({ optionId: item.id, label: item.label });
      }
    }
  }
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
    if (
      ledgerId === undefined &&
      row.status &&
      !statusSeen.has(row.status.optionId)
    ) {
      statusSeen.add(row.status.optionId);
      statuses.push({
        optionId: row.status.optionId,
        label: row.status.label,
      });
    }
  }
  // 状态按字典顺序排列；字典中找不到的项保持首次出现顺序排在最后。
  const orderedStatuses = statuses
    .map((item, index) => ({
      item,
      index,
      order: statusOrder.get(item.optionId) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) =>
      left.order === right.order
        ? left.index - right.index
        : left.order - right.order,
    )
    .map((entry) => entry.item);
  return { initiators, nodeNames, statuses: orderedStatuses };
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
  const participants = workflowParticipants(
    record.id,
    state.workflowInstances,
    state.workflowTasks,
    state.workflowActions,
  );
  const isParticipant = participants.has(state.demo.currentUserId);
  if (
    !(
      (canSeeRecord(state, record) &&
        allowedOps(state, ledger, input.terminal).includes('approvalRecord')) ||
      isParticipant
    )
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

/** v2.1：集中页「新增」可选的台账（涉及审批、已发布、当前端有新增权限）。 */
export function listAddableWorkflowLedgersImpl(
  state: DemoState,
  terminal: 'web' | 'app',
): Array<{ ledgerId: ID; ledgerCode: string; ledgerName: string }> {
  const result: Array<{
    ledgerId: ID;
    ledgerCode: string;
    ledgerName: string;
  }> = [];
  for (const ledger of state.ledgers) {
    const snapshot = currentSnapshotOf(ledger);
    if (!snapshot || !snapshot.menu.involveApproval) {
      continue;
    }
    if (!canEnterLedger(state, ledger, terminal)) {
      continue;
    }
    if (!allowedOps(state, ledger, terminal).includes('add')) {
      continue;
    }
    result.push({
      ledgerId: ledger.id,
      ledgerCode: ledger.code,
      ledgerName: snapshot.menu.name,
    });
  }
  return result;
}

/**
 * v2.1：集中页「查看」的只读数据：记录与最近一次实例启动版本的表单
 * （从未提交则用当前正式版）。权限同 getWorkflowDetail：
 * 数据范围内且当前端有「查看」权限，或流程参与人。
 */
export function getWorkflowRecordViewImpl(
  state: DemoState,
  ledgerId: ID,
  recordId: ID,
  terminal: 'web' | 'app',
  user: User,
): { ledgerName: string; record: LedgerRecord; form: FormConfig } {
  const ledger = state.ledgers.find((item) => item.id === ledgerId);
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  const snapshot = currentSnapshotOf(ledger);
  if (!snapshot) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  const record = state.records.find(
    (item) =>
      item.id === recordId && item.ledgerId === ledger.id && !item.deleted,
  );
  if (!record) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
  }
  const latest = latestInstanceOf(state, ledger.id, record.id);
  const displaySnapshot = latest
    ? (ledger.versions.find(
        (version) => version.version === latest.definitionVersion,
      )?.snapshot ?? snapshot)
    : snapshot;
  const participants = workflowParticipants(
    record.id,
    state.workflowInstances,
    state.workflowTasks,
    state.workflowActions,
  );
  const allowed =
    canSeeRecord(state, record) &&
    allowedOps(state, ledger, terminal).includes('view');
  if (!allowed && !participants.has(user.id)) {
    throw new ServiceError('FORBIDDEN', FORBIDDEN_VIEW);
  }
  return {
    ledgerName: displaySnapshot.menu.name,
    record,
    form: displaySnapshot.form,
  };
}
