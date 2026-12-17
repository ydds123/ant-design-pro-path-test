import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import type { WorkflowConfig } from '../../../../engine/types';
import type { FlowCanvasHandle, FlowCanvasProps } from '../FlowCanvas';

function cloneWorkflow(workflow: WorkflowConfig): WorkflowConfig {
  return JSON.parse(JSON.stringify(workflow)) as WorkflowConfig;
}

/**
 * 测试用 FlowCanvas 替身：模拟编辑模式下的撤销/重做栈（节点坐标可见），
 * 让工具栏与「一键整理可撤销」可以在不启动 bpmn-js 的情况下测试。
 */
const MockFlowCanvas = forwardRef<FlowCanvasHandle, FlowCanvasProps>(
  function MockFlowCanvas(props, ref) {
    const undoStack = useRef<WorkflowConfig[]>([]);
    const redoStack = useRef<WorkflowConfig[]>([]);
    const [fitWidthCalls, setFitWidthCalls] = useState(0);
    const emitHistory = () => {
      props.onHistoryChange?.({
        canUndo: undoStack.current.length > 0,
        canRedo: redoStack.current.length > 0,
        zoom: 1,
      });
    };
    useImperativeHandle(ref, () => ({
      fitViewport: () => undefined,
      fitViewportWidth: () => setFitWidthCalls((count) => count + 1),
      resetView: () => undefined,
      zoomIn: () => undefined,
      zoomOut: () => undefined,
      undo: () => {
        const previous = undoStack.current.pop();
        if (!previous) {
          return;
        }
        redoStack.current.push(cloneWorkflow(props.workflow));
        props.onChange?.(previous);
        emitHistory();
      },
      redo: () => {
        const next = redoStack.current.pop();
        if (!next) {
          return;
        }
        undoStack.current.push(cloneWorkflow(props.workflow));
        props.onChange?.(next);
        emitHistory();
      },
      startCreate: () => undefined,
      locate: () => undefined,
      renameNode: () => false,
      applyPatch: () => undefined,
      applyLayout: (next: WorkflowConfig) => {
        undoStack.current.push(cloneWorkflow(props.workflow));
        redoStack.current.length = 0;
        props.onChange?.(next);
        emitHistory();
      },
      toggleLasso: () => undefined,
    }));
    return (
      <div
        data-testid="mock-flow-canvas"
        data-fit-width={String(Boolean(props.fitWidth))}
        data-fit-width-calls={fitWidthCalls}
      >
        {props.workflow.nodes
          .map((node) => `${node.id}:${node.position.x},${node.position.y}`)
          .join('|')}
      </div>
    );
  },
);

export default MockFlowCanvas;
