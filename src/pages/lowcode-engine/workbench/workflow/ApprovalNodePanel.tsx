import { ReloadOutlined } from '@ant-design/icons';
import { Button, InputNumber, Radio, Switch } from 'antd';
import { useState } from 'react';
import { estimateApprovers } from '../../engine/rules/workflowAssignees';
import type {
  ApprovalNode,
  AssigneeSpec,
  FormConfig,
  WorkflowConfig,
} from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import AssigneeRulesEditor from './AssigneeRulesEditor';
import {
  CommittedInput,
  ConfigRow,
  FormField,
  OperationConfigIcon,
  PanelSection,
  type PatchWorkflow,
  SettingsIcon,
  StatusSelect,
  updateWorkflowNode,
} from './NodePanelParts';
import {
  APPROVAL_MODE_LABELS,
  formatApproverEstimate,
  permissionSummary,
  statusOptionsOf,
} from './ops';
import type { WorkflowPlatformData } from './platform';

function emptySignerSpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

export default function ApprovalNodePanel({
  node,
  workflow,
  form,
  platform,
  patchWorkflow,
  renameNode,
  onOpenPermissions,
  onOpenOperations,
  onOpenDefaults,
}: {
  node: ApprovalNode;
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: WorkflowPlatformData;
  patchWorkflow: PatchWorkflow;
  renameNode: (name: string) => void;
  onOpenPermissions: () => void;
  onOpenOperations: () => void;
  onOpenDefaults: () => void;
}) {
  const [estimateLoading, setEstimateLoading] = useState(false);
  // 对应现有系统的 isSign：关闭时复用审批人员（不展示签字人配置项）。
  const [designated, setDesignated] = useState(
    () => node.sign.required && !node.sign.sameAsApprover,
  );
  const statusOptions = statusOptionsOf(
    platform.optionSources,
    workflow.statusSourceId,
  );
  const formConfigured = node.fieldPermissions.some((perm) => perm.visible);
  const defaultCount = node.fieldDefaults?.length ?? 0;
  const operationsConfigured =
    node.operations.back ||
    node.operations.terminate ||
    node.operations.transfer;
  const estimate = estimateApprovers(node, {
    users: platform.users,
    posts: platform.posts,
    depts: platform.depts,
    roles: platform.roles,
  });
  const estimateText = formatApproverEstimate(estimate);

  const updateNode = (mutate: (target: ApprovalNode) => void) => {
    updateWorkflowNode(patchWorkflow, node.id, (target) => {
      if (target.kind === 'approval') {
        mutate(target);
      }
    });
  };

  const handleQueryEstimate = () => {
    setEstimateLoading(true);
    window.setTimeout(() => setEstimateLoading(false), 300);
  };

  return (
    <div>
      <PanelSection title="基础属性">
        <FormField label="节点名称" required>
          <CommittedInput
            value={node.name}
            placeholder="请输入节点名称"
            maxLength={30}
            onCommit={renameNode}
          />
        </FormField>
        <FormField label="默认审批意见">
          <CommittedInput
            value={node.defaultComment}
            placeholder="请输入默认审批意见"
            multiline
            rows={3}
            onCommit={(value) =>
              updateNode((target) => {
                target.defaultComment = value;
              })
            }
          />
        </FormField>
        <FormField
          label="节点状态"
          required
          info="默认通用，可自行配置状态的数据字典"
        >
          <StatusSelect
            value={node.statusOptionId}
            options={statusOptions}
            onChange={(value) =>
              updateNode((target) => {
                target.statusOptionId = value;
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
          status={formConfigured ? '已配置' : '未配置'}
          icon={<SettingsIcon />}
          onClick={onOpenPermissions}
          ariaLabel={`配置表单内容：${formConfigured ? '已配置' : '未配置'}`}
        />
        <div className="lc-wf-hint" style={{ marginTop: 8 }}>
          {permissionSummary(node.fieldPermissions)}
        </div>
      </PanelSection>

      <PanelSection
        title="默认值"
        info="办理人打开审批表单时，给本节点可编辑且为空的字段预填值；用户可以修改"
      >
        <ConfigRow
          label="配置"
          status={defaultCount > 0 ? `已配置 ${defaultCount} 项` : '未配置'}
          icon={<SettingsIcon />}
          onClick={onOpenDefaults}
          ariaLabel={`配置默认值：${defaultCount > 0 ? `已配置 ${defaultCount} 项` : '未配置'}`}
        />
      </PanelSection>

      <PanelSection
        title="节点操作配置"
        info="配置审批弹窗「更多」里可用的操作"
      >
        <ConfigRow
          label="配置"
          status={operationsConfigured ? '已配置' : '待配置'}
          icon={<OperationConfigIcon />}
          onClick={onOpenOperations}
          ariaLabel={`配置节点操作：${operationsConfigured ? '已配置' : '待配置'}`}
        />
      </PanelSection>

      <PanelSection
        title="审批人员"
        info="审批人员按人员、部门、岗位、角色四个条件的交集确定，未配置的条件不参与；四维度都未配置或交集为空时所有人可办理"
      >
        <AssigneeRulesEditor
          spec={node.assignee}
          onChange={(next) =>
            updateNode((target) => {
              target.assignee = next;
            })
          }
          form={form}
          platform={platform}
          targetPrefix="审批"
        />
      </PanelSection>

      <PanelSection title="签字人员" info="控制当前节点是否需要签字">
        <div className="lc-wf-inline-switch-row">
          <span>需要签字</span>
          <Switch
            aria-label="需要签字"
            checked={node.sign.required}
            onChange={(checked) => {
              setDesignated(false);
              updateNode((target) => {
                target.sign.required = checked;
                target.sign.sameAsApprover = true;
                target.sign.signers = emptySignerSpec();
              });
            }}
          />
        </div>
        {node.sign.required ? (
          <>
            <div className="lc-wf-inline-switch-row">
              <span>
                是否指定签字人员
                <InfoTip
                  label="是否指定签字人员"
                  title="开启后可单独配置签字人员；关闭后不展示签字人员配置项。"
                  fontSize={12}
                />
              </span>
              <Switch
                aria-label="是否指定签字人员"
                checked={designated}
                onChange={(checked) => {
                  setDesignated(checked);
                  updateNode((target) => {
                    if (checked) {
                      target.sign.sameAsApprover = false;
                    } else {
                      target.sign.sameAsApprover = true;
                      target.sign.signers = emptySignerSpec();
                    }
                  });
                }}
              />
            </div>
            {designated ? (
              <>
                <div className="lc-wf-inline-switch-row">
                  <span>
                    是否与审批人员一致
                    <InfoTip
                      label="是否与审批人员一致"
                      title="开启后复用当前节点的审批人员，不再展示签字人员配置项。"
                      fontSize={12}
                    />
                  </span>
                  <Switch
                    aria-label="是否与审批人员一致"
                    checked={node.sign.sameAsApprover}
                    onChange={(checked) => {
                      updateNode((target) => {
                        target.sign.sameAsApprover = checked;
                      });
                    }}
                  />
                </div>
                {!node.sign.sameAsApprover ? (
                  <div style={{ marginTop: 8 }}>
                    <AssigneeRulesEditor
                      spec={node.sign.signers}
                      onChange={(next) =>
                        updateNode((target) => {
                          target.sign.signers = next;
                        })
                      }
                      form={form}
                      platform={platform}
                      targetPrefix="签字"
                    />
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </PanelSection>

      <PanelSection title="节点转流方式">
        <Radio.Group
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          value={node.mode}
          onChange={(event) => {
            const mode = event.target.value as ApprovalNode['mode'];
            updateNode((target) => {
              target.mode = mode;
              if (mode === 'ratio') {
                if (target.ratio === null) {
                  target.ratio = 50;
                }
              } else {
                target.ratio = null;
              }
            });
          }}
        >
          <Radio value="any">{APPROVAL_MODE_LABELS.any}</Radio>
          <Radio value="ratio">{APPROVAL_MODE_LABELS.ratio}</Radio>
        </Radio.Group>
        {node.mode === 'ratio' ? (
          <div className="lc-wf-estimate-box">
            <FormField
              label="审批通过占比"
              required
              info="若填写60表示当任务完成60%时，该节点就算完成"
            >
              <InputNumber
                style={{ width: '100%' }}
                min={1}
                max={100}
                precision={0}
                suffix="%"
                aria-label="审批通过占比"
                value={node.ratio}
                onChange={(value) =>
                  updateNode((target) => {
                    target.ratio = typeof value === 'number' ? value : null;
                  })
                }
              />
            </FormField>
            <div className="lc-wf-estimate-row">
              <span className="lc-wf-estimate-label">
                预估通过需要
                <InfoTip
                  title="该预估人数无法统计引用的表单字段"
                  label="预估通过需要"
                  fontSize={12}
                />
              </span>
              <div className="lc-wf-estimate-value">
                <span>{estimateText}</span>
                <Button
                  size="small"
                  className="lc-wf-config-btn"
                  icon={<ReloadOutlined />}
                  loading={estimateLoading}
                  onClick={handleQueryEstimate}
                >
                  查询更新
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </PanelSection>
    </div>
  );
}
