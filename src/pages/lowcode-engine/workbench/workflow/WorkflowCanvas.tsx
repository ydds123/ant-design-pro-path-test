import {
  ApartmentOutlined,
  FullscreenOutlined,
  RedoOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import { Button, Card, Tooltip } from 'antd';
import type { RefObject } from 'react';
import { useCallback } from 'react';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { FormConfig, ID, WorkflowConfig } from '../../engine/types';
import type { NodeFactoryContext } from '../../shared/workflow/canvas/convert';
import FlowCanvas, {
  type FlowCanvasHandle,
} from '../../shared/workflow/canvas/FlowCanvas';
import type { CanvasSelection } from '../../shared/workflow/canvas/types';
import { createDefaultNode, workflowIssueLocationLabel } from './ops';
import './workflow.css';

export interface WorkflowCanvasProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  selectedTarget: CanvasSelection | null;
  nodeErrors: ReadonlySet<ID>;
  edgeErrors: ReadonlySet<ID>;
  liveIssues: ValidationIssue[];
  history: { canUndo: boolean; canRedo: boolean; zoom: number };
  canvasRef: RefObject<FlowCanvasHandle | null>;
  onChange: (next: WorkflowConfig) => void;
  onSelectionChange: (selection: CanvasSelection | null) => void;
  onHistoryChange: (state: {
    canUndo: boolean;
    canRedo: boolean;
    zoom: number;
  }) => void;
  onLocate: (target: string) => void;
  onLayout: () => void;
}

/** 中栏：工具栏（自适应、放大、缩小、撤销、重做、整理布局）+ bpmn-js 画布 + 问题清单。 */
export default function WorkflowCanvas({
  workflow,
  form,
  selectedTarget,
  nodeErrors,
  edgeErrors,
  liveIssues,
  history,
  canvasRef,
  onChange,
  onSelectionChange,
  onHistoryChange,
  onLocate,
  onLayout,
}: WorkflowCanvasProps) {
  const createNode = useCallback(
    (context: NodeFactoryContext) =>
      createDefaultNode(context.kind, form, context.id, context.existingNodes),
    [form],
  );

  return (
    <Card
      className="lc-wf-canvas-card"
      styles={{
        body: {
          padding: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        },
      }}
      style={{ height: '100%' }}
    >
      <div
        className="lc-wf-canvas-toolbar"
        role="toolbar"
        aria-label="流程画布工具栏"
      >
        <Tooltip title="自适应屏幕">
          <Button
            type="text"
            size="small"
            aria-label="自适应屏幕"
            icon={<FullscreenOutlined />}
            onClick={() => canvasRef.current?.fitViewport()}
          />
        </Tooltip>
        <Tooltip title="放大">
          <Button
            type="text"
            size="small"
            aria-label="放大"
            icon={<ZoomInOutlined />}
            onClick={() => canvasRef.current?.zoomIn()}
          />
        </Tooltip>
        <Tooltip title="缩小">
          <Button
            type="text"
            size="small"
            aria-label="缩小"
            icon={<ZoomOutOutlined />}
            onClick={() => canvasRef.current?.zoomOut()}
          />
        </Tooltip>
        <span className="lc-wf-zoom-text" title="当前缩放比例">
          {Math.round(history.zoom * 100)}%
        </span>
        <span className="lc-wf-toolbar-divider" />
        <Tooltip title="撤销">
          <Button
            type="text"
            size="small"
            aria-label="撤销"
            disabled={!history.canUndo}
            icon={<UndoOutlined />}
            onClick={() => canvasRef.current?.undo()}
          />
        </Tooltip>
        <Tooltip title="重做">
          <Button
            type="text"
            size="small"
            aria-label="重做"
            disabled={!history.canRedo}
            icon={<RedoOutlined />}
            onClick={() => canvasRef.current?.redo()}
          />
        </Tooltip>
        <span className="lc-wf-toolbar-divider" />
        <Button
          size="small"
          className="lc-wf-toolbar-layout"
          icon={<ApartmentOutlined />}
          onClick={onLayout}
        >
          整理布局
        </Button>
      </div>

      {liveIssues.length > 0 ? (
        <div className="lc-wf-issues" role="alert">
          <div className="lc-wf-issues-title">
            流程配置校验未通过（{liveIssues.length} 项）
          </div>
          <div className="lc-wf-issues-list">
            {liveIssues.map((issue) => (
              <div
                key={`${issue.target}|${issue.message}`}
                className="lc-wf-issue-row"
              >
                <span className="lc-wf-issue-text">
                  {workflowIssueLocationLabel(issue, workflow)}：{issue.message}
                </span>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', flex: 'none' }}
                  onClick={() => onLocate(issue.target)}
                >
                  定位
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="lc-wf-canvas-stage">
        <FlowCanvas
          ref={canvasRef}
          mode="edit"
          workflow={workflow}
          selectedTarget={selectedTarget}
          nodeErrors={nodeErrors}
          edgeErrors={edgeErrors}
          createNode={createNode}
          onChange={onChange}
          onSelectionChange={onSelectionChange}
          onHistoryChange={onHistoryChange}
        />
      </div>
    </Card>
  );
}
