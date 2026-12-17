import { render, screen } from '@testing-library/react';
import React from 'react';
import WorkflowDocCard from '../WorkflowDocCard';

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
});

const MODEL = { title: 'W11 测试隐患', fields: [] };

describe('FX12 APP 审批卡片待生效标签', () => {
  it('pendingOperationKey=terminate 显示「申请终止中」', () => {
    render(
      <WorkflowDocCard
        model={MODEL}
        currentNodeName="终止审批"
        status={{ optionId: 'hs-pending', label: '待确认', color: 'warning' }}
        pendingOperationKey="terminate"
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getByText('申请终止中')).toBeTruthy();
  });

  it('pendingOperationKey=transfer 显示「申请转办中」，null 不显示待生效标签', () => {
    const { unmount } = render(
      <WorkflowDocCard
        model={MODEL}
        currentNodeName="转办审批"
        status={null}
        pendingOperationKey="transfer"
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getByText('申请转办中')).toBeTruthy();
    unmount();
    render(
      <WorkflowDocCard
        model={MODEL}
        currentNodeName="部门负责人审批"
        status={null}
        pendingOperationKey={null}
        onOpen={jest.fn()}
      />,
    );
    expect(screen.queryByText('申请终止中')).toBeNull();
    expect(screen.queryByText('申请转办中')).toBeNull();
  });
});
