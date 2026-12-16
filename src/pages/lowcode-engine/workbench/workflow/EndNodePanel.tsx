import { Radio } from 'antd';
import type { EndNode, WorkflowConfig } from '../../engine/types';
import {
  CommittedInput,
  FormField,
  IssueBanner,
  PanelSection,
  type PatchWorkflow,
  StatusSelect,
  updateWorkflowNode,
} from './NodePanelParts';
import { END_RESULT_LABELS, statusOptionsOf } from './ops';
import type { WorkflowPlatformData } from './ProcessSettingsPanel';

/** 结束节点面板：节点名称、结束类型（流程结束（通过）/ 终止）、节点状态。 */
export default function EndNodePanel({
  node,
  workflow,
  platform,
  patchWorkflow,
  renameNode,
  issueMessage,
}: {
  node: EndNode;
  workflow: WorkflowConfig;
  platform: WorkflowPlatformData;
  patchWorkflow: PatchWorkflow;
  renameNode: (name: string) => void;
  issueMessage?: string;
}) {
  const statusOptions = statusOptionsOf(
    platform.optionSources,
    workflow.statusSourceId,
  );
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
        <FormField label="结束类型" required>
          <Radio.Group
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            value={node.result}
            onChange={(event) => {
              const result = event.target.value as EndNode['result'];
              updateWorkflowNode(patchWorkflow, node.id, (target) => {
                if (target.kind === 'end') {
                  target.result = result;
                }
              });
            }}
          >
            <Radio value="approved">{END_RESULT_LABELS.approved}</Radio>
            <Radio value="terminated">{END_RESULT_LABELS.terminated}</Radio>
          </Radio.Group>
        </FormField>
        <FormField label="节点状态" required>
          <StatusSelect
            value={node.statusOptionId}
            options={statusOptions}
            ariaLabel="结束节点状态"
            onChange={(value) =>
              updateWorkflowNode(patchWorkflow, node.id, (target) => {
                if (target.kind === 'end') {
                  target.statusOptionId = value;
                }
              })
            }
          />
        </FormField>
      </PanelSection>
    </div>
  );
}
