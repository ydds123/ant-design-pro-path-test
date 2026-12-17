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
  const statusOptions = statusOptionsOf(
    platform.optionSources,
    workflow.statusSourceId,
  );
  const formConfigured = node.fieldPermissionsConfigured;
  const defaultCount = node.fieldDefaults?.length ?? 0;
  const operationsConfigured = node.operationsConfigured;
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
          status={formConfigured ? '已配置' : '待配置'}
          icon={<SettingsIcon />}
          onClick={onOpenPermissions}
          ariaLabel={`配置表单内容：${formConfigured ? '已配置' : '待配置'}`}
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

      <PanelSection
        title="签字人员"
        info="控制当前节点是否需要签字"
        extra={
          <span className="lc-wf-sign-toggle">
            需要签字
            <Switch
              size="small"
              aria-label="需要签字"
              checked={node.sign.required}
              onChange={(checked) => {
                updateNode((target) => {
                  target.sign = checked
                    ? {
                        ...target.sign,
                        required: true,
                      }
                    : {
                        required: false,
                        scope: 'any',
                        signers: emptySignerSpec(),
                        multiple: false,
                      };
                });
              }}
            />
          </span>
        }
      >
        {node.sign.required ? (
          <>
            <div className="lc-wf-sign-row">
              <span className="lc-wf-sign-label">
                签字方式
                <InfoTip
                  label="签字方式"
                  title="不限签字：不限制签字人；指定签字：签字人须在范围内。"
                  fontSize={12}
                />
              </span>
              <Radio.Group
                value={node.sign.scope}
                onChange={(event) => {
                  const scope = event.target
                    .value as ApprovalNode['sign']['scope'];
                  updateNode((target) => {
                    target.sign.scope = scope;
                  });
                }}
              >
                <Radio value="any">不限签字</Radio>
                <Radio value="designated">指定签字</Radio>
              </Radio.Group>
            </div>
            {node.sign.scope === 'designated' ? (
              <div style={{ marginBottom: 12 }}>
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
            <div className="lc-wf-sign-row">
              <span className="lc-wf-sign-label">
                单签/多签
                <InfoTip
                  label="单签/多签"
                  title="单签：一笔签名即可；多签：不限签字时可以签多笔，指定签字时范围内的人都要签。"
                  fontSize={12}
                />
              </span>
              <Radio.Group
                value={node.sign.multiple ? 'multiple' : 'single'}
                onChange={(event) => {
                  updateNode((target) => {
                    target.sign.multiple = event.target.value === 'multiple';
                  });
                }}
              >
                <Radio value="single">单签</Radio>
                <Radio value="multiple">多签</Radio>
              </Radio.Group>
            </div>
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
