import { DASH } from '../../shared/format';
import { deepClone } from '../clone';
import { appCardColumns } from '../rules/appCard';
import {
  allowedOps,
  canEnterLedger,
  canSeeRecord,
  isPendingTaskForUser,
} from '../rules/dataScope';
import { formatFieldValue, formatSystemValue } from '../rules/fieldDisplay';
import { normalizeFormValues, validateFormValues } from '../rules/formValues';
import { currentSnapshotOf } from '../rules/publishPreview';
import {
  advance,
  applyFieldPermissions,
  isApprovalInvolved,
  resolveAssignees,
  taskPassed,
  writeback,
} from '../rules/workflow';
import {
  type LedgerService,
  ServiceError,
  type TodoItem,
  type ValidationIssue,
} from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type {
  AttachmentValue,
  ConfigSnapshot,
  DemoState,
  FieldValue,
  ID,
  LedgerFunction,
  LedgerRecord,
  User,
  WorkflowAction,
  WorkflowConfig,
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

/** 只保留流程里存在的节点的自选办理人。 */
function selectedAssigneesCopy(
  config: WorkflowConfig,
  selectedAssignees: Record<ID, ID[]>,
): Record<ID, ID[]> {
  const known = new Set(config.nodes.map((node) => node.id));
  const copy: Record<ID, ID[]> = {};
  for (const [nodeId, userIds] of Object.entries(selectedAssignees)) {
    if (known.has(nodeId)) {
      copy[nodeId] = [...userIds];
    }
  }
  return copy;
}

/**
 * 解析审批节点办理人：含「发起人自选」规则时必须有自选人员；
 * 并集为空报 VALIDATION 并定位到节点。
 */
function resolveApprovalAssignees(
  state: DemoState,
  node: ApprovalNode,
  initiatorId: ID,
  values: Record<ID, FieldValue>,
  selectedAssignees: Record<ID, ID[]>,
): ID[] {
  const selected = selectedAssignees[node.id];
  if (
    node.assigneeRules.some((rule) => rule.kind === 'initiatorSelect') &&
    (!selected || selected.length === 0)
  ) {
    const message = `请选择${node.name}的办理人`;
    throw new ServiceError('VALIDATION', message, [
      workflowIssue(node.id, message),
    ]);
  }
  const assignees = resolveAssignees(node.assigneeRules, {
    users: state.platform.users,
    roles: state.platform.roles,
    depts: state.platform.depts,
    initiatorId,
    values,
    selected,
  });
  if (assignees.length === 0) {
    const message = `${node.name}没有可用的办理人，请检查流程配置或所选人员`;
    throw new ServiceError('VALIDATION', message, [
      workflowIssue(node.id, message),
    ]);
  }
  return assignees;
}

function resolveCcRecipients(
  state: DemoState,
  node: CcNode,
  initiatorId: ID,
  values: Record<ID, FieldValue>,
  selectedAssignees: Record<ID, ID[]>,
): ID[] {
  return resolveAssignees(node.recipients, {
    users: state.platform.users,
    roles: state.platform.roles,
    depts: state.platform.depts,
    initiatorId,
    values,
    selected: selectedAssignees[node.id],
  });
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

/** APP 列表主标题字段的显示值；没有主标题或为空时回退为记录 ID。 */
function appRecordLabel(
  state: DemoState,
  record: LedgerRecord,
  snapshot: ConfigSnapshot,
  currentVersion: number,
): string {
  const ctx = {
    users: state.platform.users,
    depts: state.platform.depts,
    currentVersion,
  };
  const { title } = appCardColumns(snapshot.list, snapshot.form);
  if (title) {
    let text = '';
    if (title.ref.kind === 'system') {
      text = formatSystemValue(title.ref.key, record, ctx);
    } else {
      const field = snapshot.form.fields[title.ref.fieldId];
      if (field) {
        text = formatFieldValue(field, record.values[title.ref.fieldId], ctx);
      }
    }
    if (text.length > 0 && text !== DASH) {
      return text;
    }
  }
  return record.id;
}

function actionBase(
  comment: string,
  attachments: AttachmentValue[],
): Pick<
  WorkflowAction,
  'comment' | 'attachments' | 'targetNodeId' | 'targetNodeName' | 'ccUserIds'
> {
  return {
    comment,
    attachments: deepClone(attachments),
    targetNodeId: null,
    targetNodeName: null,
    ccUserIds: [],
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
    ccUserIds: ID[];
    createdAt: string;
  },
): WorkflowAction {
  return { ...base, id, attachments: deepClone(base.attachments) };
}

/** 流程与审批（契约 v1.3）由 P04 实现。 */
export const workflowService: Pick<
  LedgerService,
  | 'submitRecord'
  | 'approveTask'
  | 'backTask'
  | 'withdrawInstance'
  | 'terminateTask'
  | 'listTodo'
  | 'getWorkflowDetail'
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
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_ACCESS);
      }
      if (record.sys.createBy !== user.id) {
        throw new ServiceError('FORBIDDEN', '只有创建人可以提交该记录');
      }
      const status = record.sys.status;
      if (
        status !== null &&
        status !== 'draft' &&
        status !== 'back' &&
        status !== 'cancel'
      ) {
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

      const start = startNodeOf(config);
      const advanced = advance(config, start.id, record.values, record);
      if (!advanced.ok) {
        throw new ServiceError('VALIDATION', advanced.message, [
          workflowIssue(start.id, advanced.message),
        ]);
      }
      const selectedAssignees = selectedAssigneesCopy(
        config,
        input.selectedAssignees,
      );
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
        ccUserIds: resolveCcRecipients(
          state,
          node,
          user.id,
          record.values,
          selectedAssignees,
        ),
      }));

      let firstApproval: {
        node: ApprovalNode;
        assigneeIds: ID[];
      } | null = null;
      let endNode: EndNode | null = null;
      if (advanced.target.kind === 'approval') {
        firstApproval = {
          node: advanced.target,
          assigneeIds: resolveApprovalAssignees(
            state,
            advanced.target,
            user.id,
            record.values,
            selectedAssignees,
          ),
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
          selectedAssignees,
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
            mode: firstApproval.node.mode,
            ratio: firstApproval.node.ratio,
            approvedByIds: [],
            createdAt: now,
            completedAt: null,
          });
          Object.assign(
            target.sys,
            writeback('waiting', {
              name: firstApproval.node.name,
              assigneeIds: firstApproval.assigneeIds,
            }),
          );
        } else if (endNode) {
          Object.assign(
            target.sys,
            writeback(endNode.result === 'approved' ? 'finish' : 'termination'),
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
      if (!task.assigneeIds.includes(user.id)) {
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

      let nextTask: {
        nodeId: ID;
        nodeName: string;
        assigneeIds: ID[];
        mode: ApprovalNode['mode'];
        ratio: number | null;
      } | null = null;
      let ccData: Array<{
        nodeId: ID;
        nodeName: string;
        ccUserIds: ID[];
      }> = [];
      let endResult: EndNode['result'] | null = null;
      if (passed) {
        const evalRecord: LedgerRecord = { ...record, values: nextValues };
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
          ccUserIds: resolveCcRecipients(
            state,
            ccNode,
            instance.startedBy,
            nextValues,
            instance.selectedAssignees,
          ),
        }));
        if (advanced.target.kind === 'approval') {
          nextTask = {
            nodeId: advanced.target.id,
            nodeName: advanced.target.name,
            assigneeIds: resolveApprovalAssignees(
              state,
              advanced.target,
              instance.startedBy,
              nextValues,
              instance.selectedAssignees,
            ),
            mode: advanced.target.mode,
            ratio: advanced.target.ratio,
          };
        } else if (advanced.target.kind === 'end') {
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
            ccUserIds: [],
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
            writeback('waiting', {
              name: nextTask.nodeName,
              assigneeIds: nextTask.assigneeIds,
            }),
          );
        } else if (passed && endResult) {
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
            writeback(endResult === 'approved' ? 'finish' : 'termination'),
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
      if (!task.assigneeIds.includes(user.id)) {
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
      if (!node.allowBack) {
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
        mode: ApprovalNode['mode'];
        ratio: number | null;
      } | null = null;
      let sysPatch: Pick<
        LedgerRecord['sys'],
        'status' | 'taskNodeName' | 'taskAssignee'
      >;
      if (isStartTarget) {
        sysPatch = {
          ...writeback('back'),
          taskAssignee: [instance.startedBy],
        };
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
        const assigneeIds = resolveApprovalAssignees(
          state,
          targetNode,
          instance.startedBy,
          record.values,
          instance.selectedAssignees,
        );
        newTask = {
          nodeId: targetNode.id,
          nodeName: targetNode.name,
          assigneeIds,
          mode: targetNode.mode,
          ratio: targetNode.ratio,
        };
        sysPatch = writeback('back', {
          name: targetNode.name,
          assigneeIds,
        });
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
        Object.assign(targetRecord.sys, writeback('cancel'));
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
      if (!task.assigneeIds.includes(user.id)) {
        throw new ServiceError('FORBIDDEN', NOT_ASSIGNEE);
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
        Object.assign(targetRecord.sys, writeback('termination'));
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

  listTodo(input) {
    return run('listTodo', () => {
      const state = getState();
      const user = currentUserOf(state);
      const items: TodoItem[] = [];
      for (const ledger of state.ledgers) {
        if (input.ledgerId !== null && ledger.id !== input.ledgerId) {
          continue;
        }
        if (!canEnterLedger(state, ledger, input.terminal)) {
          continue;
        }
        const snapshot = currentSnapshotOf(ledger);
        if (!snapshot) {
          continue;
        }
        const runningById = new Map(
          state.workflowInstances
            .filter(
              (instance) =>
                instance.ledgerId === ledger.id &&
                instance.status === 'running',
            )
            .map((instance) => [instance.id, instance]),
        );
        for (const task of state.workflowTasks) {
          if (!isPendingTaskForUser(task, user.id)) {
            continue;
          }
          const instance = runningById.get(task.instanceId);
          if (!instance) {
            continue;
          }
          const record = state.records.find(
            (item) =>
              item.id === instance.recordId &&
              item.ledgerId === ledger.id &&
              !item.deleted,
          );
          if (!record) {
            continue;
          }
          items.push({
            task,
            instance,
            ledgerId: ledger.id,
            ledgerName: snapshot.menu.name,
            ledgerCode: ledger.code,
            recordId: record.id,
            recordLabel: appRecordLabel(
              state,
              record,
              snapshot,
              ledger.currentVersion,
            ),
          });
        }
      }
      items.sort((left, right) => {
        if (left.task.createdAt === right.task.createdAt) {
          return 0;
        }
        return left.task.createdAt < right.task.createdAt ? 1 : -1;
      });
      return items;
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
      const hasApprovalRecordPerm = allowedOps(
        state,
        ledger,
        terminal,
      ).includes('approvalRecord');
      if (!hasApprovalRecordPerm) {
        throw new ServiceError('FORBIDDEN', forbiddenMessage);
      }
      const instances = state.workflowInstances
        .filter(
          (instance) =>
            instance.ledgerId === ledger.id && instance.recordId === record.id,
        )
        .slice()
        .sort((left, right) =>
          left.startedAt === right.startedAt
            ? left.id < right.id
              ? -1
              : left.id > right.id
                ? 1
                : 0
            : left.startedAt < right.startedAt
              ? -1
              : 1,
        );
      const instanceIds = new Set(instances.map((instance) => instance.id));
      const tasks = state.workflowTasks
        .filter((task) => instanceIds.has(task.instanceId))
        .slice()
        .sort((left, right) =>
          left.createdAt === right.createdAt
            ? 0
            : left.createdAt < right.createdAt
              ? -1
              : 1,
        );
      const actions = state.workflowActions
        .filter((action) => instanceIds.has(action.instanceId))
        .slice()
        .sort((left, right) =>
          left.createdAt === right.createdAt
            ? 0
            : left.createdAt < right.createdAt
              ? -1
              : 1,
        );
      const definitions: Record<ID, WorkflowConfig> = {};
      for (const instance of instances) {
        const published = ledger.versions.find(
          (item) => item.version === instance.definitionVersion,
        );
        definitions[instance.id] = published
          ? deepClone(published.snapshot.workflow)
          : { nodes: [], edges: [] };
      }
      return { instances, tasks, actions, definitions };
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
      if (!task.assigneeIds.includes(user.id)) {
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
      };
    });
  },
};
