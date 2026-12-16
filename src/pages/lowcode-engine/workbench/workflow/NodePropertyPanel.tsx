import {
  CloseOutlined,
  DeleteOutlined,
  DownOutlined,
  PlusOutlined,
  SettingOutlined,
  UpOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Input,
  InputNumber,
  Radio,
  Select,
  Switch,
  Tag,
  Tooltip,
} from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  FormConfig,
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../engine/types';
import AssigneeRulesEditor from './AssigneeRulesEditor';
import {
  APPROVAL_MODE_LABELS,
  assigneeSummary,
  conditionSummary,
  END_RESULT_LABELS,
  moveEdge,
  NODE_KIND_LABELS,
  outgoingEdges,
  permissionSummary,
  removeEdge,
  updateEdgeTarget,
  type WorkflowNodeKind,
} from './ops';
import './workflow.css';

export interface NodePropertyPanelProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: SelectSourceCtx;
  nodeId: ID | null;
  selectedEdgeId: ID | null;
  issueMessage?: string;
  edgeErrors: Map<ID, string>;
  overlay?: boolean;
  onClose?: () => void;
  onUpdateNode: (nodeId: ID, mutator: (node: WorkflowNode) => void) => void;
  onApplyWorkflow: (next: WorkflowConfig) => void;
  onAddEdge: (nodeId: ID) => void;
  onDeleteNode: (nodeId: ID) => void;
  onOpenPermissions: (nodeId: ID) => void;
  onEditEdgeCondition: (edgeId: ID) => void;
  onSelectEdge: (edgeId: ID) => void;
}

function Section({
  title,
  extra,
  children,
}: {
  title: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="lc-wf-section">
      <div className="lc-wf-section-title">
        <span className="lc-wf-section-title-text">{title}</span>
        {extra}
      </div>
      {children}
    </div>
  );
}

/** 右栏节点属性面板：按节点类型渲染（参照现有平台 TaskPanel）。 */
export default function NodePropertyPanel({
  workflow,
  form,
  platform,
  nodeId,
  selectedEdgeId,
  issueMessage,
  edgeErrors,
  overlay = false,
  onClose,
  onUpdateNode,
  onApplyWorkflow,
  onAddEdge,
  onDeleteNode,
  onOpenPermissions,
  onEditEdgeCondition,
  onSelectEdge,
}: NodePropertyPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const node = nodeId
    ? workflow.nodes.find((item) => item.id === nodeId)
    : undefined;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [nodeId]);

  const update = (mutator: (target: WorkflowNode) => void) => {
    if (node) {
      onUpdateNode(node.id, mutator);
    }
  };

  const headerType: string = node ? NODE_KIND_LABELS[node.kind] : '节点属性';
  const headerTitle = node
    ? `${headerType} · ${node.name || '未命名节点'}`
    : headerType;

  const renderNameInput = (target: WorkflowNode) => (
    <div>
      <label
        htmlFor="wf-node-name-input"
        className="lc-wf-label lc-wf-label-required"
      >
        节点名称
      </label>
      <Input
        id="wf-node-name-input"
        value={target.name}
        maxLength={20}
        disabled={target.kind === 'start'}
        placeholder="请输入节点名称"
        onChange={(event) => {
          const value = event.target.value;
          update((item) => {
            item.name = value;
          });
        }}
      />
    </div>
  );

  const renderConditionEdges = (target: WorkflowNode) => {
    const edges = outgoingEdges(workflow, target.id);
    const targetNodes = workflow.nodes.filter((item) => item.id !== target.id);
    const targetOptions = targetNodes.map((item) => ({
      value: item.id,
      label: item.name || '未命名节点',
    }));
    return (
      <Section
        title="出线列表"
        extra={
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            icon={<PlusOutlined />}
            onClick={() => onAddEdge(target.id)}
          >
            新增出线
          </Button>
        }
      >
        {edges.length === 0 ? (
          <div className="lc-wf-hint">该条件分支暂无出线。</div>
        ) : null}
        {edges.map((edge: WorkflowEdge, index: number) => {
          const options = targetOptions.some(
            (item) => item.value === edge.targetId,
          )
            ? targetOptions
            : [...targetOptions, { value: edge.targetId, label: '节点已删除' }];
          const summary = conditionSummary(edge, form);
          const edgeError = edgeErrors.get(edge.id);
          return (
            <div
              key={edge.id}
              id={`wf-edge-${edge.id}`}
              className={`lc-wf-rule-row${selectedEdgeId === edge.id ? ' lc-wf-edge-selected' : ''}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Select
                  size="small"
                  style={{ flex: 1, minWidth: 0 }}
                  options={options}
                  value={edge.targetId}
                  onChange={(targetId: ID) =>
                    onApplyWorkflow(
                      updateEdgeTarget(workflow, edge.id, targetId),
                    )
                  }
                  aria-label={`第 ${index + 1} 条出线目标节点`}
                />
                <Tooltip title="上移出线">
                  <Button
                    type="text"
                    size="small"
                    icon={<UpOutlined />}
                    disabled={index === 0}
                    aria-label="上移出线"
                    onClick={() =>
                      onApplyWorkflow(moveEdge(workflow, edge.id, -1))
                    }
                  />
                </Tooltip>
                <Tooltip title="下移出线">
                  <Button
                    type="text"
                    size="small"
                    icon={<DownOutlined />}
                    disabled={index === edges.length - 1}
                    aria-label="下移出线"
                    onClick={() =>
                      onApplyWorkflow(moveEdge(workflow, edge.id, 1))
                    }
                  />
                </Tooltip>
                <Tooltip title="删除出线">
                  <Button
                    type="text"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label="删除出线"
                    onClick={() =>
                      onApplyWorkflow(removeEdge(workflow, edge.id))
                    }
                  />
                </Tooltip>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 6,
                }}
              >
                <Tag
                  style={{ marginInlineEnd: 0 }}
                  color={edge.isDefault ? 'default' : 'blue'}
                >
                  {edge.isDefault ? '默认出线' : '条件'}
                </Tag>
                <button
                  type="button"
                  className="lc-wf-edge-condition lc-wf-focusable"
                  style={{ maxWidth: '100%', textAlign: 'left' }}
                  aria-label={`配置出线条件：${summary}`}
                  onClick={() => {
                    onSelectEdge(edge.id);
                    onEditEdgeCondition(edge.id);
                  }}
                >
                  {summary}
                </button>
              </div>
              {edgeError ? (
                <div className="lc-wf-edge-error-text" role="alert">
                  校验未通过：{edgeError}
                </div>
              ) : null}
            </div>
          );
        })}
      </Section>
    );
  };

  let content: ReactNode;
  if (!node) {
    content = (
      <div style={{ color: 'rgba(0,0,0,0.35)', fontSize: 13 }}>
        选中画布中的流程节点后在此配置属性
      </div>
    );
  } else {
    const nodeKind: WorkflowNodeKind = node.kind;
    content = (
      <div>
        {issueMessage ? (
          <div className="lc-wf-issue-banner" role="alert">
            校验未通过：{issueMessage}
          </div>
        ) : null}
        {renderNameInput(node)}
        {node.kind === 'start' ? (
          <div
            style={{
              marginTop: 12,
              padding: 8,
              background: '#fafafa',
              borderRadius: 6,
              color: 'rgba(0,0,0,0.55)',
              fontSize: 12,
              lineHeight: '20px',
            }}
          >
            开始节点固定一个，不可删除；流程提交后从开始节点进入后续节点。
          </div>
        ) : null}
        {node.kind === 'approval' ? (
          <>
            <Section title="流转方式">
              <Radio.Group
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                value={node.mode}
                onChange={(event) => {
                  const mode = event.target.value as 'any' | 'ratio';
                  update((target) => {
                    if (target.kind !== 'approval') {
                      return;
                    }
                    target.mode = mode;
                    if (mode === 'ratio' && target.ratio === null) {
                      target.ratio = 50;
                    }
                    if (mode !== 'ratio') {
                      target.ratio = null;
                    }
                  });
                }}
                options={[
                  { value: 'any', label: APPROVAL_MODE_LABELS.any },
                  { value: 'ratio', label: APPROVAL_MODE_LABELS.ratio },
                ]}
              />
              {node.mode === 'ratio' ? (
                <div style={{ marginTop: 8 }}>
                  <div className="lc-wf-label">通过比例（1–100）</div>
                  <InputNumber
                    style={{ width: 140 }}
                    min={1}
                    max={100}
                    precision={0}
                    suffix="%"
                    value={node.ratio}
                    aria-label="通过比例"
                    onChange={(value) => {
                      update((target) => {
                        if (target.kind === 'approval') {
                          target.ratio =
                            typeof value === 'number' ? value : null;
                        }
                      });
                    }}
                  />
                </div>
              ) : null}
            </Section>
            <Section title="办理人规则">
              <AssigneeRulesEditor
                spec={node.assignee}
                summary={assigneeSummary(
                  node.assignee,
                  form,
                  platform.users,
                  platform.roles,
                )}
              />
            </Section>
            <Section
              title="表单字段权限"
              extra={
                <span className="lc-wf-hint">
                  {permissionSummary(node.fieldPermissions)}
                </span>
              }
            >
              <Button
                block
                icon={<SettingOutlined />}
                onClick={() => onOpenPermissions(node.id)}
              >
                表单字段权限
              </Button>
            </Section>
            <Section title="节点操作">
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {(
                  [
                    ['back', '允许退回'],
                    ['terminate', '允许终止'],
                    ['transfer', '允许转办'],
                  ] as const
                ).map(([key, label]) => (
                  <div
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Switch
                      checked={node.operations[key]}
                      aria-label={label}
                      onChange={(checked) =>
                        update((target) => {
                          if (target.kind === 'approval') {
                            target.operations[key] = checked;
                          }
                        })
                      }
                    />
                    <span style={{ fontSize: 13 }}>{label}</span>
                  </div>
                ))}
              </div>
            </Section>
          </>
        ) : null}
        {node.kind === 'condition' ? renderConditionEdges(node) : null}
        {node.kind === 'cc' ? (
          <Section title="抄送对象">
            <AssigneeRulesEditor
              spec={node.recipients}
              summary={assigneeSummary(
                node.recipients,
                form,
                platform.users,
                platform.roles,
              )}
            />
          </Section>
        ) : null}
        {node.kind === 'end' ? (
          <Section title="结束结果">
            <Radio.Group
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              value={node.result}
              onChange={(event) => {
                const result = event.target.value as 'approved' | 'terminated';
                update((target) => {
                  if (target.kind === 'end') {
                    target.result = result;
                  }
                });
              }}
              options={[
                { value: 'approved', label: END_RESULT_LABELS.approved },
                { value: 'terminated', label: END_RESULT_LABELS.terminated },
              ]}
            />
          </Section>
        ) : null}
        {nodeKind !== 'start' ? (
          <div style={{ marginTop: 20 }}>
            <Button
              danger
              type="dashed"
              block
              icon={<DeleteOutlined />}
              onClick={() => onDeleteNode(node.id)}
            >
              删除节点
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <Card
      styles={{
        body: {
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        },
      }}
      style={{ height: '100%' }}
    >
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 3,
          padding: '14px 14px 10px',
          background: '#fff',
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            title={headerTitle}
            style={{
              fontSize: 15,
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            {headerTitle}
          </span>
          {overlay ? (
            <Tag style={{ marginInlineStart: 0 }} color="default">
              覆盖层
            </Tag>
          ) : null}
          {onClose ? (
            <Tooltip title="关闭属性面板">
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                aria-label="关闭属性面板"
                style={{ marginInlineStart: 'auto' }}
                onClick={onClose}
              />
            </Tooltip>
          ) : null}
        </div>
      </div>
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          padding: '10px 10px 12px',
        }}
      >
        {content}
      </div>
    </Card>
  );
}
