/**
 * 连线语义（纯函数）：把 WorkflowEdge 映射为画布上的一眼可分的样式
 * - 正常流转：实线、无标签；
 * - 条件出线：实线、中段显示条件摘要（超过 12 个字截断，悬停显示全文）；
 * - 默认出线：实线、起点斜杠标记、标签「默认」；
 * - 审批后生效：虚线（colorWarning）、标签为对应的操作按钮文案。
 */

import { conditionSummary } from '../../../engine/rules/workflowCondition';
import { NODE_OPERATION_NAMES } from '../../../engine/rules/workflowOperations';
import type {
  FormConfig,
  WorkflowConfig,
  WorkflowEdge,
} from '../../../engine/types';

export const EDGE_LABEL_MAX = 12;

export type EdgeDisplayKind = 'normal' | 'condition' | 'default' | 'effect';

export interface EdgeDisplay {
  kind: EdgeDisplayKind;
  /** 画布上显示的标签（已截断） */
  label: string | null;
  /** 悬停显示的完整标签 */
  fullLabel: string | null;
  dashed: boolean;
  slash: boolean;
}

export function truncateEdgeLabel(text: string, max = EDGE_LABEL_MAX): string {
  const chars = Array.from(text);
  if (chars.length <= max) {
    return text;
  }
  return `${chars.slice(0, max).join('')}…`;
}

function effectLabelsOf(
  edge: WorkflowEdge,
  workflow: WorkflowConfig,
): string[] {
  const source = workflow.nodes.find((node) => node.id === edge.sourceId);
  if (!source || source.kind !== 'approval') {
    return [];
  }
  const operations = Array.isArray(source.operations) ? source.operations : [];
  const labels: string[] = [];
  for (const operation of operations) {
    if (operation.effectAfterNodeId !== edge.targetId) {
      continue;
    }
    const label =
      operation.label.trim().length > 0
        ? operation.label.trim()
        : NODE_OPERATION_NAMES[operation.key];
    if (!labels.includes(label)) {
      labels.push(label);
    }
  }
  return labels;
}

export function edgeDisplayOf(
  edge: WorkflowEdge,
  workflow: WorkflowConfig | null | undefined,
  form: FormConfig | null | undefined,
): EdgeDisplay {
  const effectLabels = workflow ? effectLabelsOf(edge, workflow) : [];
  const isEffect = effectLabels.length > 0;
  const isDefault = edge.isDefault;
  const hasCondition =
    edge.condition !== null &&
    edge.condition !== undefined &&
    edge.condition.rules.length > 0;

  let fullLabel: string | null = null;
  if (isEffect) {
    fullLabel = effectLabels.join(' / ');
  } else if (isDefault) {
    fullLabel = '默认';
  } else if (hasCondition && edge.condition) {
    fullLabel = conditionSummary(edge, form ?? null);
  }

  const kind: EdgeDisplayKind = isEffect
    ? 'effect'
    : isDefault
      ? 'default'
      : hasCondition
        ? 'condition'
        : 'normal';

  return {
    kind,
    label: fullLabel === null ? null : truncateEdgeLabel(fullLabel),
    fullLabel,
    dashed: isEffect,
    slash: isDefault,
  };
}
