import type { ConditionNode } from '../../engine/types';
import {
  CommittedInput,
  FormField,
  IssueBanner,
  PanelSection,
} from './NodePanelParts';

/** 条件节点面板：节点名称 + 「在出线上配置条件」说明（分支条件在连线逻辑流程里配）。 */
export default function ConditionNodePanel({
  node,
  renameNode,
  issueMessage,
}: {
  node: ConditionNode;
  renameNode: (name: string) => void;
  issueMessage?: string;
}) {
  return (
    <div>
      <IssueBanner message={issueMessage} />
      <PanelSection title="基础属性">
        <FormField label="节点名称" required>
          <CommittedInput
            value={node.name}
            placeholder="请输入节点名称"
            maxLength={30}
            onCommit={renameNode}
          />
        </FormField>
        <div className="lc-wf-readonly-tip">在出线上配置条件</div>
      </PanelSection>
    </div>
  );
}
