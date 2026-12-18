import { deepClone } from '../clone';
import { WORKFLOW_STATUS_DICT_ID } from '../constants';
import { applyAllConditionalDefaults } from '../rules/conditionalDefaults';
import {
  allowedOps,
  canEnterLedger,
  canSeeRecord,
  latestInstanceOf,
} from '../rules/dataScope';
import { normalizeFormValues, validateFormValues } from '../rules/formValues';
import { nodeValueServerWrites } from '../rules/nodeValueDefault';
import { currentSnapshotOf } from '../rules/publishPreview';
import { effectiveFormFor } from '../rules/recordSave/permissions';
import {
  advance,
  isApprovalInvolved,
  resolveAssignees,
  taskPassed,
} from '../rules/workflow';
import type { AssigneeContext } from '../rules/workflowAssignees';
import {
  defaultBackTarget,
  effectiveOperations,
  normalOutgoingEdges,
  workflowActionLabel,
} from '../rules/workflowOperations';
import { workflowParticipants } from '../rules/workflowParticipants';
import { progressStates } from '../rules/workflowProgress';
import {
  resolveApprovalSignatures,
  validateApprovalSignatures,
} from '../rules/workflowSign';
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
  ApprovalNode,
  AttachmentValue,
  ConfigSnapshot,
  DateTimeStr,
  DemoState,
  FieldValue,
  ID,
  LedgerFunction,
  LedgerRecord,
  StartNode,
  User,
  WorkflowAction,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowInstance,
  WorkflowNode,
  WorkflowTask,
} from '../types';
import { run } from './core';
import { selectSourceCtxOf, valueSourceCtxOf } from './runtime';
import {
  getWorkflowRecordViewImpl,
  listAddableWorkflowLedgersImpl,
  listNodeCandidatesImpl,
  listWorkflowDocFiltersImpl,
  listWorkflowDocsImpl,
} from './workflowDocs';

type EndNode = Extract<WorkflowNode, { kind: 'end' }>;
type CcNode = Extract<WorkflowNode, { kind: 'cc' }>;

const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_RECORD = '记录已删除';
const NOT_FOUND_TASK = '任务不存在或已处理';
const CONFLICT_TASK = '该任务已处理，请刷新后查看';
const NOT_ASSIGNEE = '你不是当前办理人，无法处理该任务';
const CONFLICT_RECORD = '记录已更新，请刷新并核对后再保存';
const VALIDATION_SUBMIT = '请修正表单中的错误后再提交';
const VALIDATION_SAVE = '请修正表单中的错误后再保存';
const VALIDATION_WORKFLOW = '流程配置有误，请联系管理员';
const WITHDRAW_FORBIDDEN = '仅发起人可以撤回该流程';
const SUBMIT_CREATOR_FORBIDDEN = '只有创建人可以提交该记录';
const NODE_OP_FORBIDDEN = '当前节点未开放该操作';
const REASON_REQUIRED = '请填写原因';
const WORKFLOW_CONFIG_EXCEPTION =
  '流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点';
const SIGN_REQUIRED = '请完成签字';
const ATTACHMENT_TYPE_MESSAGE = '不支持该文件格式，请选择支持的文件';
const TRANSFER_TARGET_INVALID = '转办接收人无效，请重新选择';
const DASH_TEXT = '-';
const APPROVAL_ATTACHMENT_EXTS = new Set([
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'txt',
  'pdf',
  'zip',
]);

function emptyWorkflowFallback(): WorkflowConfig {
  return {
    statusSourceId: WORKFLOW_STATUS_DICT_ID,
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

/**
 * 签字人候选（契约 v2.5：照现有 targetSigners）：不限签字时为空数组（识别到任何人都可以签）；
 * 指定签字时为按签字人配置解析出的范围内人员（去重）。
 */
function signerCandidatesOf(
  state: DemoState,
  snapshot: ConfigSnapshot,
  node: ApprovalNode,
  record: LedgerRecord,
  _user: User,
): Array<{ userId: ID; name: string }> {
  if (node.sign.scope === 'any') {
    return [];
  }
  const resolved = resolveAssignees(
    node.sign.signers,
    assigneeContextOf(state, snapshot, record),
  );
  const ids = resolved.openToAll
    ? state.platform.users.filter((item) => item.enabled).map((item) => item.id)
    : resolved.userIds;
  const seen = new Set<ID>();
  const list: Array<{ userId: ID; name: string }> = [];
  for (const userId of ids) {
    if (seen.has(userId)) {
      continue;
    }
    seen.add(userId);
    const found = state.platform.users.find((item) => item.id === userId);
    if (found) {
      list.push({ userId: found.id, name: found.name });
    }
  }
  return list;
}

/** 服务端节点操作校验：当前节点实际开放的操作里没有该项则拒绝。 */
function ensureNodeOperationOpen(
  node: ApprovalNode,
  instance: WorkflowInstance,
  key: 'approve' | 'draft' | 'back' | 'terminate' | 'transfer',
): void {
  const open = effectiveOperations(node, instance.pendingOperation);
  if (!open.some((operation) => operation.key === key)) {
    throw new ServiceError('FORBIDDEN', NODE_OP_FORBIDDEN);
  }
}

/** 转办、终止、退回的原因必填（trim 后非空），返回规范化后的原因。 */
function requireReason(comment: string, nodeId: ID): string {
  const trimmed = comment.trim();
  if (trimmed.length === 0) {
    throw new ServiceError('VALIDATION', REASON_REQUIRED, [
      workflowIssue(nodeId, REASON_REQUIRED),
    ]);
  }
  return trimmed;
}

/** 正常审批使用的流程配置：跳过当前节点的审批后生效目标出线。 */
function normalAdvanceConfig(
  config: WorkflowConfig,
  nodeId: ID,
): WorkflowConfig | null {
  const normalEdges = normalOutgoingEdges(config, nodeId);
  if (normalEdges.length === 0) {
    return null;
  }
  const allowedEdgeIds = new Set(normalEdges.map((edge) => edge.id));
  return {
    ...config,
    edges: config.edges.filter(
      (edge) => edge.sourceId !== nodeId || allowedEdgeIds.has(edge.id),
    ),
  };
}

/** 审批后生效目标实际到达的审批节点：T 是审批节点即 T，T 是条件节点则按出线求值。 */
function resolveEffectApprovalNode(
  config: WorkflowConfig,
  effectAfterNodeId: ID,
  record: LedgerRecord,
): ApprovalNode {
  const target = config.nodes.find((node) => node.id === effectAfterNodeId);
  if (!target) {
    throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW, [
      workflowIssue(effectAfterNodeId, VALIDATION_WORKFLOW),
    ]);
  }
  if (target.kind === 'approval') {
    return target;
  }
  if (target.kind === 'condition') {
    const advanced = advance(config, target.id, record.values, record);
    if (!advanced.ok) {
      throw new ServiceError('VALIDATION', advanced.message, [
        workflowIssue(target.id, advanced.message),
      ]);
    }
    if (advanced.target.kind === 'approval') {
      return advanced.target;
    }
  }
  throw new ServiceError('VALIDATION', WORKFLOW_CONFIG_EXCEPTION, [
    workflowIssue(effectAfterNodeId, WORKFLOW_CONFIG_EXCEPTION),
  ]);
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

/** 只保留当前节点可编辑字段的值；不可编辑字段的值静默忽略（Q03-4）。 */
function pickEditableValues(
  values: Record<ID, FieldValue>,
  editableFieldIds: readonly ID[],
): Record<ID, FieldValue> {
  const allowed = new Set(editableFieldIds);
  const result: Record<ID, FieldValue> = {};
  for (const [fieldId, value] of Object.entries(values)) {
    if (allowed.has(fieldId)) {
      result[fieldId] = value;
    }
  }
  return result;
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
    requestedOperation?: WorkflowAction['requestedOperation'];
    operatorId: ID;
    comment: string;
    attachments: AttachmentValue[];
    targetNodeId: ID | null;
    targetNodeName: string | null;
    ccUserIds?: ID[];
    transferToId?: ID | null;
    signatures?: WorkflowAction['signatures'];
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
    ...(base.requestedOperation
      ? { requestedOperation: base.requestedOperation }
      : {}),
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

function parseTime(value: DateTimeStr): number {
  return Date.parse(`${value.replace(' ', 'T')}+08:00`);
}

/**
 * 耗时文案：不足 1 小时「12分38秒」，不足 1 天「1小时23分」，1 天及以上「2天3小时」。
 */
function durationTextBetween(start: DateTimeStr, end: DateTimeStr): string {
  const diff = Math.max(0, parseTime(end) - parseTime(start));
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) {
    return `${days}天${hours}小时`;
  }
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

function snapshotOfInstance(
  ledger: LedgerFunction,
  instance: WorkflowInstance | null,
): ConfigSnapshot | null {
  if (instance) {
    return (
      ledger.versions.find(
        (item) => item.version === instance.definitionVersion,
      )?.snapshot ?? null
    );
  }
  return (
    ledger.versions.find((item) => item.version === ledger.currentVersion)
      ?.snapshot ??
    ledger.draft ??
    null
  );
}

function sortedByStart(items: WorkflowInstance[]): WorkflowInstance[] {
  return items
    .map((instance, index) => ({ instance, index }))
    .sort((left, right) =>
      left.instance.startedAt === right.instance.startedAt
        ? left.index - right.index
        : left.instance.startedAt < right.instance.startedAt
          ? -1
          : 1,
    )
    .map((item) => item.instance);
}

function sortedByCreatedAt<T extends { createdAt: DateTimeStr }>(
  items: T[],
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) =>
      left.item.createdAt === right.item.createdAt
        ? left.index - right.index
        : left.item.createdAt < right.item.createdAt
          ? -1
          : 1,
    )
    .map((entry) => entry.item);
}

interface FlowRowEntry {
  row: FlowRecordRow;
  sortTime: DateTimeStr | null;
  order: number;
}

function buildFlowRecordRows(
  state: DemoState,
  definition: WorkflowConfig,
  record: LedgerRecord,
  instances: WorkflowInstance[],
  latestInstance: WorkflowInstance | null,
): FlowRecordRow[] {
  const instanceIds = new Set(instances.map((item) => item.id));
  const tasks = state.workflowTasks.filter((task) =>
    instanceIds.has(task.instanceId),
  );
  const actions = state.workflowActions.filter((action) =>
    instanceIds.has(action.instanceId),
  );
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const rows: FlowRecordRow[] = [];

  for (const instance of instances) {
    const instanceTasks = tasks.filter(
      (task) => task.instanceId === instance.id,
    );
    const instanceActions = sortedByCreatedAt(
      actions.filter((action) => action.instanceId === instance.id),
    );
    const entries: FlowRowEntry[] = [];
    let order = 0;

    for (const action of instanceActions) {
      let arrivedAt: DateTimeStr;
      if (action.action === 'submit') {
        arrivedAt = instance.startedAt;
      } else if (action.taskId) {
        arrivedAt = taskById.get(action.taskId)?.createdAt ?? action.createdAt;
      } else {
        arrivedAt = action.createdAt;
      }
      const completedAt = action.createdAt;
      entries.push({
        row: {
          seq: 0,
          nodeName: action.nodeName,
          handlerName:
            action.action === 'cc'
              ? namesOfUsers(state, action.ccUserIds).join('、') || DASH_TEXT
              : namesOfUsers(state, [action.operatorId]).join('、') ||
                DASH_TEXT,
          actionLabel: workflowActionLabel(action),
          state: 'done',
          comment: action.comment.length > 0 ? action.comment : null,
          arrivedAt,
          completedAt,
          durationText: durationTextBetween(arrivedAt, completedAt),
          attachments: deepClone(action.attachments),
          signatures: deepClone(action.signatures),
        },
        sortTime: arrivedAt,
        order: order++,
      });
    }

    if (latestInstance && instance.id === latestInstance.id) {
      const pendingTasks = sortedByCreatedAt(
        instanceTasks.filter((task) => task.status === 'pending'),
      );
      const activeEntry = (
        task: WorkflowTask,
        handlerName: string,
      ): FlowRowEntry => ({
        row: {
          seq: 0,
          nodeName: task.nodeName,
          handlerName,
          actionLabel: '办理中',
          state: 'active',
          comment: null,
          arrivedAt: task.createdAt,
          completedAt: null,
          durationText: null,
          attachments: [],
          signatures: [],
        },
        sortTime: task.createdAt,
        order: order++,
      });

      for (const task of pendingTasks) {
        if (task.openToAll) {
          entries.push(activeEntry(task, '所有人'));
          continue;
        }
        if (task.mode === 'ratio' && task.assigneeIds.length > 1) {
          const remaining = task.assigneeIds.filter(
            (userId) => !task.approvedByIds.includes(userId),
          );
          const targets = remaining.length > 0 ? remaining : task.assigneeIds;
          for (const userId of targets) {
            entries.push(
              activeEntry(
                task,
                namesOfUsers(state, [userId]).join('、') || DASH_TEXT,
              ),
            );
          }
          continue;
        }
        entries.push(
          activeEntry(
            task,
            namesOfUsers(state, task.assigneeIds).join('、') || DASH_TEXT,
          ),
        );
      }

      // 待办理：当前进行中的实例沿流程图向后，列出尚未抵达的审批节点。
      if (instance.status === 'running' && instance.currentNodeId) {
        const visited = new Set<ID>();
        let currentId: ID | null = instance.currentNodeId;
        let guard = 0;
        while (
          currentId &&
          guard < definition.nodes.length + definition.edges.length + 5
        ) {
          guard += 1;
          if (visited.has(currentId)) {
            break;
          }
          visited.add(currentId);
          const normalConfig = normalAdvanceConfig(definition, currentId);
          if (!normalConfig) {
            break;
          }
          const advanced = advance(
            normalConfig,
            currentId,
            record.values,
            record,
          );
          if (!advanced.ok || advanced.target.kind !== 'approval') {
            break;
          }
          entries.push({
            row: {
              seq: 0,
              nodeName: advanced.target.name,
              handlerName: DASH_TEXT,
              actionLabel: '待办理',
              state: 'pending',
              comment: null,
              arrivedAt: null,
              completedAt: null,
              durationText: null,
              attachments: [],
              signatures: [],
            },
            sortTime: null,
            order: order++,
          });
          currentId = advanced.target.id;
        }
      }
    }

    entries.sort((left, right) => {
      if (left.sortTime === null && right.sortTime === null) {
        return left.order - right.order;
      }
      if (left.sortTime === null) {
        return 1;
      }
      if (right.sortTime === null) {
        return -1;
      }
      if (left.sortTime !== right.sortTime) {
        return left.sortTime < right.sortTime ? -1 : 1;
      }
      return left.order - right.order;
    });
    for (const entry of entries) {
      rows.push(entry.row);
    }
  }

  rows.forEach((row, index) => {
    row.seq = index + 1;
  });
  return rows;
}

function buildWorkflowDetail(
  state: DemoState,
  ledger: LedgerFunction,
  record: LedgerRecord,
): WorkflowDetail {
  const instances = sortedByStart(
    state.workflowInstances.filter(
      (instance) =>
        instance.ledgerId === ledger.id && instance.recordId === record.id,
    ),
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
  const progress = progressStates(
    definition,
    instance,
    actions,
    tasks,
    record.values,
    record,
  );
  const displaySnapshot = snapshotOfInstance(ledger, instance);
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
      const context: AssigneeContext = displaySnapshot
        ? assigneeContextOf(state, displaySnapshot, record)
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
      actionLabel: latestAction ? workflowActionLabel(latestAction) : null,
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

  const rows = buildFlowRecordRows(
    state,
    definition,
    record,
    instances,
    instance,
  );

  return { instance, definition, nodes, edges, records: rows };
}

function ensureAttachmentsAllowed(attachments: AttachmentValue[]): void {
  for (const item of attachments) {
    const ext = item.ext.replace(/^\./u, '').toLowerCase();
    if (!APPROVAL_ATTACHMENT_EXTS.has(ext)) {
      throw new ServiceError('VALIDATION', ATTACHMENT_TYPE_MESSAGE, [
        {
          tab: 'form',
          target: 'attachments',
          message: ATTACHMENT_TYPE_MESSAGE,
        },
      ]);
    }
  }
}

interface TaskActionContext {
  state: DemoState;
  user: User;
  task: WorkflowTask;
  instance: WorkflowInstance;
  ledger: LedgerFunction;
  record: LedgerRecord;
  snapshot: ConfigSnapshot;
  config: WorkflowConfig;
  node: ApprovalNode;
}

/** 审批类动作的共同前置校验（读取阶段执行，写入在 updateState 一次完成）。 */
function loadTaskActionContext(
  state: DemoState,
  taskId: ID,
  terminal: 'web' | 'app',
  forbiddenMessage: string,
  options: { checkApproved?: boolean } = {},
): TaskActionContext {
  const user = currentUserOf(state);
  const task = state.workflowTasks.find((item) => item.id === taskId);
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
  ensureCanOperate(state, ledger, terminal, 'approve', forbiddenMessage);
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
  const record = findLiveRecord(state, ledger.id, instance.recordId);
  if (task.status !== 'pending' || instance.status !== 'running') {
    throw new ServiceError('CONFLICT', CONFLICT_TASK);
  }
  if (!task.openToAll && !task.assigneeIds.includes(user.id)) {
    throw new ServiceError('FORBIDDEN', NOT_ASSIGNEE);
  }
  if (options.checkApproved && task.approvedByIds.includes(user.id)) {
    throw new ServiceError('CONFLICT', CONFLICT_TASK);
  }
  return {
    state,
    user,
    task,
    instance,
    ledger,
    record,
    snapshot,
    config: snapshot.workflow,
    node,
  };
}

/** 流程与审批服务（契约 v2.0，Q03 实现）。 */
export const workflowService: Pick<
  LedgerService,
  | 'submitRecord'
  | 'saveTaskDraft'
  | 'approveTask'
  | 'saveUserSignature'
  | 'getUserSignature'
  | 'backTask'
  | 'terminateTask'
  | 'transferTask'
  | 'withdrawInstance'
  | 'listWorkflowDocs'
  | 'listWorkflowDocFilters'
  | 'getWorkflowDetail'
  | 'listNodeCandidates'
  | 'listAddableWorkflowLedgers'
  | 'getWorkflowRecordView'
  | 'getApprovalForm'
> = {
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
      if (record.sys.createBy !== user.id) {
        throw new ServiceError('FORBIDDEN', SUBMIT_CREATOR_FORBIDDEN);
      }
      const latestInstance = latestInstanceOf(state, ledger.id, record.id);
      const stage = latestInstance?.status ?? null;
      if (stage !== null && stage !== 'withdrawn' && stage !== 'back') {
        throw new ServiceError(
          'CONFLICT',
          '当前记录状态不能提交审批，请刷新后查看',
        );
      }
      const start = startNodeOf(config);
      const now = nowStr();
      const defaultsCtx = valueSourceCtxOf(
        state,
        snapshot.form,
        record.values,
        user,
        now,
        record,
      );
      const withDefaults = applyAllConditionalDefaults(
        snapshot.form,
        record.values,
        defaultsCtx,
      );
      // 按开始节点的表单内容校验必填，问题定位到字段。
      const startForm = effectiveFormFor(snapshot, 'start');
      // 本节点不可编辑或不可见字段的节点取值由服务端在提交时写入。
      const nodeWrites = nodeValueServerWrites({
        form: snapshot.form,
        nodeId: start.id,
        actor: { id: user.id, name: user.name },
        time: now,
        editableFieldIds: startForm.editableFieldIds,
      });
      const finalValues =
        Object.keys(nodeWrites).length > 0
          ? { ...withDefaults, ...nodeWrites }
          : withDefaults;
      const finalRecord: LedgerRecord = { ...record, values: finalValues };

      const fieldErrors = validateFormValues(startForm.form, finalValues, {
        mode: 'edit',
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      const issues = formIssues(fieldErrors);
      if (issues.length > 0) {
        throw new ServiceError('VALIDATION', VALIDATION_SUBMIT, issues);
      }

      const advanced = advance(config, start.id, finalValues, finalRecord);
      if (!advanced.ok) {
        throw new ServiceError('VALIDATION', advanced.message, [
          workflowIssue(start.id, advanced.message),
        ]);
      }

      const ccData = advanced.ccNodes
        .filter((node): node is CcNode => node.kind === 'cc')
        .map((ccNode) => ({
          nodeId: ccNode.id,
          nodeName: ccNode.name,
          ccUserIds: resolveCcRecipients(state, ccNode, snapshot, finalRecord),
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
          finalRecord,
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
          pendingOperation: null,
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
        target.values = deepClone(finalValues);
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

  saveTaskDraft(input) {
    return run('saveTaskDraft', () => {
      const state = getState();
      const context = loadTaskActionContext(
        state,
        input.taskId,
        input.terminal,
        '当前无权审批该记录',
      );
      const { user, task, instance, ledger, record, snapshot, node } = context;
      ensureNodeOperationOpen(node, instance, 'draft');
      if (input.baseRev !== record.rev) {
        throw new ServiceError('CONFLICT', CONFLICT_RECORD);
      }
      const effective = effectiveFormFor(snapshot, node.id, {
        relaxRequired: true,
      });
      const editableValues = pickEditableValues(
        input.values,
        effective.editableFieldIds,
      );
      const normalized = normalizeFormValues(
        effective.form,
        editableValues,
        'edit',
      );
      const nextValues: Record<ID, FieldValue> = {
        ...record.values,
        ...normalized,
      };
      const now = nowStr();
      const defaultsCtx = valueSourceCtxOf(
        state,
        snapshot.form,
        nextValues,
        user,
        now,
        record,
      );
      const finalValues = applyAllConditionalDefaults(
        snapshot.form,
        nextValues,
        defaultsCtx,
      );
      const fieldErrors = validateFormValues(effective.form, finalValues, {
        mode: 'edit',
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(
          'VALIDATION',
          VALIDATION_SAVE,
          formIssues(fieldErrors),
        );
      }

      let saved: LedgerRecord | null = null;
      updateState((draft) => {
        const target = draft.records.find(
          (item) =>
            item.id === record.id &&
            item.ledgerId === ledger.id &&
            !item.deleted,
        );
        if (!target) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        const targetTask = draft.workflowTasks.find(
          (item) => item.id === task.id,
        );
        if (!targetTask || targetTask.status !== 'pending') {
          throw new ServiceError('CONFLICT', CONFLICT_TASK);
        }
        target.values = deepClone(finalValues);
        target.sys.updateBy = user.id;
        target.sys.updateTime = now;
        target.rev += 1;
        saved = target;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '暂存失败，请重试');
      }
      return saved;
    });
  },

  approveTask(input) {
    return run('approveTask', () => {
      const state = getState();
      const context = loadTaskActionContext(
        state,
        input.taskId,
        input.terminal,
        '当前无权审批该记录',
        { checkApproved: true },
      );
      const { user, task, instance, ledger, record, snapshot, config, node } =
        context;
      ensureNodeOperationOpen(node, instance, 'approve');
      if (input.baseRev !== record.rev) {
        throw new ServiceError('CONFLICT', CONFLICT_RECORD);
      }

      // 一律按实例启动版本的流程与表单执行（改版不影响审批中的实例）。
      const effective = effectiveFormFor(snapshot, node.id);
      const editableValues = pickEditableValues(
        input.values,
        effective.editableFieldIds,
      );
      const normalized = normalizeFormValues(
        effective.form,
        editableValues,
        'edit',
      );
      const baseValues: Record<ID, FieldValue> = {
        ...record.values,
        ...normalized,
      };
      const now = nowStr();
      const defaultsCtx = valueSourceCtxOf(
        state,
        snapshot.form,
        baseValues,
        user,
        now,
        record,
      );
      const withDefaults = applyAllConditionalDefaults(
        snapshot.form,
        baseValues,
        defaultsCtx,
      );
      // 本节点不可编辑或不可见字段的节点取值由服务端在审批成功时写入。
      const nodeWrites = nodeValueServerWrites({
        form: snapshot.form,
        nodeId: node.id,
        actor: { id: user.id, name: user.name },
        time: now,
        editableFieldIds: effective.editableFieldIds,
      });
      const nextValues =
        Object.keys(nodeWrites).length > 0
          ? { ...withDefaults, ...nodeWrites }
          : withDefaults;
      const fieldErrors = validateFormValues(effective.form, nextValues, {
        mode: 'edit',
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(
          'VALIDATION',
          VALIDATION_SUBMIT,
          formIssues(fieldErrors),
        );
      }
      const evalRecord: LedgerRecord = { ...record, values: nextValues };

      const signatureLibrary = state.platform.userSignatures ?? {};
      let resolvedSignatures: WorkflowAction['signatures'] = [];
      if (node.sign.required) {
        const signers = signerCandidatesOf(
          state,
          snapshot,
          node,
          evalRecord,
          user,
        );
        const invalid = validateApprovalSignatures({
          multiple: node.sign.multiple,
          scope: node.sign.scope,
          signers,
          userSignatures: signatureLibrary,
          signatures: input.signatures,
        });
        if (invalid) {
          throw new ServiceError('VALIDATION', SIGN_REQUIRED, [
            workflowIssue(node.id, SIGN_REQUIRED),
          ]);
        }
        resolvedSignatures = resolveApprovalSignatures({
          signatures: input.signatures,
          users: state.platform.users,
          userSignatures: signatureLibrary,
          signedAt: now,
        });
      }
      ensureAttachmentsAllowed(input.attachments);

      const approvedByIds = [...task.approvedByIds, user.id];
      const passed = taskPassed({ ...task, approvedByIds });
      const pendingOperation =
        instance.pendingOperation &&
        instance.pendingOperation.approvalNodeId === task.nodeId
          ? instance.pendingOperation
          : null;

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
      let pendingTerminate = false;
      let pendingTransferNode: ApprovalNode | null = null;
      if (passed) {
        if (pendingOperation) {
          if (pendingOperation.key === 'transfer') {
            const fromNode = config.nodes.find(
              (item): item is ApprovalNode =>
                item.id === pendingOperation.fromNodeId &&
                item.kind === 'approval',
            );
            if (!fromNode || !pendingOperation.targetUserId) {
              throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
            }
            pendingTransferNode = fromNode;
          } else {
            pendingTerminate = true;
          }
        } else {
          const normalConfig = normalAdvanceConfig(config, task.nodeId);
          if (!normalConfig) {
            throw new ServiceError('VALIDATION', WORKFLOW_CONFIG_EXCEPTION, [
              workflowIssue(task.nodeId, WORKFLOW_CONFIG_EXCEPTION),
            ]);
          }
          const advanced = advance(
            normalConfig,
            task.nodeId,
            nextValues,
            evalRecord,
          );
          if (!advanced.ok) {
            throw new ServiceError('VALIDATION', advanced.message, [
              workflowIssue(task.nodeId, advanced.message),
            ]);
          }
          ccData = advanced.ccNodes
            .filter((node): node is CcNode => node.kind === 'cc')
            .map((ccNode) => ({
              nodeId: ccNode.id,
              nodeName: ccNode.name,
              ccUserIds: resolveCcRecipients(
                state,
                ccNode,
                snapshot,
                evalRecord,
              ),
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
          } else {
            throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
          }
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
            signatures: resolvedSignatures,
            createdAt: now,
          }),
        );
        if (passed && pendingOperation) {
          if (pendingTerminate) {
            for (const item of draft.workflowTasks) {
              if (
                item.instanceId === targetInstance.id &&
                item.status === 'pending'
              ) {
                item.status = 'cancelled';
              }
            }
            draft.workflowActions.push(
              makeAction(genId('wfa'), {
                instanceId: targetInstance.id,
                recordId: targetRecord.id,
                taskId: targetTask.id,
                nodeId: targetTask.nodeId,
                nodeName: targetTask.nodeName,
                action: 'terminate',
                operatorId: user.id,
                comment: `审批后生效：${pendingOperation.comment}`,
                attachments: [],
                targetNodeId: null,
                targetNodeName: null,
                ccUserIds: [],
                createdAt: now,
              }),
            );
            targetInstance.status = 'terminated';
            targetInstance.currentNodeId = null;
            targetInstance.endedAt = now;
            targetInstance.pendingOperation = null;
            Object.assign(
              targetRecord.sys,
              statusPatch(
                config,
                { type: 'terminate' },
                record.sys.status,
                null,
                null,
              ),
            );
          } else if (pendingTransferNode && pendingOperation.targetUserId) {
            const targetUserId = pendingOperation.targetUserId;
            draft.workflowActions.push(
              makeAction(genId('wfa'), {
                instanceId: targetInstance.id,
                recordId: targetRecord.id,
                taskId: targetTask.id,
                nodeId: targetTask.nodeId,
                nodeName: targetTask.nodeName,
                action: 'transfer',
                operatorId: user.id,
                comment: `审批后生效：${pendingOperation.comment}`,
                attachments: [],
                targetNodeId: null,
                targetNodeName: null,
                ccUserIds: [],
                transferToId: targetUserId,
                createdAt: now,
              }),
            );
            draft.workflowTasks.push({
              id: genId('wft'),
              instanceId: targetInstance.id,
              nodeId: pendingTransferNode.id,
              nodeName: pendingTransferNode.name,
              status: 'pending',
              assigneeIds: [targetUserId],
              openToAll: false,
              mode: pendingTransferNode.mode,
              ratio: pendingTransferNode.ratio,
              approvedByIds: [],
              createdAt: now,
              completedAt: null,
            });
            targetInstance.status = 'running';
            targetInstance.currentNodeId = pendingTransferNode.id;
            targetInstance.endedAt = null;
            targetInstance.pendingOperation = null;
            Object.assign(
              targetRecord.sys,
              statusPatch(
                config,
                { type: 'advanceToNode', nodeId: pendingTransferNode.id },
                record.sys.status,
                pendingTransferNode.name,
                [targetUserId],
              ),
            );
          } else {
            throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
          }
        } else if (passed) {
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
          if (nextTask) {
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
          } else if (endNode) {
            targetInstance.status =
              endNode.result === 'approved' ? 'approved' : 'terminated';
            targetInstance.currentNodeId = null;
            targetInstance.endedAt = now;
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
          } else {
            throw new ServiceError('VALIDATION', VALIDATION_WORKFLOW);
          }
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

  saveUserSignature(input) {
    return run('saveUserSignature', () => {
      const state = getState();
      currentUserOf(state);
      if (!state.platform.users.some((item) => item.id === input.userId)) {
        throw new ServiceError('NOT_FOUND', '人员不存在');
      }
      if (input.image.trim().length === 0) {
        throw new ServiceError('VALIDATION', SIGN_REQUIRED, [
          workflowIssue(input.userId, SIGN_REQUIRED),
        ]);
      }
      updateState((draft) => {
        draft.platform.userSignatures[input.userId] = input.image;
      });
    });
  },

  getUserSignature(userId) {
    return run('getUserSignature', () => {
      const state = getState();
      currentUserOf(state);
      const image = state.platform.userSignatures[userId];
      return typeof image === 'string' && image.trim().length > 0
        ? image
        : null;
    });
  },

  backTask(input) {
    return run('backTask', () => {
      const state = getState();
      const context = loadTaskActionContext(
        state,
        input.taskId,
        input.terminal,
        '当前无权退回该记录',
        { checkApproved: true },
      );
      const { user, task, instance, ledger, record, snapshot, config, node } =
        context;
      ensureNodeOperationOpen(node, instance, 'back');
      const reason = requireReason(input.comment, node.id);
      ensureAttachmentsAllowed(input.attachments);
      const now = nowStr();
      const pendingOperation =
        instance.pendingOperation &&
        instance.pendingOperation.approvalNodeId === task.nodeId
          ? instance.pendingOperation
          : null;

      let target: { nodeId: ID; nodeName: string };
      let isStartTarget = false;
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
      if (pendingOperation) {
        // 待生效操作的审批目标：退回即作废，固定回到发起节点 N。
        if (input.targetNodeId !== pendingOperation.fromNodeId) {
          const message = '退回目标无效，请重新选择';
          throw new ServiceError('VALIDATION', message, [
            workflowIssue(input.targetNodeId, message),
          ]);
        }
        const fromNode = config.nodes.find(
          (item): item is ApprovalNode =>
            item.id === pendingOperation.fromNodeId && item.kind === 'approval',
        );
        if (!fromNode) {
          const message = '退回目标无效，请重新选择';
          throw new ServiceError('VALIDATION', message, [
            workflowIssue(pendingOperation.fromNodeId, message),
          ]);
        }
        const resolved = resolveApprovalAssignees(
          state,
          fromNode,
          snapshot,
          record,
        );
        target = { nodeId: fromNode.id, nodeName: fromNode.name };
        newTask = {
          nodeId: fromNode.id,
          nodeName: fromNode.name,
          assigneeIds: resolved.assigneeIds,
          openToAll: resolved.openToAll,
          mode: fromNode.mode,
          ratio: fromNode.ratio,
        };
        sysPatch = statusPatch(
          config,
          { type: 'advanceToNode', nodeId: fromNode.id },
          record.sys.status,
          fromNode.name,
          resolved.openToAll ? [] : resolved.assigneeIds,
        );
      } else {
        const targets = backTargetsOf(config, instance.id, state.workflowTasks);
        const found = targets.find(
          (item) => item.nodeId === input.targetNodeId,
        );
        if (!found) {
          const message = '退回目标无效，请重新选择';
          throw new ServiceError('VALIDATION', message, [
            workflowIssue(input.targetNodeId, message),
          ]);
        }
        target = found;
        const start = config.nodes.find(
          (item): item is StartNode => item.kind === 'start',
        );
        isStartTarget = start ? target.nodeId === start.id : false;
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
            comment: reason,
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
        if (pendingOperation) {
          targetInstance.pendingOperation = null;
        }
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

  terminateTask(input) {
    return run('terminateTask', () => {
      const state = getState();
      const context = loadTaskActionContext(
        state,
        input.taskId,
        input.terminal,
        '当前无权终止该记录',
      );
      const { user, instance, ledger, record, snapshot, config, node } =
        context;
      ensureNodeOperationOpen(node, instance, 'terminate');
      const reason = requireReason(input.comment, node.id);
      ensureAttachmentsAllowed(input.attachments);
      const operation = effectiveOperations(
        node,
        instance.pendingOperation,
      ).find((item) => item.key === 'terminate');
      const effectAfterNodeId = operation?.effectAfterNodeId ?? null;
      let effectSetup: {
        node: ApprovalNode;
        assigneeIds: ID[];
        openToAll: boolean;
      } | null = null;
      if (effectAfterNodeId) {
        const targetNode = resolveEffectApprovalNode(
          config,
          effectAfterNodeId,
          record,
        );
        const resolved = resolveApprovalAssignees(
          state,
          targetNode,
          snapshot,
          record,
        );
        effectSetup = {
          node: targetNode,
          assigneeIds: resolved.assigneeIds,
          openToAll: resolved.openToAll,
        };
      }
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
        if (effectSetup) {
          targetTask.status = 'completed';
          targetTask.completedAt = now;
          draft.workflowActions.push(
            makeAction(genId('wfa'), {
              instanceId: targetInstance.id,
              recordId: targetRecord.id,
              taskId: targetTask.id,
              nodeId: targetTask.nodeId,
              nodeName: targetTask.nodeName,
              action: 'request',
              requestedOperation: 'terminate',
              operatorId: user.id,
              comment: reason,
              attachments: input.attachments,
              targetNodeId: null,
              targetNodeName: null,
              ccUserIds: [],
              createdAt: now,
            }),
          );
          draft.workflowTasks.push({
            id: genId('wft'),
            instanceId: targetInstance.id,
            nodeId: effectSetup.node.id,
            nodeName: effectSetup.node.name,
            status: 'pending',
            assigneeIds: [...effectSetup.assigneeIds],
            openToAll: effectSetup.openToAll,
            mode: effectSetup.node.mode,
            ratio: effectSetup.node.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
          targetInstance.status = 'running';
          targetInstance.currentNodeId = effectSetup.node.id;
          targetInstance.endedAt = null;
          targetInstance.pendingOperation = {
            key: 'terminate',
            fromNodeId: targetTask.nodeId,
            requestedBy: user.id,
            requestedAt: now,
            comment: reason,
            targetUserId: null,
            approvalNodeId: effectSetup.node.id,
          };
          Object.assign(
            targetRecord.sys,
            statusPatch(
              config,
              { type: 'advanceToNode', nodeId: effectSetup.node.id },
              record.sys.status,
              effectSetup.node.name,
              effectSetup.openToAll ? [] : effectSetup.assigneeIds,
            ),
          );
        } else {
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
              comment: reason,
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
              config,
              { type: 'terminate' },
              record.sys.status,
              null,
              null,
            ),
          );
        }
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

  transferTask(input) {
    return run('transferTask', () => {
      const state = getState();
      const context = loadTaskActionContext(
        state,
        input.taskId,
        input.terminal,
        '当前无权转办该记录',
      );
      const { user, task, instance, ledger, record, snapshot, config, node } =
        context;
      ensureNodeOperationOpen(node, instance, 'transfer');
      const targetUser = state.platform.users.find(
        (item) => item.id === input.targetUserId,
      );
      if (!targetUser?.enabled || targetUser.id === user.id) {
        throw new ServiceError('VALIDATION', TRANSFER_TARGET_INVALID, [
          workflowIssue(input.targetUserId, TRANSFER_TARGET_INVALID),
        ]);
      }
      const reason = requireReason(input.comment, node.id);
      const operation = effectiveOperations(
        node,
        instance.pendingOperation,
      ).find((item) => item.key === 'transfer');
      const effectAfterNodeId = operation?.effectAfterNodeId ?? null;
      let effectSetup: {
        node: ApprovalNode;
        assigneeIds: ID[];
        openToAll: boolean;
      } | null = null;
      if (effectAfterNodeId) {
        const targetNode = resolveEffectApprovalNode(
          config,
          effectAfterNodeId,
          record,
        );
        const resolved = resolveApprovalAssignees(
          state,
          targetNode,
          snapshot,
          record,
        );
        effectSetup = {
          node: targetNode,
          assigneeIds: resolved.assigneeIds,
          openToAll: resolved.openToAll,
        };
      }
      let nextAssigneeIds: ID[] = [];
      if (!effectSetup) {
        if (task.openToAll) {
          nextAssigneeIds = [targetUser.id];
        } else {
          const replaced = task.assigneeIds.map((userId) =>
            userId === user.id ? targetUser.id : userId,
          );
          nextAssigneeIds = [...new Set(replaced)];
          if (nextAssigneeIds.length === 0) {
            nextAssigneeIds = [targetUser.id];
          }
        }
      }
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
        if (effectSetup) {
          targetTask.status = 'completed';
          targetTask.completedAt = now;
          draft.workflowActions.push(
            makeAction(genId('wfa'), {
              instanceId: targetInstance.id,
              recordId: targetRecord.id,
              taskId: targetTask.id,
              nodeId: targetTask.nodeId,
              nodeName: targetTask.nodeName,
              action: 'request',
              requestedOperation: 'transfer',
              operatorId: user.id,
              comment: reason,
              attachments: [],
              targetNodeId: null,
              targetNodeName: null,
              ccUserIds: [],
              transferToId: targetUser.id,
              createdAt: now,
            }),
          );
          draft.workflowTasks.push({
            id: genId('wft'),
            instanceId: targetInstance.id,
            nodeId: effectSetup.node.id,
            nodeName: effectSetup.node.name,
            status: 'pending',
            assigneeIds: [...effectSetup.assigneeIds],
            openToAll: effectSetup.openToAll,
            mode: effectSetup.node.mode,
            ratio: effectSetup.node.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
          targetInstance.status = 'running';
          targetInstance.currentNodeId = effectSetup.node.id;
          targetInstance.endedAt = null;
          targetInstance.pendingOperation = {
            key: 'transfer',
            fromNodeId: targetTask.nodeId,
            requestedBy: user.id,
            requestedAt: now,
            comment: reason,
            targetUserId: targetUser.id,
            approvalNodeId: effectSetup.node.id,
          };
          Object.assign(
            targetRecord.sys,
            statusPatch(
              config,
              { type: 'advanceToNode', nodeId: effectSetup.node.id },
              record.sys.status,
              effectSetup.node.name,
              effectSetup.openToAll ? [] : effectSetup.assigneeIds,
            ),
          );
        } else {
          targetTask.assigneeIds = [...nextAssigneeIds];
          targetTask.openToAll = false;
          draft.workflowActions.push(
            makeAction(genId('wfa'), {
              instanceId: targetInstance.id,
              recordId: targetRecord.id,
              taskId: targetTask.id,
              nodeId: targetTask.nodeId,
              nodeName: targetTask.nodeName,
              action: 'transfer',
              operatorId: user.id,
              comment: reason,
              attachments: [],
              targetNodeId: null,
              targetNodeName: null,
              ccUserIds: [],
              transferToId: targetUser.id,
              createdAt: now,
            }),
          );
          targetRecord.sys.taskAssignee = [...nextAssigneeIds];
        }
        targetRecord.sys.workflowInstanceId = targetInstance.id;
        targetRecord.sys.updateBy = user.id;
        targetRecord.sys.updateTime = now;
        targetRecord.rev += 1;
        draft.sequences.generic = generic;
        saved = targetRecord;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '转办失败，请重试');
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
        throw new ServiceError(
          'FORBIDDEN',
          '当前无权执行此操作，请返回并刷新列表',
        );
      }
      const record = findLiveRecord(state, ledger.id, instance.recordId);
      if (!canSeeRecord(state, record)) {
        throw new ServiceError(
          'FORBIDDEN',
          '当前无权执行此操作，请返回并刷新列表',
        );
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

  listWorkflowDocs(query) {
    return run('listWorkflowDocs', () => {
      const state = getState();
      const user = currentUserOf(state);
      return listWorkflowDocsImpl(state, query, user);
    });
  },

  listWorkflowDocFilters(terminal, ledgerId) {
    return run('listWorkflowDocFilters', () => {
      const state = getState();
      const user = currentUserOf(state);
      return listWorkflowDocFiltersImpl(state, terminal, user, ledgerId);
    });
  },

  getWorkflowDetail(ledgerId, recordId, terminal) {
    return run('getWorkflowDetail', () => {
      const state = getState();
      const user = currentUserOf(state);
      const ledger = findLedger(state, ledgerId);
      const record = findLiveRecord(state, ledger.id, recordId);
      const forbiddenMessage = '当前无权查看该记录的审批记录';
      const participants = workflowParticipants(
        record.id,
        state.workflowInstances,
        state.workflowTasks,
        state.workflowActions,
      );
      const allowed =
        canSeeRecord(state, record) &&
        allowedOps(state, ledger, terminal).includes('approvalRecord');
      if (!allowed && !participants.has(user.id)) {
        throw new ServiceError('FORBIDDEN', forbiddenMessage);
      }
      return buildWorkflowDetail(state, ledger, record);
    });
  },

  listNodeCandidates(input) {
    return run('listNodeCandidates', () => {
      const state = getState();
      currentUserOf(state);
      return listNodeCandidatesImpl(state, input);
    });
  },

  listAddableWorkflowLedgers(terminal) {
    return run('listAddableWorkflowLedgers', () => {
      const state = getState();
      currentUserOf(state);
      return listAddableWorkflowLedgersImpl(state, terminal);
    });
  },

  getWorkflowRecordView(ledgerId, recordId, terminal) {
    return run('getWorkflowRecordView', () => {
      const state = getState();
      const user = currentUserOf(state);
      return getWorkflowRecordViewImpl(
        state,
        ledgerId,
        recordId,
        terminal,
        user,
      );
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
      const pendingOperation =
        instance.pendingOperation &&
        instance.pendingOperation.approvalNodeId === task.nodeId
          ? instance.pendingOperation
          : null;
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
        signers: signerCandidatesOf(state, snapshot, node, record, user),
        signatureMethod: state.platform.signatureMethod,
        operations: effectiveOperations(node, instance.pendingOperation),
        defaultBackTargetId: pendingOperation
          ? pendingOperation.fromNodeId
          : defaultBackTarget(instance, state.workflowActions, task.id),
        pendingOperation,
      };
    });
  },
};
