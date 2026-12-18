import { supportsNodeValueDefault } from '../../../engine/rules/nodeValueDefault';
import { isApprovalInvolved } from '../../../engine/rules/workflow';
import type {
  ConfigSnapshot,
  DateTimeField,
  FieldConfig,
  ID,
  SelectField,
} from '../../../engine/types';

const NODE_KIND_LABELS = {
  start: '开始节点',
  approval: '审批节点',
} as const;

export interface NodeValueOption {
  value: ID;
  label: string;
}

/** 可作为「节点取值」来源的节点：开始节点与审批节点，标签为「节点名称-节点类型」。 */
export function nodeValueOptions(snapshot: ConfigSnapshot): NodeValueOption[] {
  const options: NodeValueOption[] = [];
  for (const node of snapshot.workflow.nodes) {
    if (node.kind !== 'start' && node.kind !== 'approval') {
      continue;
    }
    options.push({
      value: node.id,
      label: `${node.name}-${NODE_KIND_LABELS[node.kind]}`,
    });
  }
  return options;
}

/**
 * 是否显示「取值方式」：仅人员类选择器（员工、承包商人员、混合人员）与日期字段，
 * 且台账涉及审批时才出现。
 */
export function canShowNodeValueDefault(
  snapshot: ConfigSnapshot,
  field: FieldConfig,
): boolean {
  return isApprovalInvolved(snapshot) && supportsNodeValueDefault(field);
}

type NodeValueField = DateTimeField | SelectField;

function isNodeValueField(field: FieldConfig): field is NodeValueField {
  return field.type === 'datetime' || field.type === 'select';
}

/** 发布前提醒：节点取值绑定的节点已不存在。 */
export function nodeValueWarning(
  snapshot: ConfigSnapshot,
  field: FieldConfig,
): string | undefined {
  if (!isNodeValueField(field) || !supportsNodeValueDefault(field)) {
    return undefined;
  }
  if (field.valueDefault.mode !== 'node' || !field.valueDefault.nodeId) {
    return undefined;
  }
  const exists = nodeValueOptions(snapshot).some(
    (option) => option.value === field.valueDefault.nodeId,
  );
  return exists ? undefined : '节点取值引用的节点已删除，请重新选择';
}

/** 当前绑定的节点在可选项里的显示文案（找不到返回 undefined）。 */
export function nodeValueLabel(
  snapshot: ConfigSnapshot,
  field: FieldConfig,
): string | undefined {
  if (!isNodeValueField(field) || field.valueDefault.mode !== 'node') {
    return undefined;
  }
  return nodeValueOptions(snapshot).find(
    (option) => option.value === field.valueDefault.nodeId,
  )?.label;
}
