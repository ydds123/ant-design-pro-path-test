import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

let NodeLibrary: typeof import('../NodeLibrary').default;
let NODE_LIBRARY_WIDTH: number;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  const mod =
    jest.requireActual<typeof import('../NodeLibrary')>('../NodeLibrary');
  NodeLibrary = mod.default;
  NODE_LIBRARY_WIDTH = mod.NODE_LIBRARY_WIDTH;
});

describe('UX8 节点工具栏：竖向排列 + 图标名称', () => {
  it('四个节点按竖向排列显示图标和名称，宽度不超过 96px', () => {
    const onCreate = jest.fn();
    render(<NodeLibrary hasStart={false} onCreate={onCreate} />);
    const toolbar = screen.getByRole('toolbar', { name: '流程组件库' });
    expect(toolbar.style.width).toBe(`${NODE_LIBRARY_WIDTH}px`);
    expect(NODE_LIBRARY_WIDTH).toBeLessThanOrEqual(96);
    expect(
      toolbar.style.flexDirection === '' ||
        toolbar.style.flexDirection === 'column',
    ).toBe(true);
    const group = toolbar.firstElementChild as HTMLElement | null;
    expect(group?.style.flexDirection).toBe('column');

    const labels = ['开始', '审批', '条件', '结束'];
    for (const label of labels) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    const buttons = [
      screen.getByRole('button', { name: '开始节点' }),
      screen.getByRole('button', { name: '审批节点' }),
      screen.getByRole('button', { name: '条件节点' }),
      screen.getByRole('button', { name: '结束节点' }),
    ];
    for (const button of buttons) {
      expect(button.getAttribute('draggable')).toBe('true');
    }
    fireEvent.click(buttons[1], { detail: 1 });
    expect(onCreate).toHaveBeenCalledWith('approval', expect.anything());
  });

  it('已有开始节点时开始按钮禁用并保留拖拽/点击行为不变', () => {
    const onCreate = jest.fn();
    render(<NodeLibrary hasStart onCreate={onCreate} />);
    const startButton = screen.getByRole('button', { name: '开始节点' });
    expect((startButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(startButton);
    expect(onCreate).not.toHaveBeenCalled();
  });
});
