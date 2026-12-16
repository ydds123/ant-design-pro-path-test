import type {
  FormConfig,
  WorkflowConfig,
  WorkflowEdge,
} from '../../engine/types';
import {
  ConfigRow,
  FormField,
  IssueBanner,
  PanelSection,
} from './NodePanelParts';
import { conditionSummary } from './ops';

/** 选中连线时的右侧面板：来源 / 目标 + 逻辑流程入口。 */
export default function EdgePanel({
  edge,
  workflow,
  form,
  onOpenCondition,
  issueMessage,
}: {
  edge: WorkflowEdge;
  workflow: WorkflowConfig;
  form: FormConfig;
  onOpenCondition: () => void;
  issueMessage?: string;
}) {
  const source = workflow.nodes.find((node) => node.id === edge.sourceId);
  const target = workflow.nodes.find((node) => node.id === edge.targetId);
  const configured = Boolean(edge.condition && edge.condition.rules.length > 0);
  const status = edge.isDefault ? '默认出线' : configured ? '已配置' : '未配置';
  const summary = conditionSummary(edge, form);

  return (
    <div>
      <IssueBanner message={issueMessage} />
      <PanelSection title="基础属性">
        <FormField label="来源节点">
          <div className="lc-wf-readonly">
            {source?.name || source?.id || '节点已删除'}
          </div>
        </FormField>
        <FormField label="目标节点">
          <div className="lc-wf-readonly">
            {target?.name || target?.id || '节点已删除'}
          </div>
        </FormField>
      </PanelSection>
      <PanelSection title="逻辑流程">
        <ConfigRow
          label="配置"
          status={status}
          onClick={onOpenCondition}
          ariaLabel={`配置逻辑流程：${status}`}
        />
        <div className="lc-wf-hint" style={{ marginTop: 8 }}>
          {summary}
        </div>
      </PanelSection>
    </div>
  );
}
