import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useRef, useState } from 'react';
import { autoLayoutWorkflow } from '../../../engine/rules/workflowLayout';
import { createSeedState } from '../../../engine/seed';
import WorkflowCanvas from '../WorkflowCanvas';

type WorkflowConfig = import('../../../engine/types').WorkflowConfig;
type FormConfig = import('../../../engine/types').FormConfig;
type FlowCanvasHandle =
  import('../../../shared/workflow/canvas/FlowCanvas').FlowCanvasHandle;
type CanvasHistoryState = import('../WorkflowCanvas').CanvasHistoryState;

jest.mock('../../../shared/workflow/canvas/FlowCanvas');

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
});

function seedSnapshot(): { workflow: WorkflowConfig; form: FormConfig } {
  const seed = createSeedState();
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return { workflow: snapshot.workflow, form: snapshot.form };
}

const SEED_SNAPSHOT = seedSnapshot();

function zeroedWorkflow(): WorkflowConfig {
  return {
    ...SEED_SNAPSHOT.workflow,
    nodes: SEED_SNAPSHOT.workflow.nodes.map((node) => ({
      ...node,
      position: { x: 0, y: 0 },
    })),
  };
}

function LayoutHarness() {
  const [workflow, setWorkflow] = useState<WorkflowConfig>(() =>
    zeroedWorkflow(),
  );
  const [layoutWorkflow] = useState<WorkflowConfig>(() => zeroedWorkflow());
  const [history, setHistory] = useState<CanvasHistoryState>({
    canUndo: false,
    canRedo: false,
    zoom: 1,
  });
  const [layouting, setLayouting] = useState(false);
  const canvasRef = useRef<FlowCanvasHandle | null>(null);
  return (
    <WorkflowCanvas
      workflow={workflow}
      form={SEED_SNAPSHOT.form}
      selectedTarget={null}
      nodeErrors={new Set()}
      edgeErrors={new Set()}
      history={history}
      layouting={layouting}
      canvasRef={canvasRef}
      onChange={setWorkflow}
      onSelectionChange={() => undefined}
      onHistoryChange={setHistory}
      onLayout={() => {
        if (layouting) {
          return;
        }
        setLayouting(true);
        void autoLayoutWorkflow(layoutWorkflow, SEED_SNAPSHOT.form).then(
          (laidOut) => {
            canvasRef.current?.applyLayout(laidOut);
            setLayouting(false);
          },
        );
      }}
    />
  );
}

describe('流程画布工具栏：一键整理可以撤销', () => {
  it('点一键整理后节点位置变化，点撤销恢复整理前的坐标', async () => {
    render(<LayoutHarness />);
    const before = screen.getByTestId('mock-flow-canvas').textContent;
    expect(before).toContain('wf-l4-dept:0,0');

    fireEvent.click(screen.getByRole('button', { name: '一键整理' }));
    await waitFor(() => {
      expect(screen.getByTestId('mock-flow-canvas').textContent).not.toBe(
        before,
      );
    });
    const after = screen.getByTestId('mock-flow-canvas').textContent;
    expect(after).not.toContain('wf-l4-dept:0,0');

    const undoButton = screen.getByRole('button', { name: '撤销' });
    await waitFor(() => {
      expect(undoButton.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(undoButton);
    await waitFor(() => {
      expect(screen.getByTestId('mock-flow-canvas').textContent).toBe(before);
    });
  });
});
