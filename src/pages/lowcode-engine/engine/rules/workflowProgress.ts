/**
 * 审批进度 · 流程节点状态（契约 v2.0）：
 * 按实例启动版本的流程图计算每个节点的 done / active / pending / skipped
 * 以及每条连线是否走过。纯函数，不依赖 React 与 store。
 */
import type {
  DateTimeStr,
  FieldValue,
  ID,
  LedgerRecord,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowNode,
  WorkflowTask,
} from '../types';
import { evalCondition } from './workflow';
import { effectTargets } from './workflowOperations';

export type ProgressNodeKey = 'done' | 'active' | 'pending' | 'skipped';

export interface NodeProgressStateInfo {
  nodeId: ID;
  state: ProgressNodeKey;
  arrivedAt: DateTimeStr | null;
  completedAt: DateTimeStr | null;
  latestAction: WorkflowAction | null;
  latestTask: WorkflowTask | null;
}

export interface ProgressStatesResult {
  nodes: Record<ID, NodeProgressStateInfo>;
  edges: Record<ID, boolean>;
}

function latestActionOf(actions: WorkflowAction[]): WorkflowAction | null {
  let latest: WorkflowAction | null = null;
  for (const action of actions) {
    if (
      latest === null ||
      action.createdAt > latest.createdAt ||
      (action.createdAt === latest.createdAt && action.id >= latest.id)
    ) {
      latest = action;
    }
  }
  return latest;
}

function latestTaskOf(tasks: WorkflowTask[]): WorkflowTask | null {
  let latest: WorkflowTask | null = null;
  for (const task of tasks) {
    if (
      latest === null ||
      task.createdAt > latest.createdAt ||
      (task.createdAt === latest.createdAt && task.id >= latest.id)
    ) {
      latest = task;
    }
  }
  return latest;
}

function outgoingOf(config: WorkflowConfig, nodeId: ID) {
  return config.edges.filter((edge) => edge.sourceId === nodeId);
}

function isEmptyResult(config: WorkflowConfig): ProgressStatesResult {
  const nodes: Record<ID, NodeProgressStateInfo> = {};
  for (const node of config.nodes) {
    nodes[node.id] = {
      nodeId: node.id,
      state: 'pending',
      arrivedAt: null,
      completedAt: null,
      latestAction: null,
      latestTask: null,
    };
  }
  const edges: Record<ID, boolean> = {};
  for (const edge of config.edges) {
    edges[edge.id] = false;
  }
  return { nodes, edges };
}

/**
 * 计算进度状态。
 * - 从未提交（instance 为 null）：全部节点 pending、全部连线未走过；
 * - 条件分支没走到的节点为 skipped；
 * - 被退回后重走的节点取最近一次的结果（最新任务或动作）；
 * - 进行中的节点（存在 pending 任务）为 active。
 */
export function progressStates(
  definition: WorkflowConfig,
  instance: WorkflowInstance | null,
  actions: WorkflowAction[],
  tasks: WorkflowTask[],
  /** 当前记录的表单值：条件分支有多个结束节点时按实际值确定走过的分支 */
  values?: Record<ID, FieldValue>,
  record: LedgerRecord | null = null,
): ProgressStatesResult {
  if (!instance) {
    return isEmptyResult(definition);
  }
  const nodeById = new Map<ID, WorkflowNode>(
    definition.nodes.map((node) => [node.id, node]),
  );
  const start = definition.nodes.find((node) => node.kind === 'start');
  if (!start) {
    return isEmptyResult(definition);
  }
  const instanceActions = actions.filter(
    (action) => action.instanceId === instance.id,
  );
  const instanceTasks = tasks.filter((task) => task.instanceId === instance.id);

  const activityNodes = new Set<ID>();
  for (const action of instanceActions) {
    activityNodes.add(action.nodeId);
  }
  for (const task of instanceTasks) {
    activityNodes.add(task.nodeId);
  }
  const submitted = instanceActions.some(
    (action) => action.action === 'submit',
  );
  if (!submitted) {
    return isEmptyResult(definition);
  }
  activityNodes.add(start.id);

  const terminateAction = latestActionOf(
    instanceActions.filter((action) => action.action === 'terminate'),
  );
  const backAction = latestActionOf(
    instanceActions.filter((action) => action.action === 'back'),
  );

  // 审批节点的「审批后生效」目标：只在实际发起申请时进入，正常审批跳过。
  const effectTargetsByNode = new Map<ID, Set<ID>>();
  for (const node of definition.nodes) {
    if (node.kind === 'approval') {
      const targets = effectTargets(node);
      if (targets.size > 0) {
        effectTargetsByNode.set(node.id, targets);
      }
    }
  }
  const leadsToActivity = (startId: ID, visited = new Set<ID>()): boolean => {
    if (visited.has(startId)) {
      return false;
    }
    visited.add(startId);
    if (activityNodes.has(startId)) {
      return true;
    }
    const node = nodeById.get(startId);
    if (!node || node.kind !== 'condition') {
      return false;
    }
    return outgoingOf(definition, startId).some((edge) =>
      leadsToActivity(edge.targetId, visited),
    );
  };

  // 路径在这些节点停住，不再沿出线继续走。
  let stopNodeId: ID | null = null;
  if (instance.status === 'running') {
    stopNodeId = instance.currentNodeId;
  } else if (instance.status === 'terminated') {
    if (terminateAction) {
      stopNodeId = terminateAction.nodeId;
    }
  } else if (instance.status === 'back') {
    stopNodeId = backAction?.nodeId ?? null;
  } else if (instance.status === 'withdrawn') {
    const latestTaskNode = latestTaskOf(instanceTasks)?.nodeId ?? null;
    stopNodeId =
      latestTaskNode ?? latestActionOf(instanceActions)?.nodeId ?? null;
  }

  const walkedEdges = new Set<ID>();
  const pathNodes = new Set<ID>([start.id]);
  const untraversedConditionEdges: Array<{ edgeId: ID; targetId: ID }> = [];
  let currentId: ID | null = start.id;
  let guard = 0;
  while (
    currentId &&
    guard < definition.nodes.length + definition.edges.length + 10
  ) {
    guard += 1;
    const current = nodeById.get(currentId);
    if (!current || current.kind === 'end') {
      break;
    }
    if (stopNodeId !== null && currentId === stopNodeId) {
      break;
    }
    const outgoing = outgoingOf(definition, currentId);
    if (outgoing.length === 0) {
      break;
    }
    const canReachEnd =
      instance.status === 'approved' || instance.status === 'terminated';

    const chooseEdge = () => {
      if (current.kind === 'condition') {
        const nonDefault = outgoing.filter((edge) => !edge.isDefault);
        if (values) {
          for (const edge of nonDefault) {
            if (
              edge.condition &&
              evalCondition(edge.condition, values, record)
            ) {
              return edge;
            }
          }
          return outgoing.find((edge) => edge.isDefault) ?? null;
        }
        for (const edge of nonDefault) {
          const target = nodeById.get(edge.targetId);
          if (!target) {
            continue;
          }
          if (activityNodes.has(edge.targetId)) {
            return edge;
          }
          if (target.kind === 'end' && canReachEnd && !terminateAction) {
            // 分支直接到结束节点，由结束节点结果决定是否走过。
            if (
              instance.status === 'approved' &&
              target.result === 'approved'
            ) {
              return edge;
            }
            if (
              instance.status === 'terminated' &&
              target.result === 'terminated'
            ) {
              return edge;
            }
          }
        }
        for (const edge of outgoing) {
          if (edge.isDefault) {
            return edge;
          }
        }
        return null;
      }
      const effectTargetsOfCurrent = effectTargetsByNode.get(current.id);
      const skippedEffectEdge = (targetId: ID) =>
        effectTargetsOfCurrent?.has(targetId) === true &&
        !leadsToActivity(targetId);
      if (outgoing.length === 1) {
        const edge = outgoing[0];
        const target = nodeById.get(edge.targetId);
        if (!target) {
          return null;
        }
        if (skippedEffectEdge(target.id)) {
          return null;
        }
        if (target.kind === 'end') {
          if (canReachEnd && !terminateAction) {
            return edge;
          }
          return null;
        }
        if (target.kind === 'condition' || activityNodes.has(target.id)) {
          return edge;
        }
        return null;
      }
      for (const edge of outgoing) {
        const target = nodeById.get(edge.targetId);
        if (!target) {
          continue;
        }
        if (skippedEffectEdge(target.id)) {
          continue;
        }
        if (target.kind === 'end') {
          if (canReachEnd && !terminateAction) {
            return edge;
          }
          continue;
        }
        if (target.kind === 'condition' || activityNodes.has(target.id)) {
          return edge;
        }
      }
      return null;
    };

    const edge = chooseEdge();
    for (const item of outgoing) {
      if (item.id !== edge?.id && current.kind === 'condition') {
        untraversedConditionEdges.push({
          edgeId: item.id,
          targetId: item.targetId,
        });
      }
    }
    if (!edge) {
      break;
    }
    walkedEdges.add(edge.id);
    const next = nodeById.get(edge.targetId);
    if (!next) {
      break;
    }
    pathNodes.add(next.id);
    currentId = next.id;
  }

  // 条件分支没走到的下游节点为 skipped（遇到已走过的节点即止）。
  const skipped = new Set<ID>();
  const markSkipped = (nodeId: ID) => {
    const stack = [nodeId];
    while (stack.length > 0) {
      const id = stack.pop();
      if (!id || pathNodes.has(id) || skipped.has(id)) {
        continue;
      }
      if (!nodeById.has(id)) {
        continue;
      }
      skipped.add(id);
      for (const edge of outgoingOf(definition, id)) {
        stack.push(edge.targetId);
      }
    }
  };
  for (const item of untraversedConditionEdges) {
    markSkipped(item.targetId);
  }
  // 生效目标节点没走到时算 skipped。
  for (const targets of effectTargetsByNode.values()) {
    for (const targetId of targets) {
      if (!pathNodes.has(targetId) && !activityNodes.has(targetId)) {
        markSkipped(targetId);
      }
    }
  }

  const nodes: Record<ID, NodeProgressStateInfo> = {};
  for (const node of definition.nodes) {
    const nodeActions = instanceActions.filter(
      (action) => action.nodeId === node.id,
    );
    const nodeTasks = instanceTasks.filter((task) => task.nodeId === node.id);
    const latestAction = latestActionOf(nodeActions);
    const latestTask = latestTaskOf(nodeTasks);
    const pendingTask = nodeTasks.find((task) => task.status === 'pending');
    const completedTask = latestTaskOf(
      nodeTasks.filter((task) => task.status === 'completed'),
    );
    const arrivedAt =
      pendingTask?.createdAt ??
      latestTask?.createdAt ??
      latestAction?.createdAt ??
      null;
    const completedAt = pendingTask
      ? null
      : (completedTask?.completedAt ??
        (latestAction &&
        latestAction.action !== 'submit' &&
        latestAction.action !== 'withdraw'
          ? latestAction.createdAt
          : node.kind === 'end' && pathNodes.has(node.id)
            ? instance.endedAt
            : null));

    let state: ProgressNodeKey;
    if (pendingTask) {
      state = 'active';
    } else if (completedTask) {
      state = 'done';
    } else if (
      latestAction &&
      (latestAction.action === 'approve' ||
        latestAction.action === 'back' ||
        latestAction.action === 'terminate' ||
        latestAction.action === 'cc')
    ) {
      state = 'done';
    } else if (node.kind === 'end' && pathNodes.has(node.id)) {
      state = 'done';
    } else if (node.kind === 'start' && pathNodes.has(node.id)) {
      state = 'done';
    } else if (node.kind === 'condition' && pathNodes.has(node.id)) {
      state = 'done';
    } else if (latestAction?.action === 'submit' && node.kind === 'start') {
      state = 'done';
    } else if (skipped.has(node.id)) {
      state = 'skipped';
    } else {
      state = 'pending';
    }

    nodes[node.id] = {
      nodeId: node.id,
      state,
      arrivedAt,
      completedAt,
      latestAction,
      latestTask,
    };
  }

  const edges: Record<ID, boolean> = {};
  for (const edge of definition.edges) {
    edges[edge.id] = walkedEdges.has(edge.id);
  }
  return { nodes, edges };
}
