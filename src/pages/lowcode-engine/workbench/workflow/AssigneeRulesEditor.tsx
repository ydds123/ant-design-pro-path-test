import type { AssigneeSpec } from '../../engine/types';

export interface AssigneeRulesEditorProps {
  spec: AssigneeSpec;
  summary: string;
}

/**
 * 办理人四维度编辑器（契约 v2.0）：由 Q02 的拖拽画布设计器重做；
 * Q01 只保留只读摘要占位，避免出现两套交互。
 */
export default function AssigneeRulesEditor({
  summary,
}: AssigneeRulesEditorProps) {
  // TODO(Q02)：按现有系统 TaskPanel 的四维度交集配置重做编辑控件。
  return <div className="lc-wf-hint">{summary}</div>;
}
