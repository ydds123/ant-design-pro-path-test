/**
 * 提交审批弹窗的纯函数：找出需要「发起人自选」的节点。
 */
import type { AssigneeRule, WorkflowConfig } from '../../engine/types';

export interface InitiatorSelectNode {
  nodeId: string;
  nodeName: string;
  /** 节点上存在允许多选的「发起人自选」规则时为 true */
  multiple: boolean;
}

function rulesOfNode(node: WorkflowConfig['nodes'][number]): AssigneeRule[] {
  if (node.kind === 'approval') {
    return node.assigneeRules;
  }
  if (node.kind === 'cc') {
    return node.recipients;
  }
  return [];
}

/** 按流程节点顺序返回含「发起人自选」办理人规则的节点。 */
export function initiatorSelectNodes(
  workflow: WorkflowConfig,
): InitiatorSelectNode[] {
  const result: InitiatorSelectNode[] = [];
  for (const node of workflow.nodes) {
    const selects = rulesOfNode(node).filter(
      (rule) => rule.kind === 'initiatorSelect',
    );
    if (selects.length === 0) {
      continue;
    }
    result.push({
      nodeId: node.id,
      nodeName: node.name,
      multiple: selects.some(
        (rule) => rule.kind === 'initiatorSelect' && rule.multiple,
      ),
    });
  }
  return result;
}
