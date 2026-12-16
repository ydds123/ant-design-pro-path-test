import type { CcNode, FormConfig } from '../../engine/types';
import AssigneeRulesEditor from './AssigneeRulesEditor';
import {
  CommittedInput,
  FormField,
  IssueBanner,
  PanelSection,
  type PatchWorkflow,
  updateWorkflowNode,
} from './NodePanelParts';
import type { WorkflowPlatformData } from './ProcessSettingsPanel';

/** 抄送节点面板：节点名称 + 抄送人员（同审批人员四行配置）。 */
export default function CcNodePanel({
  node,
  form,
  platform,
  patchWorkflow,
  renameNode,
  issueMessage,
}: {
  node: CcNode;
  form: FormConfig;
  platform: WorkflowPlatformData;
  patchWorkflow: PatchWorkflow;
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
      </PanelSection>
      <PanelSection title="抄送人员" info="抄送人员按以下条件的交集确定">
        <div className="lc-wf-hint" style={{ marginBottom: 10 }}>
          按以下条件的交集确定抄送人员，未配置的条件不参与
        </div>
        <AssigneeRulesEditor
          spec={node.recipients}
          onChange={(next) =>
            updateWorkflowNode(patchWorkflow, node.id, (target) => {
              if (target.kind === 'cc') {
                target.recipients = next;
              }
            })
          }
          form={form}
          platform={platform}
          targetPrefix="抄送"
        />
      </PanelSection>
    </div>
  );
}
