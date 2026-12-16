/**
 * 提交审批弹窗的纯函数。
 * v2.0 取消「发起人自选」，提交时不再需要选择办理人；保留函数返回空数组，
 * 供尚未改造的 SubmitDialog 继续工作。
 */
import type { WorkflowConfig } from '../../engine/types';

export interface InitiatorSelectNode {
  nodeId: string;
  nodeName: string;
  multiple: boolean;
}

/** v2.0 起不存在发起人自选节点，恒返回空数组。 */
export function initiatorSelectNodes(
  workflow: WorkflowConfig,
): InitiatorSelectNode[] {
  void workflow;
  return [];
}
