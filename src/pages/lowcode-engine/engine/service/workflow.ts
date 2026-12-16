import { deepClone } from '../clone';
import {
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../constants';
import { allowedOps, canEnterLedger, canSeeRecord } from '../rules/dataScope';
import { normalizeFormValues, validateFormValues } from '../rules/formValues';
import { currentSnapshotOf } from '../rules/publishPreview';
import {
  advance,
  applyFieldPermissions,
  isApprovalInvolved,
  resolveAssignees,
  taskPassed,
} from '../rules/workflow';
import type { AssigneeContext } from '../rules/workflowAssignees';
import { progressStates } from '../rules/workflowProgress';
import { nextStatus } from '../rules/workflowStatus';
import {
  type FlowRecordRow,
  type LedgerService,
  type ProgressNode,
  ServiceError,
  type ValidationIssue,
  type WorkflowDetail,
} from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type {
  AttachmentValue,
  ConfigSnapshot,
  DateTimeStr,
  DemoState,
  FieldValue,
  ID,
  LedgerFunction,
  LedgerRecord,
  User,
  WorkflowAction,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowInstance,
  WorkflowNode,
  WorkflowTask,
} from '../types';
import { run } from './core';
import { selectSourceCtxOf } from './runtime';

type ApprovalNode = Extract<WorkflowNode, { kind: 'approval' }>;
type EndNode = Extract<WorkflowNode, { kind: 'end' }>;
type CcNode = Extract<WorkflowNode, { kind: 'cc' }>;
type StartNode = Extract<WorkflowNode, { kind: 'start' }>;

const FORBIDDEN_ACCESS = '当前无权执行此操作，请返回并刷新列表';
const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_RECORD = '记录已删除';
const NOT_FOUND_TASK = '任务不存在或已处理';
const CONFLICT_TASK = '该任务已处理，请刷新后查看';
const NOT_ASSIGNEE = '你不是当前办理人，无法处理该任务';
const CONFLICT_RECORD = '记录已更新，请刷新并核对后再保存';
const VALIDATION_SUBMIT = '请修正表单中的错误后再提交';
const VALIDATION_WORKFLOW = '流程配置有误，请联系管理员';
const WITHDRAW_FORBIDDEN = '仅发起人可以撤回该流程';
const NOT_IMPLEMENTED = '未实现（Q03）';

function notImplemented(): never {
  throw new ServiceError('FAILED', NOT_IMPLEMENTED);
}

function emptyWorkflowFallback(): WorkflowConfig {
  return {
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
    actionStatus: {
      back: WORKFLOW_STATUS_OPTION_IDS.rejected,
      withdraw: WORKFLOW_STATUS_OPTION_IDS.withdrawn,
      terminate: WORKFLOW_STATUS_OPTION_IDS.terminated,
    },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [],
    edges: [],
  };
}

function currentUserOf(state: DemoState): User {
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  if (!user) {
    throw new ServiceError('FORBIDDEN', '当前用户不存在，请刷新后重试');
  }
  return user;
}

function findLedger(state: DemoState, ledgerId: ID): LedgerFunction {
  const ledger = state.ledgers.find((item) => item.id === ledgerId);
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  return ledger;
}

function findLiveRecord(
  state: DemoState,
  ledgerId: ID,
  recordId: ID,
): LedgerRecord {
  const record = state.records.find(
    (item) =>
      item.id === recordId && item.ledgerId === ledgerId && !item.deleted,
  );
  if (!record) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
  }
  return record;
}

function snapshotOfVersion(
  ledger: LedgerFunction,
  version: number,
): ConfigSnapshot {
  const published = ledger.versions.find((item) => item.version === version);
  if (!published) {
    throw new ServiceError('VALIDATION', '流程版本不存在，请刷新后重试');
  }
  return published.snapshot;
}

function currentSnapshotOfLedger(ledger: LedgerFunction): ConfigSnapshot {
  const snapshot = currentSnapshotOf(ledger);
  if (!snapshot) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  return snapshot;
}

function workflowIssue(target: ID, message: string): ValidationIssue {
  return { tab: 'workflow', target, message };
}

function formIssues(fieldErrors: Record<ID, string>): ValidationIssue[] {
  return Object.entries(fieldErrors).map(([fieldId, message]) => ({
    tab: 'form' as const,
    target: fieldId,
    message,
  }));
}

function startNodeOf(config: WorkflowConfig): StartNode {
  const start = config.nodes.find(
    (node): node is StartNode => node.kind === 'start',
  );
  if (!start) {
    const message = '流程缺少开始节点';
    throw new ServiceError('VALIDATION', message, [
      workflowIssue('workflow', message),
    ]);
  }
  return start;
}

function ensureCanOperate(
  state: DemoState,
  ledger: LedgerFunction,
  terminal: 'web' | 'app',
  op: 'submit' | 'approve',
  message: string,
): void {
  if (
    !canEnterLedger(state, ledger, terminal) ||
    !allowedOps(state, ledger, terminal).includes(op)
  ) {
    throw new ServiceError('FORBIDDEN', message);
  }
}

function assigneeContextOf(
  state: DemoState,
  snapshot: ConfigSnapshot,
  record: LedgerRecord,
): AssigneeContext {
  return {
    users: state.platform.users,
    posts: state.platform.posts,
    depts: state.platform.depts,
    roles: state.platform.roles,
    form: snapshot.form,
    values: record.values,
    record,
  };
}

/** 解析审批节点办理人：四维度交集；都未配置或交集为空时 openToAll。 */
function resolveApprovalAssignees(
  state: DemoState,
  node: ApprovalNode,
  snapshot: ConfigSnapshot,
  record: LedgerRecord,
): { assigneeIds: ID[]; openToAll: boolean } {
  const resolved = resolveAssignees(
    node.assignee,
    assigneeContextOf(state, snapshot, record),
  );
  return {
    assigneeIds: resolved.userIds,
    openToAll: resolved.openToAll,
  };
}

function resolveCcRecipients(
  state: DemoState,
  node: CcNode,
  snapshot: ConfigSnapshot,
  record: LedgerRecord,
): ID[] {
  const resolved = resolveAssignees(
    node.recipients,
    assigneeContextOf(state, snapshot, record),
  );
  return resolved.openToAll
    ? state.platform.users.filter((user) => user.enabled).map((user) => user.id)
    : resolved.userIds;
}

/** 可退回目标：开始节点（显示「发起人」）+ 本实例已完成的审批节点，去重保持顺序。 */
function backTargetsOf(
  config: WorkflowConfig,
  instanceId: ID,
  tasks: WorkflowTask[],
): Array<{ nodeId: ID; nodeName: string }> {
  const targets: Array<{ nodeId: ID; nodeName: string }> = [];
  const start = config.nodes.find((node) => node.kind === 'start');
  if (start) {
    targets.push({ nodeId: start.id, nodeName: '发起人' });
  }
  const seen = new Set<ID>();
  for (const task of tasks) {
    if (task.instanceId !== instanceId || task.status !== 'completed') {
      continue;
    }
    if (seen.has(task.nodeId)) {
      continue;
    }
    seen.add(task.nodeId);
    targets.push({ nodeId: task.nodeId, nodeName: task.nodeName });
  }
  return targets;
}

function statusPatch(
  config: WorkflowConfig,
  event: Parameters<typeof nextStatus>[1],
  previousStatus: ID | null,
  taskNodeName: string | null,
  taskAssignee: ID[] | null,
): Pick<LedgerRecord['sys'], 'status' | 'taskNodeName' | 'taskAssignee'> {
  const result = nextStatus(config, event);
  return {
    status: result.action === 'set' ? result.statusOptionId : previousStatus,
    taskNodeName,
    taskAssignee,
  };
}

function actionBase(
  comment: string,
  attachments: AttachmentValue[],
): Pick<
  WorkflowAction,
  | 'comment'
  | 'attachments'
  | 'targetNodeId'
  | 'targetNodeName'
  | 'ccUserIds'
  | 'transferToId'
  | 'signatures'
> {
  return {
    comment,
    attachments: deepClone(attachments),
    targetNodeId: null,
    targetNodeName: null,
    ccUserIds: [],
    transferToId: null,
    signatures: [],
  };
}

function makeAction(
  id: ID,
  base: {
    instanceId: ID;
    recordId: ID;
    taskId: ID | null;
    nodeId: ID;
    nodeName: string;
    action: WorkflowAction['action'];
    operatorId: ID;
    comment: string;
    attachments: AttachmentValue[];
    targetNodeId: ID | null;
    targetNodeName: string | null;
    ccUserIds?: ID[];
    transferToId?: ID | null;
    signatures?: Array<{ userId: ID; image: string }>;
    createdAt: string;
  },
): WorkflowAction {
  return {
    id,
    instanceId: base.instanceId,
    recordId: base.recordId,
    taskId: base.taskId,
    nodeId: base.nodeId,
    nodeName: base.nodeName,
    action: base.action,
    operatorId: base.operatorId,
    comment: base.comment,
    attachments: deepClone(base.attachments),
    targetNodeId: base.targetNodeId,
    targetNodeName: base.targetNodeName,
    transferToId: base.transferToId ?? null,
    ccUserIds: base.ccUserIds ?? [],
    signatures: base.signatures ?? [],
    createdAt: base.createdAt,
  };
}

const ACTION_LABELS: Record<WorkflowAction['action'], string> = {
  submit: '提交',
  approve: '同意',
  back: '退回',
  withdraw: '撤回',
  terminate: '终止',
  transfer: '转办',
  cc: '抄送',
};

function parseTime(value: DateTimeStr): number {
  return Date.parse(`${value.replace(' ', 'T')}+08:00`);
}

function durationTextBetween(start: DateTimeStr, end: DateTimeStr): string {
  const diff = Math.max(0, parseTime(end) - parseTime(start));
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}小时${minutes}分`;
  }
  if (minutes > 0) {
    return `${minutes}分${seconds}秒`;
  }
  return `${seconds}秒`;
}

function namesOfUsers(state: DemoState, ids: ID[]): string[] {
  return ids
    .map((id) => state.platform.users.find((user) => user.id === id)?.name)
    .filter((name): name is string => Boolean(name));
}

function definitionOfInstance(
  ledger: LedgerFunction,
  instance: WorkflowInstance | null,
): WorkflowConfig {
  if (instance) {
    const published = ledger.versions.find(
      (item) => item.version === instance.definitionVersion,
    );
    return published
      ? deepClone(published.snapshot.workflow)
      : emptyWorkflowFallback();
  }
  const current =
    ledger.versions.find((item) => item.version === ledger.currentVersion)
      ?.snapshot ??
    ledger.draft ??
    null;
  return current ? deepClone(current.workflow) : emptyWorkflowFallback();
}

function buildWorkflowDetail(
  state: DemoState,
  ledger: LedgerFunction,
  record: LedgerRecord,
): WorkflowDetail {
  const instances = state.workflowInstances
    .filter(
      (instance) =>
        instance.ledgerId === ledger.id && instance.recordId === record.id,
    )
    .slice()
    .sort((left, right) =>
      left.startedAt === right.startedAt
        ? 0
        : left.startedAt < right.startedAt
          ? -1
          : 1,
    );
  const instance = instances[instances.length - 1] ?? null;
  const definition = definitionOfInstance(ledger, instance);
  const instanceIds = new Set(instances.map((item) => item.id));
  const tasks = state.workflowTasks.filter((task) =>
    instanceIds.has(task.instanceId),
  );
  const actions = state.workflowActions.filter((action) =>
    instanceIds.has(action.instanceId),
  );
  const progress = progressStates(definition, instance, actions, tasks);
  const snapshot =
    (instance
      ? ledger.versions.find(
          (item) => item.version === instance.definitionVersion,
        )?.snapshot
      : (ledger.versions.find((item) => item.version === ledger.currentVersion)
          ?.snapshot ?? ledger.draft)) ?? null;
  const now = nowStr();

  const nodes: ProgressNode[] = definition.nodes.map((node) => {
    const info = progress.nodes[node.id];
    const stateLabel = info?.state ?? 'pending';
    const latestAction = info?.latestAction ?? null;
    const latestTask = info?.latestTask ?? null;
    let handlerNames: string[] = [];
    if (latestTask) {
      const ids =
        latestTask.approvedByIds.length > 0
          ? latestTask.approvedByIds
          : latestTask.assigneeIds;
      if (latestTask.openToAll && ids.length === 0) {
        handlerNames = ['所有人'];
      } else {
        handlerNames = namesOfUsers(state, ids);
      }
    }
    if (handlerNames.length === 0 && latestAction) {
      handlerNames =
        latestAction.action === 'cc'
          ? namesOfUsers(state, latestAction.ccUserIds)
          : namesOfUsers(state, [latestAction.operatorId]);
    }
    const arrivedAt = info?.arrivedAt ?? null;
    const completedAt = info?.completedAt ?? null;
    const durationText =
      arrivedAt && completedAt
        ? durationTextBetween(arrivedAt, completedAt)
        : arrivedAt && stateLabel === 'active'
          ? durationTextBetween(arrivedAt, now)
          : null;
    let candidateCount: number | null = null;
    let openToAll = false;
    let modeLabel: string | null = null;
    if (node.kind === 'approval') {
      const context: AssigneeContext = snapshot
        ? assigneeContextOf(state, snapshot, record)
        : {
            users: state.platform.users,
            posts: state.platform.posts,
            depts: state.platform.depts,
            roles: state.platform.roles,
            values: record.values,
            record,
          };
      const resolved = resolveAssignees(node.assignee, context);
      openToAll = resolved.openToAll;
      candidateCount = resolved.openToAll ? null : resolved.userIds.length;
      modeLabel =
        node.mode === 'ratio' ? `比例 ${node.ratio ?? 0}%` : '任意一人通过';
    }
    return {
      node,
      state: stateLabel,
      handlerNames,
      actionLabel: latestAction ? ACTION_LABELS[latestAction.action] : null,
      comment: latestAction?.comment || null,
      arrivedAt,
      completedAt,
      durationText,
      candidateCount,
      openToAll,
      modeLabel,
    };
  });

  const edges: Array<WorkflowEdge & { traversed: boolean }> =
    definition.edges.map((edge) => ({
      ...deepClone(edge),
      traversed: progress.edges[edge.id] === true,
    }));

  const rows: FlowRecordRow[] = [];
  for (const item of instances) {
    const itemActions = actions
      .filter((action) => action.instanceId === item.id)
      .slice()
      .sort((left, right) =>
        left.createdAt === right.createdAt
          ? left.id < right.id
            ? -1
            : 1
          : left.createdAt < right.createdAt
            ? -1
            : 1,
      );
    for (const action of itemActions) {
      rows.push({
        seq: 0,
        nodeName: action.nodeName,
        handlerName:
          action.action === 'cc'
            ? namesOfUsers(state, action.ccUserIds).join('、') || DASH_TEXT
            : namesOfUsers(state, [action.operatorId]).join('、') || DASH_TEXT,
        actionLabel: ACTION_LABELS[action.action],
        state: 'done',
        comment: action.comment.length > 0 ? action.comment : null,
        arrivedAt: action.createdAt,
        completedAt: action.createdAt,
        durationText: null,
        attachments: deepClone(action.attachments),
        signatures: deepClone(action.signatures),
      });
    }
    if (item.id === instance?.id) {
      const pendingTasks = tasks
        .filter(
          (task) => task.instanceId === item.id && task.status === 'pending',
        )
        .slice()
        .sort((left, right) =>
          left.createdAt === right.createdAt
            ? 0
            : left.createdAt < right.createdAt
              ? -1
              : 1,
        );
      for (const task of pendingTasks) {
        rows.push({
          seq: 0,
          nodeName: task.nodeName,
          handlerName:
            task.openToAll && task.assigneeIds.length === 0
              ? '所有人'
              : namesOfUsers(state, task.assigneeIds).join('、') || DASH_TEXT,
          actionLabel: '办理中',
          state: 'active',
          comment: null,
          arrivedAt: task.createdAt,
          completedAt: null,
          durationText: durationTextBetween(task.createdAt, now),
          attachments: [],
          signatures: [],
        });
      }
    }
  }
  rows.sort((left, right) => {
    const leftTime = left.arrivedAt ?? '';
    const rightTime = right.arrivedAt ?? '';
    return leftTime === rightTime
      ? left.seq - right.seq
      : leftTime < rightTime
        ? -1
        : 1;
  });
  rows.forEach((row, index) => {
    row.seq = index + 1;
  });

  return { instance, definition, nodes, edges, records: rows };
}

const DASH_TEXT = '-';

/** 流程与审批服务（契约 v2.0；新方法先占位，由 Q03 实现）。 */
export const workflowService: Pick<
  LedgerService,
  | 'submitRecord'
  | 'saveTaskDraft'
  | 'approveTask'
  | 'backTask'
  | 'terminateTask'
  | 'transferTask'
  | 'withdrawInstance'
  | 'listWorkflowDocs'
  | 'listWorkflowDocFilters'
  | 'getWorkflowDetail'
  | 'listNodeCandidates'
  | 'getApprovalForm'
> = {
  saveTaskDraft() {
    return run('saveTaskDraft', () => notImplemented());
  },

  transferTask() {
    return run('transferTask', () => notImplemented());
  },

  listWorkflowDocs() {
    return run('listWorkflowDocs', () => notImplemented());
  },

  listWorkflowDocFilters() {
    return run('listWorkflowDocFilters', () => notImplemented());
  },

  listNodeCandidates() {
    return run('listNodeCandidates', () => notImplemented());
  },
  submitRecord(input) {
    return run('submitRecord', () => {
      const state = getState();
      const user = currentUserOf(state);
      const ledger = findLedger(state, input.ledgerId);
      const snapshot = currentSnapshotOfLedger(ledger);
      const config = snapshot.workflow;
      if (!isApprovalInvolved(snapshot)) {
        throw new ServiceError('VALIDATION', '该台账不涉及审批');
      }
      ensureCanOperate(
        state,
        ledger,
        input.terminal,
        'submit',
        '当前无权提交该记录',
      );
      const record = findLiveRecord(state, ledger.id, input.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      const start = startNodeOf(config);
      const latestInstance = state.workflowInstances
        .filter(
          (item) => item.ledgerId === ledger.id && item.recordId === record.id,
        )
        .slice()
        .sort((left, right) =>
          left.startedAt === right.startedAt
            ? 0
            : left.startedAt < right.startedAt
              ? -1
              : 1,
        )
        .pop();
      const statusBlocked =
        latestInstance !== undefined &&
        (latestInstance.status === 'running' ||
          latestInstance.status === 'approved' ||
          latestInstance.status === 'terminated');
      const allowedStatuses = new Set<ID | null>([
        null,
        start.statusOptionId,
        config.actionStatus.back,
        config.actionStatus.withdraw,
      ]);
      if (statusBlocked || !allowedStatuses.has(record.sys.status)) {
        throw new ServiceError(
          'CONFLICT',
          '当前记录状态不能提交审批，请刷新后查看',
        );
      }

      // 按当前正式版表单完整校验记录值，问题定位到字段。
      const fieldErrors = validateFormValues(snapshot.form, record.values, {
        mode: 'edit',
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      const issues = formIssues(fieldErrors);
      if (issues.length > 0) {
        throw new ServiceError('VALIDATION', VALIDATION_SUBMIT, issues);
      }

      const advanced = advance(config, start.id, record.values, record);
      if (!advanced.ok) {
        throw new ServiceError('VALIDATION', advanced.message, [
          workflowIssue(start.id, advanced.message),
        ]);
      }
      const now = nowStr();

      const ccNodes: CcNode[] = [];
      for (const node of advanced.ccNodes) {
        if (node.kind === 'cc') {
          ccNodes.push(node);
        }
      }
      const ccData = ccNodes.map((node) => ({
        nodeId: node.id,
        nodeName: node.name,
        ccUserIds: resolveCcRecipients(state, node, snapshot, record),
      }));

      let firstApproval: {
        node: ApprovalNode;
        assigneeIds: ID[];
        openToAll: boolean;
      } | null = null;
      let endNode: EndNode | null = null;
      if (advanced.target.kind === 'approval') {
        const resolved = resolveApprovalAssignees(
          state,
          advanced.target,
          snapshot,
          record,
        );
        firstApproval = {
          node: advanced.target,
          assigneeIds: resolved.assigneeIds,
          openToAll: resolved.openToAll,
        };
      } else if (advanced.target.kind === 'end') {
        endNode = advanced.target;
      } else {
        throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
      }

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const target = draft.records.find(
          (item) =>
            item.id === input.recordId &&
            item.ledgerId === input.ledgerId &&
            !item.deleted,
        );
        if (!target) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        let generic = draft.sequences.generic;
        const genId = (prefix: string) => {
          generic += 1;
          return `${prefix}-${generic}`;
        };
        const instanceId = genId('wfi');
        const instance: WorkflowInstance = {
          id: instanceId,
          ledgerId: ledger.id,
          recordId: target.id,
          definitionVersion: ledger.currentVersion,
          status:
            firstApproval !== null
              ? 'running'
              : endNode?.result === 'terminated'
                ? 'terminated'
                : 'approved',
          currentNodeId: firstApproval ? firstApproval.node.id : null,
          startedBy: user.id,
          startedAt: now,
          endedAt: firstApproval ? null : now,
        };
        draft.workflowInstances.push(instance);
        draft.workflowActions.push(
          makeAction(genId('wfa'), {
            instanceId,
            recordId: target.id,
            taskId: null,
            nodeId: start.id,
            nodeName: start.name,
            action: 'submit',
            operatorId: user.id,
            comment: '',
            attachments: [],
            targetNodeId: null,
            targetNodeName: null,
            ccUserIds: [],
            createdAt: now,
          }),
        );
        for (const item of ccData) {
          draft.workflowActions.push(
            makeAction(genId('wfa'), {
              instanceId,
              recordId: target.id,
              taskId: null,
              nodeId: item.nodeId,
              nodeName: item.nodeName,
              action: 'cc',
              operatorId: user.id,
              comment: '',
              attachments: [],
              targetNodeId: null,
              targetNodeName: null,
              ccUserIds: [...item.ccUserIds],
              createdAt: now,
            }),
          );
        }

        if (firstApproval) {
          draft.workflowTasks.push({
            id: genId('wft'),
            instanceId,
            nodeId: firstApproval.node.id,
            nodeName: firstApproval.node.name,
            status: 'pending',
            assigneeIds: [...firstApproval.assigneeIds],
            openToAll: firstApproval.openToAll,
            mode: firstApproval.node.mode,
            ratio: firstApproval.node.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
          Object.assign(
            target.sys,
            statusPatch(
              config,
              { type: 'advanceToNode', nodeId: firstApproval.node.id },
              record.sys.status,
              firstApproval.node.name,
              firstApproval.openToAll ? [] : [...firstApproval.assigneeIds],
            ),
          );
        } else if (endNode) {
          Object.assign(
            target.sys,
            statusPatch(
              config,
              { type: 'advanceToEnd', nodeId: endNode.id },
              record.sys.status,
              null,
              null,
            ),
          );
        }
        target.sys.workflowInstanceId = instanceId;
        target.sys.updateBy = user.id;
        target.sys.updateTime = now;
        target.rev += 1;
        draft.sequences.generic = generic;
        saved = target;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '提交失败，请重试');
      }
      return saved;
    });
  },

  approveTask(input) {
    return run('approveTask', () => {
      const state = getState();
      const user = currentUserOf(state);
      const task = state.workflowTasks.find((item) => item.id === input.taskId);
      if (!task) {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      const instance = state.workflowInstances.find(
        (item) => item.id === task.instanceId,
      );
      if (!instance) {
        throw new ServiceError('NOT_FOUND', '流程实例不存在');
      }
      const ledger = findLedger(state, instance.ledgerId);
      ensureCanOperate(
        state,
        ledger,
        input.terminal,
        'approve',
        '当前无权审批该记录',
      );
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      if (task.status !== 'pending' || instance.status !== 'running') {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      if (!task.openToAll && !task.assigneeIds.includes(user.id)) {
        throw new ServiceError('FORBIDDEN', NOT_ASSIGNEE);
      }
      if (task.approvedByIds.includes(user.id)) {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      if (input.baseRev !== record.rev) {
        throw new ServiceError('CONFLICT', CONFLICT_RECORD);
      }

      // 一律按实例启动版本的流程与表单执行（改版不影响审批中的实例）。
      const snapshot = snapshotOfVersion(ledger, instance.definitionVersion);
      const config = snapshot.workflow;
      const node = config.nodes.find(
        (item): item is ApprovalNode =>
          item.id === task.nodeId && item.kind === 'approval',
      );
      if (!node) {
        const message = '审批节点不存在';
        throw new ServiceError('VALIDATION', message, [
          workflowIssue(task.nodeId, message),
        ]);
      }
      const permission = applyFieldPermissions(
        snapshot.form,
        node.fieldPermissions,
      );
      const editableSet = new Set(permission.editableFieldIds);
      const extraKeys = Object.keys(input.values).filter(
        (fieldId) => !editableSet.has(fieldId),
      );
      if (extraKeys.length > 0) {
        const message = '当前节点不允许编辑该字段';
        throw new ServiceError(
          'VALIDATION',
          '提交的字段不在当前节点可编辑范围内',
          extraKeys.map((fieldId) => ({
            tab: 'form' as const,
            target: fieldId,
            message,
          })),
        );
      }
      const normalized = normalizeFormValues(
        permission.form,
        input.values,
        'edit',
      );
      const nextValues: Record<ID, FieldValue> = {
        ...record.values,
        ...normalized,
      };
      const fieldErrors = validateFormValues(permission.form, nextValues, {
        mode: 'edit',
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      const issues = formIssues(fieldErrors);
      if (issues.length > 0) {
        throw new ServiceError('VALIDATION', VALIDATION_SUBMIT, issues);
      }

      const approvedByIds = [...task.approvedByIds, user.id];
      const passed = taskPassed({ ...task, approvedByIds });
      const now = nowStr();
      const evalRecord: LedgerRecord = { ...record, values: nextValues };

      let nextTask: {
        nodeId: ID;
        nodeName: string;
        assigneeIds: ID[];
        openToAll: boolean;
        mode: ApprovalNode['mode'];
        ratio: number | null;
      } | null = null;
      let ccData: Array<{
        nodeId: ID;
        nodeName: string;
        ccUserIds: ID[];
      }> = [];
      let endNode: EndNode | null = null;
      let endResult: EndNode['result'] | null = null;
      if (passed) {
        const advanced = advance(config, task.nodeId, nextValues, evalRecord);
        if (!advanced.ok) {
          throw new ServiceError('VALIDATION', advanced.message, [
            workflowIssue(task.nodeId, advanced.message),
          ]);
        }
        const ccNodes: CcNode[] = [];
        for (const item of advanced.ccNodes) {
          if (item.kind === 'cc') {
            ccNodes.push(item);
          }
        }
        ccData = ccNodes.map((ccNode) => ({
          nodeId: ccNode.id,
          nodeName: ccNode.name,
          ccUserIds: resolveCcRecipients(state, ccNode, snapshot, evalRecord),
        }));
        if (advanced.target.kind === 'approval') {
          const resolved = resolveApprovalAssignees(
            state,
            advanced.target,
            snapshot,
            evalRecord,
          );
          nextTask = {
            nodeId: advanced.target.id,
            nodeName: advanced.target.name,
            assigneeIds: resolved.assigneeIds,
            openToAll: resolved.openToAll,
            mode: advanced.target.mode,
            ratio: advanced.target.ratio,
          };
        } else if (advanced.target.kind === 'end') {
          endNode = advanced.target;
          endResult = advanced.target.result;
        } else {
          throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
        }
      }

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const targetTask = draft.workflowTasks.find(
          (item) => item.id === input.taskId,
        );
        const targetInstance = draft.workflowInstances.find(
          (item) => item.id === instance.id,
        );
        const targetRecord = draft.records.find(
          (item) =>
            item.id === record.id &&
            item.ledgerId === ledger.id &&
            !item.deleted,
        );
        if (!targetTask || !targetInstance || !targetRecord) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        let generic = draft.sequences.generic;
        const genId = (prefix: string) => {
          generic += 1;
          return `${prefix}-${generic}`;
        };
        targetTask.approvedByIds = approvedByIds;
        if (passed) {
          targetTask.status = 'completed';
          targetTask.completedAt = now;
        }
        draft.workflowActions.push(
          makeAction(genId('wfa'), {
            instanceId: targetInstance.id,
            recordId: targetRecord.id,
            taskId: targetTask.id,
            nodeId: targetTask.nodeId,
            nodeName: targetTask.nodeName,
            action: 'approve',
            operatorId: user.id,
            comment: input.comment,
            attachments: input.attachments,
            targetNodeId: null,
            targetNodeName: null,
            ccUserIds: input.ccUserIds,
            signatures: input.signatures,
            createdAt: now,
          }),
        );
        if (passed && nextTask) {
          draft.workflowTasks.push({
            id: genId('wft'),
            instanceId: targetInstance.id,
            nodeId: nextTask.nodeId,
            nodeName: nextTask.nodeName,
            status: 'pending',
            assigneeIds: [...nextTask.assigneeIds],
            openToAll: nextTask.openToAll,
            mode: nextTask.mode,
            ratio: nextTask.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
          targetInstance.currentNodeId = nextTask.nodeId;
          for (const item of ccData) {
            draft.workflowActions.push(
              makeAction(genId('wfa'), {
                instanceId: targetInstance.id,
                recordId: targetRecord.id,
                taskId: null,
                nodeId: item.nodeId,
                nodeName: item.nodeName,
                action: 'cc',
                operatorId: user.id,
                comment: '',
                attachments: [],
                targetNodeId: null,
                targetNodeName: null,
                ccUserIds: [...item.ccUserIds],
                createdAt: now,
              }),
            );
          }
          Object.assign(
            targetRecord.sys,
            statusPatch(
              config,
              { type: 'advanceToNode', nodeId: nextTask.nodeId },
              record.sys.status,
              nextTask.nodeName,
              nextTask.openToAll ? [] : nextTask.assigneeIds,
            ),
          );
        } else if (passed && endResult && endNode) {
          targetInstance.status =
            endResult === 'approved' ? 'approved' : 'terminated';
          targetInstance.currentNodeId = null;
          targetInstance.endedAt = now;
          for (const item of ccData) {
            draft.workflowActions.push(
              makeAction(genId('wfa'), {
                instanceId: targetInstance.id,
                recordId: targetRecord.id,
                taskId: null,
                nodeId: item.nodeId,
                nodeName: item.nodeName,
                action: 'cc',
                operatorId: user.id,
                comment: '',
                attachments: [],
                targetNodeId: null,
                targetNodeName: null,
                ccUserIds: [...item.ccUserIds],
                createdAt: now,
              }),
            );
          }
          Object.assign(
            targetRecord.sys,
            statusPatch(
              config,
              { type: 'advanceToEnd', nodeId: endNode.id },
              record.sys.status,
              null,
              null,
            ),
          );
        } else if (passed) {
          throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
        }
        targetRecord.values = deepClone(nextValues);
        targetRecord.sys.workflowInstanceId = targetInstance.id;
        targetRecord.sys.updateBy = user.id;
        targetRecord.sys.updateTime = now;
        targetRecord.rev += 1;
        draft.sequences.generic = generic;
        saved = targetRecord;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '审批失败，请重试');
      }
      return saved;
    });
  },

  backTask(input) {
    return run('backTask', () => {
      const state = getState();
      const user = currentUserOf(state);
      const task = state.workflowTasks.find((item) => item.id === input.taskId);
      if (!task) {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      const instance = state.workflowInstances.find(
        (item) => item.id === task.instanceId,
      );
      if (!instance) {
        throw new ServiceError('NOT_FOUND', '流程实例不存在');
      }
      const ledger = findLedger(state, instance.ledgerId);
      ensureCanOperate(
        state,
        ledger,
        input.terminal,
        'approve',
        '当前无权退回该记录',
      );
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      if (task.status !== 'pending' || instance.status !== 'running') {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      if (!task.openToAll && !task.assigneeIds.includes(user.id)) {
        throw new ServiceError('FORBIDDEN', NOT_ASSIGNEE);
      }
      if (task.approvedByIds.includes(user.id)) {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }

      const snapshot = snapshotOfVersion(ledger, instance.definitionVersion);
      const config = snapshot.workflow;
      const node = config.nodes.find(
        (item): item is ApprovalNode =>
          item.id === task.nodeId && item.kind === 'approval',
      );
      if (!node) {
        const message = '审批节点不存在';
        throw new ServiceError('VALIDATION', message, [
          workflowIssue(task.nodeId, message),
        ]);
      }
      if (!node.operations.back) {
        const message = '当前节点不允许退回';
        throw new ServiceError('VALIDATION', message, [
          workflowIssue(node.id, message),
        ]);
      }
      const targets = backTargetsOf(config, instance.id, state.workflowTasks);
      const target = targets.find((item) => item.nodeId === input.targetNodeId);
      if (!target) {
        const message = '退回目标无效，请重新选择';
        throw new ServiceError('VALIDATION', message, [
          workflowIssue(input.targetNodeId, message),
        ]);
      }
      const start = config.nodes.find(
        (item): item is StartNode => item.kind === 'start',
      );
      const isStartTarget = start ? target.nodeId === start.id : false;
      const now = nowStr();

      let newTask: {
        nodeId: ID;
        nodeName: string;
        assigneeIds: ID[];
        openToAll: boolean;
        mode: ApprovalNode['mode'];
        ratio: number | null;
      } | null = null;
      let sysPatch: Pick<
        LedgerRecord['sys'],
        'status' | 'taskNodeName' | 'taskAssignee'
      >;
      if (isStartTarget) {
        sysPatch = statusPatch(
          config,
          { type: 'backToStart' },
          record.sys.status,
          null,
          [instance.startedBy],
        );
      } else {
        const targetNode = config.nodes.find(
          (item): item is ApprovalNode =>
            item.id === target.nodeId && item.kind === 'approval',
        );
        if (!targetNode) {
          const message = '退回目标无效，请重新选择';
          throw new ServiceError('VALIDATION', message, [
            workflowIssue(target.nodeId, message),
          ]);
        }
        const resolved = resolveApprovalAssignees(
          state,
          targetNode,
          snapshot,
          record,
        );
        newTask = {
          nodeId: targetNode.id,
          nodeName: targetNode.name,
          assigneeIds: resolved.assigneeIds,
          openToAll: resolved.openToAll,
          mode: targetNode.mode,
          ratio: targetNode.ratio,
        };
        sysPatch = statusPatch(
          config,
          { type: 'backToNode', nodeId: targetNode.id },
          record.sys.status,
          targetNode.name,
          resolved.openToAll ? [] : resolved.assigneeIds,
        );
      }

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const targetTask = draft.workflowTasks.find(
          (item) => item.id === input.taskId,
        );
        const targetInstance = draft.workflowInstances.find(
          (item) => item.id === instance.id,
        );
        const targetRecord = draft.records.find(
          (item) =>
            item.id === record.id &&
            item.ledgerId === ledger.id &&
            !item.deleted,
        );
        if (!targetTask || !targetInstance || !targetRecord) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        let generic = draft.sequences.generic;
        const genId = (prefix: string) => {
          generic += 1;
          return `${prefix}-${generic}`;
        };
        targetTask.status = 'cancelled';
        draft.workflowActions.push(
          makeAction(genId('wfa'), {
            instanceId: targetInstance.id,
            recordId: targetRecord.id,
            taskId: targetTask.id,
            nodeId: targetTask.nodeId,
            nodeName: targetTask.nodeName,
            action: 'back',
            operatorId: user.id,
            comment: input.comment,
            attachments: input.attachments,
            targetNodeId: target.nodeId,
            targetNodeName: target.nodeName,
            ccUserIds: [],
            createdAt: now,
          }),
        );
        if (newTask) {
          draft.workflowTasks.push({
            id: genId('wft'),
            instanceId: targetInstance.id,
            nodeId: newTask.nodeId,
            nodeName: newTask.nodeName,
            status: 'pending',
            assigneeIds: [...newTask.assigneeIds],
            openToAll: newTask.openToAll,
            mode: newTask.mode,
            ratio: newTask.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
        }
        targetInstance.status = isStartTarget ? 'back' : 'running';
        targetInstance.currentNodeId = newTask ? newTask.nodeId : null;
        targetInstance.endedAt = isStartTarget ? now : null;
        Object.assign(targetRecord.sys, sysPatch);
        targetRecord.sys.workflowInstanceId = targetInstance.id;
        targetRecord.sys.updateBy = user.id;
        targetRecord.sys.updateTime = now;
        targetRecord.rev += 1;
        draft.sequences.generic = generic;
        saved = targetRecord;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '退回失败，请重试');
      }
      return saved;
    });
  },

  withdrawInstance(input) {
    return run('withdrawInstance', () => {
      const state = getState();
      const user = currentUserOf(state);
      const instance = state.workflowInstances.find(
        (item) => item.id === input.instanceId,
      );
      if (!instance) {
        throw new ServiceError('NOT_FOUND', '流程实例不存在');
      }
      if (instance.startedBy !== user.id) {
        throw new ServiceError('FORBIDDEN', WITHDRAW_FORBIDDEN);
      }
      if (instance.status !== 'running') {
        throw new ServiceError('CONFLICT', '流程已结束，不能撤回');
      }
      const ledger = findLedger(state, instance.ledgerId);
      if (!canEnterLedger(state, ledger, input.terminal)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      const snapshot = snapshotOfVersion(ledger, instance.definitionVersion);
      const start = snapshot.workflow.nodes.find(
        (node) => node.kind === 'start',
      );
      const nodeId = start?.id ?? instance.currentNodeId ?? 'workflow';
      const nodeName = start?.name ?? '开始';
      const now = nowStr();

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const targetInstance = draft.workflowInstances.find(
          (item) => item.id === instance.id,
        );
        const targetRecord = draft.records.find(
          (item) =>
            item.id === record.id &&
            item.ledgerId === ledger.id &&
            !item.deleted,
        );
        if (!targetInstance || !targetRecord) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        let generic = draft.sequences.generic;
        const genId = (prefix: string) => {
          generic += 1;
          return `${prefix}-${generic}`;
        };
        for (const task of draft.workflowTasks) {
          if (
            task.instanceId === targetInstance.id &&
            task.status === 'pending'
          ) {
            task.status = 'cancelled';
          }
        }
        targetInstance.status = 'withdrawn';
        targetInstance.currentNodeId = null;
        targetInstance.endedAt = now;
        draft.workflowActions.push({
          id: genId('wfa'),
          ...actionBase(input.comment, []),
          instanceId: targetInstance.id,
          recordId: targetRecord.id,
          taskId: null,
          nodeId,
          nodeName,
          action: 'withdraw',
          operatorId: user.id,
          createdAt: now,
        });
        Object.assign(
          targetRecord.sys,
          statusPatch(
            snapshot.workflow,
            { type: 'withdraw' },
            record.sys.status,
            null,
            null,
          ),
        );
        targetRecord.sys.workflowInstanceId = targetInstance.id;
        targetRecord.sys.updateBy = user.id;
        targetRecord.sys.updateTime = now;
        targetRecord.rev += 1;
        draft.sequences.generic = generic;
        saved = targetRecord;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '撤回失败，请重试');
      }
      return saved;
    });
  },

  terminateTask(input) {
    return run('terminateTask', () => {
      const state = getState();
      const user = currentUserOf(state);
      const task = state.workflowTasks.find((item) => item.id === input.taskId);
      if (!task) {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      const instance = state.workflowInstances.find(
        (item) => item.id === task.instanceId,
      );
      if (!instance) {
        throw new ServiceError('NOT_FOUND', '流程实例不存在');
      }
      const ledger = findLedger(state, instance.ledgerId);
      ensureCanOperate(
        state,
        ledger,
        input.terminal,
        'approve',
        '当前无权终止该记录',
      );
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      if (task.status !== 'pending' || instance.status !== 'running') {
        throw new ServiceError('CONFLICT', CONFLICT_TASK);
      }
      if (!task.openToAll && !task.assigneeIds.includes(user.id)) {
        throw new ServiceError('FORBIDDEN', NOT_ASSIGNEE);
      }
      const snapshot = snapshotOfVersion(ledger, instance.definitionVersion);
      const now = nowStr();

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const targetTask = draft.workflowTasks.find(
          (item) => item.id === input.taskId,
        );
        const targetInstance = draft.workflowInstances.find(
          (item) => item.id === instance.id,
        );
        const targetRecord = draft.records.find(
          (item) =>
            item.id === record.id &&
            item.ledgerId === ledger.id &&
            !item.deleted,
        );
        if (!targetTask || !targetInstance || !targetRecord) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        let generic = draft.sequences.generic;
        const genId = (prefix: string) => {
          generic += 1;
          return `${prefix}-${generic}`;
        };
        for (const item of draft.workflowTasks) {
          if (
            item.instanceId === targetInstance.id &&
            item.status === 'pending'
          ) {
            item.status = 'cancelled';
          }
        }
        targetInstance.status = 'terminated';
        targetInstance.currentNodeId = null;
        targetInstance.endedAt = now;
        draft.workflowActions.push(
          makeAction(genId('wfa'), {
            instanceId: targetInstance.id,
            recordId: targetRecord.id,
            taskId: targetTask.id,
            nodeId: targetTask.nodeId,
            nodeName: targetTask.nodeName,
            action: 'terminate',
            operatorId: user.id,
            comment: input.comment,
            attachments: input.attachments,
            targetNodeId: null,
            targetNodeName: null,
            ccUserIds: [],
            createdAt: now,
          }),
        );
        Object.assign(
          targetRecord.sys,
          statusPatch(
            snapshot.workflow,
            { type: 'terminate' },
            record.sys.status,
            null,
            null,
          ),
        );
        targetRecord.sys.workflowInstanceId = targetInstance.id;
        targetRecord.sys.updateBy = user.id;
        targetRecord.sys.updateTime = now;
        targetRecord.rev += 1;
        draft.sequences.generic = generic;
        saved = targetRecord;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '终止失败，请重试');
      }
      return saved;
    });
  },

  getWorkflowDetail(ledgerId, recordId, terminal) {
    return run('getWorkflowDetail', () => {
      const state = getState();
      currentUserOf(state);
      const ledger = findLedger(state, ledgerId);
      const record = findLiveRecord(state, ledger.id, recordId);
      const forbiddenMessage = '当前无权查看该记录的审批记录';
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', forbiddenMessage);
      }
      if (!allowedOps(state, ledger, terminal).includes('approvalRecord')) {
        throw new ServiceError('FORBIDDEN', forbiddenMessage);
      }
      return buildWorkflowDetail(state, ledger, record);
    });
  },

  getApprovalForm(taskId) {
    return run('getApprovalForm', () => {
      const state = getState();
      const user = currentUserOf(state);
      const task = state.workflowTasks.find((item) => item.id === taskId);
      if (!task) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_TASK);
      }
      if (!task.openToAll && !task.assigneeIds.includes(user.id)) {
        throw new ServiceError(
          'FORBIDDEN',
          '当前用户不是该任务的办理人，无法查看审批表单',
        );
      }
      const instance = state.workflowInstances.find(
        (item) => item.id === task.instanceId,
      );
      if (!instance) {
        throw new ServiceError('NOT_FOUND', '流程实例不存在');
      }
      const ledger = findLedger(state, instance.ledgerId);
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      const snapshot = snapshotOfVersion(ledger, instance.definitionVersion);
      const node = snapshot.workflow.nodes.find(
        (item): item is ApprovalNode =>
          item.id === task.nodeId && item.kind === 'approval',
      );
      if (!node) {
        const message = '审批节点不存在';
        throw new ServiceError('VALIDATION', message, [
          workflowIssue(task.nodeId, message),
        ]);
      }
      const signers = node.sign.sameAsApprover
        ? [{ userId: user.id, name: user.name }]
        : resolveAssignees(
            node.sign.signers,
            assigneeContextOf(state, snapshot, record),
          ).userIds.map((userId) => ({
            userId,
            name:
              state.platform.users.find((item) => item.id === userId)?.name ??
              userId,
          }));
      return {
        task,
        instance,
        record,
        form: snapshot.form,
        node,
        backTargets: backTargetsOf(
          snapshot.workflow,
          instance.id,
          state.workflowTasks,
        ),
        signers,
      };
    });
  },
};
