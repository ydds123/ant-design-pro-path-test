/**
 * 审批进度展示规则（纯函数）。
 * Q-通用说明第 5 节：办理中的行办理完成时间显示「-」；待办理的行抵达时间显示「-」。
 */
import { normalOutgoingEdges } from '../../engine/rules/workflowOperations';
import type {
  FlowRecordRow,
  ProgressNode,
  WorkflowDetail,
} from '../../engine/serviceContract';
import type {
  AttachmentValue,
  DateTimeStr,
  ID,
  WorkflowAction,
  WorkflowConfig,
  WorkflowNode,
} from '../../engine/types';
import { fmtDateTimeSec } from '../format';
import type { FlowNodeState } from './canvas/types';

const DASH_TEXT = '-';

/** 办理中是 active，待办理是 pending。 */
export function flowArrivedAtText(row: FlowRecordRow): string {
  if (row.state === 'pending') {
    return DASH_TEXT;
  }
  return row.arrivedAt ? fmtDateTimeSec(row.arrivedAt) : DASH_TEXT;
}

export function flowCompletedAtText(row: FlowRecordRow): string {
  if (row.state === 'active' || row.state === 'pending') {
    return DASH_TEXT;
  }
  return row.completedAt ? fmtDateTimeSec(row.completedAt) : DASH_TEXT;
}

export function flowDurationText(row: FlowRecordRow): string {
  if (row.state === 'active' || row.state === 'pending') {
    return row.durationText ?? DASH_TEXT;
  }
  return row.durationText ?? DASH_TEXT;
}

export function flowCommentText(row: FlowRecordRow): string {
  return row.comment && row.comment.length > 0 ? row.comment : DASH_TEXT;
}

export function hasFlowAttachments(row: FlowRecordRow): boolean {
  return row.attachments.length > 0 || row.signatures.length > 0;
}

/**
 * 从当前节点出发、还可能走到的后续节点（不含当前节点自身）：
 * 沿正常流转出线遍历，跳过配置为「审批后生效」的旁路目标。
 */
export function reachableFrom(
  definition: WorkflowConfig,
  currentNodeId: ID | null,
): Set<ID> {
  const result = new Set<ID>();
  if (!currentNodeId) {
    return result;
  }
  const nodeIds = new Set(definition.nodes.map((node) => node.id));
  if (!nodeIds.has(currentNodeId)) {
    return result;
  }
  const queue = normalOutgoingEdges(definition, currentNodeId)
    .map((edge) => edge.targetId)
    .filter((id) => id !== currentNodeId && nodeIds.has(id));
  for (let index = 0; index < queue.length; index += 1) {
    const nodeId = queue[index];
    if (result.has(nodeId)) {
      continue;
    }
    result.add(nodeId);
    for (const edge of normalOutgoingEdges(definition, nodeId)) {
      if (
        edge.targetId !== currentNodeId &&
        !result.has(edge.targetId) &&
        nodeIds.has(edge.targetId)
      ) {
        queue.push(edge.targetId);
      }
    }
  }
  return result;
}

export interface ProgressViewMarks {
  nodeStates: Record<ID, FlowNodeState>;
  traversedEdgeIds: ID[];
  dimmedNodeIds: Set<ID>;
  dimmedEdgeIds: Set<ID>;
  currentNodeId: ID | null;
  reachableNodeIds: Set<ID>;
}

/** 审批进度只读流程图的着色 / 淡化计算（Web 与 APP 共用）。 */
export function progressViewMarks(detail: WorkflowDetail): ProgressViewMarks {
  const nodeStates: Record<ID, FlowNodeState> = {};
  for (const item of detail.nodes) {
    nodeStates[item.node.id] = item.state;
  }
  const traversedEdgeIds = detail.edges
    .filter((edge) => edge.traversed)
    .map((edge) => edge.id);
  const activeNodeId =
    detail.nodes.find((item) => item.state === 'active')?.node.id ?? null;
  const runningNodeId =
    detail.instance?.status === 'running'
      ? detail.instance.currentNodeId
      : null;
  const currentNodeId = activeNodeId ?? runningNodeId;
  const reachableNodeIds = reachableFrom(detail.definition, currentNodeId);
  const dimmedNodeIds = new Set<ID>();
  for (const item of detail.nodes) {
    if (
      (item.state === 'pending' || item.state === 'skipped') &&
      !reachableNodeIds.has(item.node.id)
    ) {
      dimmedNodeIds.add(item.node.id);
    }
  }
  const dimmedEdgeIds = new Set(
    detail.edges.filter((edge) => !edge.traversed).map((edge) => edge.id),
  );
  return {
    nodeStates,
    traversedEdgeIds,
    dimmedNodeIds,
    dimmedEdgeIds,
    currentNodeId,
    reachableNodeIds,
  };
}

export type AppProgressStepState = 'done' | 'active' | 'ended';

/** APP 审批进度竖向步骤条的一步（对应一次实际走过的节点访问）。 */
export interface AppProgressStep {
  key: string;
  nodeId: ID | null;
  nodeName: string;
  nodeKind: WorkflowNode['kind'] | null;
  state: AppProgressStepState;
  handlerNames: string[];
  actionLabels: string[];
  comments: string[];
  arrivedAt: DateTimeStr | null;
  completedAt: DateTimeStr | null;
  durationText: string | null;
  attachments: AttachmentValue[];
  signatures: WorkflowAction['signatures'];
  candidateCount: number | null;
  openToAll: boolean;
  modeLabel: string | null;
  resultText: string | null;
}

function addUnique<T>(list: T[], value: T): void {
  if (!list.includes(value)) {
    list.push(value);
  }
}

function pushUniqueAttachment(
  list: AttachmentValue[],
  attachment: AttachmentValue,
): void {
  if (!list.some((item) => item.id === attachment.id)) {
    list.push({ ...attachment });
  }
}

function pushUniqueSignature(
  list: Array<{ userId: ID; image: string }>,
  signature: { userId: ID; image: string },
): void {
  if (
    !list.some(
      (item) =>
        item.userId === signature.userId && item.image === signature.image,
    )
  ) {
    list.push({ ...signature });
  }
}

function definitionNodeByName(
  definition: WorkflowConfig,
  name: string,
): WorkflowNode | null {
  return (
    definition.nodes.find(
      (node) => node.name === name && node.kind !== 'end',
    ) ??
    definition.nodes.find((node) => node.name === name) ??
    null
  );
}

function progressNodeForStep(
  nodes: ProgressNode[],
  nodeName: string,
  state: AppProgressStepState,
): ProgressNode | undefined {
  const wanted = state === 'active' ? 'active' : 'done';
  return (
    nodes.find(
      (item) => item.node.name === nodeName && item.state === wanted,
    ) ?? nodes.find((item) => item.node.name === nodeName)
  );
}

/**
 * APP 审批进度步骤条（只列实际走过的节点 + 当前节点）：
 * - 按到达时间顺序取流转记录，忽略「待办理」的未来节点；
 * - 同一节点连续办理合并为一步；被退回后重走会在时间线上再次出现；
 * - 流程结束后追加结束节点步骤，显示名称与结果。
 */
export function appProgressSteps(detail: WorkflowDetail): AppProgressStep[] {
  const steps: AppProgressStep[] = [];
  const records = detail.records.filter((row) => row.state !== 'pending');
  for (const row of records) {
    const last = steps[steps.length - 1];
    if (last && last.nodeName === row.nodeName && last.state !== 'ended') {
      if (
        row.handlerName &&
        row.handlerName !== '-' &&
        row.handlerName !== DASH_TEXT
      ) {
        addUnique(last.handlerNames, row.handlerName);
      }
      if (row.actionLabel) {
        addUnique(last.actionLabels, row.actionLabel);
      }
      if (row.comment && row.comment.length > 0) {
        addUnique(last.comments, row.comment);
      }
      if (
        row.arrivedAt &&
        (!last.arrivedAt || row.arrivedAt < last.arrivedAt)
      ) {
        last.arrivedAt = row.arrivedAt;
      }
      if (row.completedAt) {
        last.completedAt = row.completedAt;
      }
      if (row.durationText) {
        last.durationText = row.durationText;
      }
      for (const attachment of row.attachments) {
        pushUniqueAttachment(last.attachments, attachment);
      }
      for (const signature of row.signatures) {
        pushUniqueSignature(last.signatures, signature);
      }
      if (row.state === 'active') {
        last.state = 'active';
        last.completedAt = null;
      }
      continue;
    }
    const state: AppProgressStepState =
      row.state === 'active' ? 'active' : 'done';
    const progress = progressNodeForStep(detail.nodes, row.nodeName, state);
    const node =
      progress?.node ?? definitionNodeByName(detail.definition, row.nodeName);
    const handlerNames: string[] = [];
    if (
      row.handlerName &&
      row.handlerName !== '-' &&
      row.handlerName !== DASH_TEXT
    ) {
      handlerNames.push(row.handlerName);
    }
    steps.push({
      key: `${row.seq}-${row.nodeName}`,
      nodeId: node?.id ?? null,
      nodeName: row.nodeName,
      nodeKind: node?.kind ?? null,
      state,
      handlerNames,
      actionLabels: row.actionLabel ? [row.actionLabel] : [],
      comments: row.comment ? [row.comment] : [],
      arrivedAt: progress?.arrivedAt ?? row.arrivedAt,
      completedAt: row.state === 'active' ? null : row.completedAt,
      durationText: progress?.durationText ?? row.durationText,
      attachments: row.attachments.map((item) => ({ ...item })),
      signatures: row.signatures.map((item) => ({ ...item })),
      candidateCount:
        node?.kind === 'approval' ? (progress?.candidateCount ?? null) : null,
      openToAll: progress?.openToAll ?? false,
      modeLabel: progress?.modeLabel ?? null,
      resultText: null,
    });
  }

  const instance = detail.instance;
  if (
    instance &&
    (instance.status === 'approved' || instance.status === 'terminated')
  ) {
    const expected =
      instance.status === 'terminated' ? 'terminated' : 'approved';
    const endNodes = detail.nodes.filter((item) => item.node.kind === 'end');
    const walked =
      endNodes.find(
        (item) =>
          item.state === 'done' &&
          item.node.kind === 'end' &&
          item.node.result === expected,
      ) ??
      endNodes.find((item) => item.state === 'done') ??
      endNodes.find(
        (item) => item.node.kind === 'end' && item.node.result === expected,
      );
    if (walked && walked.node.kind === 'end') {
      const endNode = walked.node;
      steps.push({
        key: `end-${endNode.id}`,
        nodeId: endNode.id,
        nodeName: endNode.name || (expected === 'terminated' ? '终止' : '结束'),
        nodeKind: 'end',
        state: 'ended',
        handlerNames: [],
        actionLabels: [],
        comments: [],
        arrivedAt: walked.arrivedAt ?? instance.endedAt,
        completedAt: walked.completedAt ?? instance.endedAt,
        durationText: walked.durationText ?? null,
        attachments: [],
        signatures: [],
        candidateCount: null,
        openToAll: false,
        modeLabel: null,
        resultText: instance.status === 'terminated' ? '流程终止' : '流程通过',
      });
    }
  }
  return steps;
}
