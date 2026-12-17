import { Card } from 'antd';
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

export interface WorkflowCanvasProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  selectedTarget: CanvasSelection | null;
  nodeErrors: ReadonlySet<ID>;
  edgeErrors: ReadonlySet<ID>;
  canvasRef: RefObject<FlowCanvasHandle | null>;
  onChange: (next: WorkflowConfig) => void;
  onSelectionChange: (selection: CanvasSelection | null) => void;
}

/** 中栏：bpmn-js 画布。 */
export default function WorkflowCanvas({
  workflow,
  form,
  selectedTarget,
  nodeErrors,
  edgeErrors,
  canvasRef,
  onChange,
  onSelectionChange,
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
        />
      </div>
    </Card>
  );
}
