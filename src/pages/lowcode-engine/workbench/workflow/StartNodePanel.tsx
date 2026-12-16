import type { StartNode, WorkflowConfig } from '../../engine/types';
import {
  CommittedInput,
  ConfigRow,
  FormField,
  IssueBanner,
  PanelSection,
  type PatchWorkflow,
  SettingsIcon,
  StatusSelect,
  updateWorkflowNode,
} from './NodePanelParts';
import { permissionSummary, statusOptionsOf } from './ops';
import type { WorkflowPlatformData } from './ProcessSettingsPanel';

/** 开始节点面板：节点名称、节点状态、表单内容（决定新增/编辑/提交必填）。 */
export default function StartNodePanel({
  node,
  workflow,
  platform,
  patchWorkflow,
  renameNode,
  onOpenPermissions,
  issueMessage,
}: {
  node: StartNode;
  workflow: WorkflowConfig;
  platform: WorkflowPlatformData;
  patchWorkflow: PatchWorkflow;
  renameNode: (name: string) => void;
  onOpenPermissions: () => void;
  issueMessage?: string;
}) {
  const statusOptions = statusOptionsOf(
    platform.optionSources,
    workflow.statusSourceId,
  );
  const configured = node.fieldPermissions.some((perm) => perm.visible);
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
        <FormField
          label="节点状态"
          required
          hint="默认通用，可自行配置状态的数据字典"
        >
          <StatusSelect
            value={node.statusOptionId}
            options={statusOptions}
            onChange={(value) =>
              updateWorkflowNode(patchWorkflow, node.id, (target) => {
                if (target.kind === 'start') {
                  target.statusOptionId = value;
                }
              })
            }
          />
        </FormField>
      </PanelSection>
      <PanelSection
        title="表单内容"
        info="配置该节点显示的表单内容是否显示、是否编辑、是否必填"
      >
        <ConfigRow
          label="配置"
          status={configured ? '已配置' : '未配置'}
          icon={<SettingsIcon />}
          onClick={onOpenPermissions}
          ariaLabel={`配置表单内容：${configured ? '已配置' : '未配置'}`}
        />
        <div className="lc-wf-hint" style={{ marginTop: 8 }}>
          {permissionSummary(node.fieldPermissions)}
        </div>
      </PanelSection>
    </div>
  );
}
