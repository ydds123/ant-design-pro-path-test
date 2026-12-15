import {
  DeleteOutlined,
  DownOutlined,
  PlusOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import { Alert, Button, Card, Empty, Tag, Tooltip } from 'antd';
import type { ReactNode } from 'react';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type { ValidationIssue } from '../../engine/serviceContract';
import type {
  FormConfig,
  ID,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../engine/types';
import {
  APPROVAL_MODE_LABELS,
  assigneeSummary,
  conditionSummary,
  END_RESULT_LABELS,
  NODE_KIND_LABELS,
  outgoingEdges,
  permissionSummary,
  type WorkflowNodeKind,
  workflowIssueLocationLabel,
} from './ops';
import './workflow.css';

export interface WorkflowCanvasProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: SelectSourceCtx;
  selectedNodeId: ID | null;
  selectedEdgeId: ID | null;
  nodeErrors: Map<ID, string>;
  edgeErrors: Map<ID, string>;
  publishIssues: ValidationIssue[];
  draggingKind: WorkflowNodeKind | null;
  onSelectNode: (nodeId: ID) => void;
  onSelectEdge: (edgeId: ID) => void;
  onAddEdge: (nodeId: ID) => void;
  onDeleteNode: (nodeId: ID) => void;
  onDeleteEdge: (edgeId: ID) => void;
  onMoveEdge: (edgeId: ID, offset: -1 | 1) => void;
  onEditCondition: (edgeId: ID) => void;
  onLocateIssue: (issue: ValidationIssue) => void;
}

function kindColor(node: WorkflowNode): string {
  switch (node.kind) {
    case 'start':
      return 'green';
    case 'approval':
      return 'blue';
    case 'condition':
      return 'gold';
    case 'cc':
      return 'purple';
    case 'end':
      return node.result === 'approved' ? 'green' : 'red';
  }
}

function nodeMeta(
  node: WorkflowNode,
  form: FormConfig,
  platform: SelectSourceCtx,
): ReactNode {
  switch (node.kind) {
    case 'start':
      return <div>流程发起入口</div>;
    case 'approval': {
      const modeLabel = APPROVAL_MODE_LABELS[node.mode];
      const ratioText =
        node.mode === 'ratio' && node.ratio !== null
          ? `（${node.ratio}%）`
          : '';
      return (
        <>
          <div>
            {assigneeSummary(
              node.assigneeRules,
              form,
              platform.users,
              platform.roles,
            )}
          </div>
          <div className="lc-wf-node-meta-row">
            <Tag style={{ marginInlineEnd: 0 }}>
              {modeLabel}
              {ratioText}
            </Tag>
            <span>{permissionSummary(node.fieldPermissions)}</span>
          </div>
        </>
      );
    }
    case 'condition':
      return <div>按表单字段条件选择分支</div>;
    case 'cc':
      return (
        <div>
          {assigneeSummary(
            node.recipients,
            form,
            platform.users,
            platform.roles,
          )}
        </div>
      );
    case 'end':
      return <div>结束结果：{END_RESULT_LABELS[node.result]}</div>;
  }
}

function NodeCard({
  node,
  workflow,
  form,
  platform,
  selected,
  selectedEdgeId,
  nodeError,
  edgeErrors,
  onSelectNode,
  onSelectEdge,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
  onMoveEdge,
  onEditCondition,
}: {
  node: WorkflowNode;
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: SelectSourceCtx;
  selected: boolean;
  selectedEdgeId: ID | null;
  nodeError: string | undefined;
  edgeErrors: Map<ID, string>;
  onSelectNode: (nodeId: ID) => void;
  onSelectEdge: (edgeId: ID) => void;
  onAddEdge: (nodeId: ID) => void;
  onDeleteNode: (nodeId: ID) => void;
  onDeleteEdge: (edgeId: ID) => void;
  onMoveEdge: (edgeId: ID, offset: -1 | 1) => void;
  onEditCondition: (edgeId: ID) => void;
}) {
  const edges = outgoingEdges(workflow, node.id);
  const isStart = node.kind === 'start';
  return (
    <div
      id={`wf-node-${node.id}`}
      className={`lc-wf-node-card${selected ? ' lc-wf-selected' : ''}${nodeError ? ' lc-wf-error' : ''}`}
      data-node-id={node.id}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <button
          type="button"
          className="lc-wf-node-select lc-wf-focusable"
          aria-label={`选中节点：${node.name || '未命名节点'}`}
          aria-pressed={selected}
          onClick={() => onSelectNode(node.id)}
        >
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <Tag color={kindColor(node)} style={{ marginInlineEnd: 0 }}>
              {NODE_KIND_LABELS[node.kind]}
            </Tag>
            <span className="lc-wf-node-name">{node.name || '未命名节点'}</span>
          </span>
          <span className="lc-wf-node-meta">
            {nodeMeta(node, form, platform)}
          </span>
        </button>
        {!isStart ? (
          <Tooltip title="删除节点">
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              aria-label={`删除节点：${node.name || '未命名节点'}`}
              onClick={(event) => {
                event.stopPropagation();
                onDeleteNode(node.id);
              }}
            />
          </Tooltip>
        ) : null}
      </div>
      {nodeError ? (
        <div className="lc-wf-node-error" role="alert">
          校验未通过：{nodeError}
        </div>
      ) : null}
      {node.kind !== 'end' ? (
        <div className="lc-wf-edges">
          {edges.map((edge: WorkflowEdge, index: number) => {
            const targetName =
              workflow.nodes.find((item) => item.id === edge.targetId)?.name ??
              '节点已删除';
            const summary = conditionSummary(edge, form);
            const edgeError = edgeErrors.get(edge.id);
            return (
              <div key={edge.id}>
                <div
                  id={`wf-edge-${edge.id}`}
                  className={`lc-wf-edge-row${selectedEdgeId === edge.id ? ' lc-wf-edge-selected' : ''}${edgeError ? ' lc-wf-edge-error' : ''}`}
                >
                  <button
                    type="button"
                    className="lc-wf-edge-condition lc-wf-focusable"
                    aria-label={`配置出线条件：${summary}`}
                    onClick={() => {
                      onSelectEdge(edge.id);
                      onEditCondition(edge.id);
                    }}
                  >
                    {summary}
                  </button>
                  <span className="lc-wf-edge-arrow">→</span>
                  <span className="lc-wf-edge-target">{targetName}</span>
                  <span className="lc-wf-edge-actions">
                    <Tooltip title="上移出线">
                      <Button
                        type="text"
                        size="small"
                        icon={<UpOutlined />}
                        disabled={index === 0}
                        aria-label={`上移出线：${summary}`}
                        onClick={() => onMoveEdge(edge.id, -1)}
                      />
                    </Tooltip>
                    <Tooltip title="下移出线">
                      <Button
                        type="text"
                        size="small"
                        icon={<DownOutlined />}
                        disabled={index === edges.length - 1}
                        aria-label={`下移出线：${summary}`}
                        onClick={() => onMoveEdge(edge.id, 1)}
                      />
                    </Tooltip>
                    <Tooltip title="删除出线">
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label={`删除出线：${summary}`}
                        onClick={() => onDeleteEdge(edge.id)}
                      />
                    </Tooltip>
                  </span>
                </div>
                {edgeError ? (
                  <div className="lc-wf-edge-error-text" role="alert">
                    校验未通过：{edgeError}
                  </div>
                ) : null}
              </div>
            );
          })}
          <Button
            type="dashed"
            size="small"
            icon={<PlusOutlined />}
            style={{ marginTop: 4 }}
            onClick={() => onAddEdge(node.id)}
          >
            新增出线
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** 中栏画布：纵向节点卡片 + 卡片下方的出线列表 + 发布前问题清单。 */
export default function WorkflowCanvas({
  workflow,
  form,
  platform,
  selectedNodeId,
  selectedEdgeId,
  nodeErrors,
  edgeErrors,
  publishIssues,
  draggingKind,
  onSelectNode,
  onSelectEdge,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
  onMoveEdge,
  onEditCondition,
  onLocateIssue,
}: WorkflowCanvasProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'wf-canvas',
    data: { source: 'wf-canvas' },
  });
  const dropActive = draggingKind !== null && isOver;
  return (
    <div ref={setNodeRef} style={{ height: '100%' }}>
      <Card
        styles={{
          body: {
            padding: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
        style={{
          height: '100%',
          borderColor: dropActive ? '#1677ff' : undefined,
          boxShadow: dropActive ? '0 0 0 2px rgba(22,119,255,0.2)' : undefined,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderBottom: '1px solid #f0f0f0',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          流程画布
          <span className="lc-wf-hint" style={{ fontWeight: 400 }}>
            纵向顺序即画布顺序
          </span>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12 }}>
          {publishIssues.length > 0 ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              title={`发布前需处理（${publishIssues.length} 项）`}
              description={
                <div style={{ maxHeight: 180, overflow: 'auto' }}>
                  {publishIssues.map((issue) => (
                    <div
                      key={`${issue.target}|${issue.message}`}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                      }}
                    >
                      <span style={{ flex: 1 }}>
                        {workflowIssueLocationLabel(issue, workflow)}：
                        {issue.message}
                      </span>
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0, height: 'auto', flex: 'none' }}
                        onClick={() => onLocateIssue(issue)}
                      >
                        定位
                      </Button>
                    </div>
                  ))}
                </div>
              }
            />
          ) : null}
          {workflow.nodes.length === 0 ? (
            <Empty description="暂无流程节点，从左侧节点类型点击或拖入添加" />
          ) : (
            workflow.nodes.map((node) => (
              <NodeCard
                key={node.id}
                node={node}
                workflow={workflow}
                form={form}
                platform={platform}
                selected={selectedNodeId === node.id}
                selectedEdgeId={selectedEdgeId}
                nodeError={nodeErrors.get(node.id)}
                edgeErrors={edgeErrors}
                onSelectNode={onSelectNode}
                onSelectEdge={onSelectEdge}
                onAddEdge={onAddEdge}
                onDeleteNode={onDeleteNode}
                onDeleteEdge={onDeleteEdge}
                onMoveEdge={onMoveEdge}
                onEditCondition={onEditCondition}
              />
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
