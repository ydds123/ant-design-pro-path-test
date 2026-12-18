import {
  ApartmentOutlined,
  BorderOutlined,
  RedoOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Button, Card, Tooltip } from 'antd';
import type { RefObject } from 'react';
import { useCallback } from 'react';
import type { FormConfig, ID, WorkflowConfig } from '../../engine/types';
import type { NodeFactoryContext } from '../../shared/workflow/canvas/convert';
import FlowCanvas, {
  type FlowCanvasHandle,
} from '../../shared/workflow/canvas/FlowCanvas';
import type { CanvasSelection } from '../../shared/workflow/canvas/types';
import { createDefaultNode } from './ops';
import './workflow.css';

export interface CanvasHistoryState {
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
}

export interface WorkflowCanvasProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  selectedTarget: CanvasSelection | null;
  nodeErrors: ReadonlySet<ID>;
  edgeErrors: ReadonlySet<ID>;
  history: CanvasHistoryState;
  layouting: boolean;
  canvasRef: RefObject<FlowCanvasHandle | null>;
  onChange: (next: WorkflowConfig) => void;
  onSelectionChange: (selection: CanvasSelection | null) => void;
  onHistoryChange: (state: CanvasHistoryState) => void;
  onLayout: () => void;
}

/** 中栏：画布工具栏（一键整理 / 撤销 / 重做）+ bpmn-js 画布。 */
export default function WorkflowCanvas({
  workflow,
  form,
  selectedTarget,
  nodeErrors,
  edgeErrors,
  history,
  layouting,
  canvasRef,
  onChange,
  onSelectionChange,
  onHistoryChange,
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
      <div className="lc-wf-canvas-stage">
        <div
          className="lc-wf-canvas-toolbar"
          role="toolbar"
          aria-label="流程画布工具栏"
        >
          <Tooltip title="框选多个节点">
            <Button
              type="text"
              size="small"
              aria-label="框选多个节点"
              icon={<BorderOutlined />}
              onClick={() => canvasRef.current?.toggleLasso()}
            />
          </Tooltip>
          <span className="lc-wf-toolbar-divider" />
          <Tooltip title="一键整理">
            <Button
              type="text"
              size="small"
              aria-label="一键整理"
              loading={layouting}
              icon={<ApartmentOutlined />}
              onClick={onLayout}
            />
          </Tooltip>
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
        </div>
        <FlowCanvas
          ref={canvasRef}
          mode="edit"
          workflow={workflow}
          form={form}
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
