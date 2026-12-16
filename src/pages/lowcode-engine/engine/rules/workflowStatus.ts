/**
 * 状态写值（契约 v2.0，Q-通用说明第 2 节）。
 * 记录的 sys.status 写状态字典的选项 id；配置为 null 时保持原值不变。
 * 纯函数，不依赖 React 与 store。
 */
import type { ID, WorkflowConfig } from '../types';

export type NextStatusEvent =
  | { type: 'notInvolved' }
  | { type: 'saveDraft' }
  | { type: 'advanceToNode'; nodeId: ID }
  | { type: 'advanceToEnd'; nodeId: ID }
  | { type: 'terminate' }
  | { type: 'backToStart' }
  | { type: 'backToNode'; nodeId: ID }
  | { type: 'withdraw' }
  | { type: 'unchanged' };

export type NextStatusResult =
  | { action: 'set'; statusOptionId: ID | null }
  | { action: 'keep' };

const KEEP: NextStatusResult = { action: 'keep' };

function setOption(optionId: ID | null | undefined): NextStatusResult {
  if (!optionId) {
    return KEEP;
  }
  return { action: 'set', statusOptionId: optionId };
}

/**
 * 返回要写入的选项 id（或「不变」）：
 * - notInvolved：不涉及审批的台账写 null；
 * - saveDraft：开始节点的状态；
 * - advanceToNode：到达的审批节点的状态；
 * - advanceToEnd：到达的结束节点的状态；
 * - terminate / backToStart / backToNode / withdraw：取 actionStatus 对应项；
 * - unchanged：比例未达成、转办等不变更状态。
 */
export function nextStatus(
  config: WorkflowConfig,
  event: NextStatusEvent,
): NextStatusResult {
  switch (event.type) {
    case 'notInvolved':
      return { action: 'set', statusOptionId: null };
    case 'saveDraft': {
      const start = config.nodes.find((node) => node.kind === 'start');
      return start ? setOption(start.statusOptionId) : KEEP;
    }
    case 'advanceToNode': {
      const node = config.nodes.find(
        (item) => item.id === event.nodeId && item.kind === 'approval',
      );
      return node && node.kind === 'approval'
        ? setOption(node.statusOptionId)
        : KEEP;
    }
    case 'advanceToEnd': {
      const node = config.nodes.find(
        (item) => item.id === event.nodeId && item.kind === 'end',
      );
      return node && node.kind === 'end'
        ? setOption(node.statusOptionId)
        : KEEP;
    }
    case 'terminate':
      return setOption(config.actionStatus.terminate);
    case 'backToStart':
    case 'backToNode':
      return setOption(config.actionStatus.back);
    case 'withdraw':
      return setOption(config.actionStatus.withdraw);
    case 'unchanged':
      return KEEP;
  }
}
