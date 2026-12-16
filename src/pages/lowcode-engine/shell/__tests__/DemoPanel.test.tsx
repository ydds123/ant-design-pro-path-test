import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { __resetStoreForTest, getState } from '../../engine/store';

jest.mock('@umijs/max', () => ({
  useNavigate: () => jest.fn(),
}));

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let DemoPanel: typeof import('../DemoPanel').default;

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
  DemoPanel = jest.requireActual<{
    default: typeof DemoPanel;
  }>('../DemoPanel').default;
});

beforeEach(() => {
  __resetStoreForTest();
});

const NEW_OPS: Array<[string, string]> = [
  ['submitRecord', '提交审批'],
  ['approveTask', '同意'],
  ['backTask', '退回'],
  ['withdrawInstance', '撤回'],
  ['terminateTask', '终止'],
  ['listTodo', '读取待办'],
  ['getWorkflowDetail', '读取审批记录'],
  ['getApprovalForm', '读取审批表单'],
];

function openDemoPanel(): void {
  render(
    <App>
      <DemoPanel />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: '演示控制' }));
}

describe('演示控制面板（P07）', () => {
  it('身份切换下拉包含孙七', async () => {
    openDemoPanel();

    const identity = await screen.findByRole('combobox', {
      name: '当前演示身份',
    });
    fireEvent.mouseDown(identity);
    expect(
      await screen.findByText('孙七 · 信息部 · 业务用户（全部数据）'),
    ).toBeTruthy();
  });

  it('失败注入下拉包含 8 个流程新操作，且可按中文标签搜索', async () => {
    openDemoPanel();

    const opInput = await screen.findByRole('combobox', { name: '操作' });
    fireEvent.mouseDown(opInput);

    for (const [, label] of NEW_OPS) {
      fireEvent.change(opInput, { target: { value: label } });
      await waitFor(() => {
        expect(screen.getByText(label)).toBeTruthy();
      });
    }
  });

  it('失败注入「操作」输入「审批」能搜到对应操作（FX6 第 6 节）', async () => {
    openDemoPanel();

    const opInput = await screen.findByRole('combobox', { name: '操作' });
    fireEvent.mouseDown(opInput);
    fireEvent.change(opInput, { target: { value: '审批' } });

    expect(await screen.findByText('提交审批')).toBeTruthy();
    expect(screen.getByText('读取审批记录')).toBeTruthy();
    expect(screen.getByText('读取审批表单')).toBeTruthy();
    expect(screen.queryByText('撤回')).toBeNull();
  });

  it('可通过失败注入下拉为流程操作添加一次性规则', async () => {
    openDemoPanel();

    const opInput = await screen.findByRole('combobox', { name: '操作' });
    fireEvent.mouseDown(opInput);
    fireEvent.change(opInput, { target: { value: '提交审批' } });
    fireEvent.click(await screen.findByText('提交审批'));

    const messageInput = await screen.findByLabelText('提示文字');
    fireEvent.change(messageInput, { target: { value: '模拟提交失败' } });
    fireEvent.click(screen.getByRole('button', { name: '添加失败注入' }));

    await waitFor(() => {
      const faults = getState().demo.faults;
      expect(faults).toHaveLength(1);
      expect(faults[0]).toMatchObject({
        op: 'submitRecord',
        mode: 'fail',
        message: '模拟提交失败',
        once: true,
      });
    });
  });
});
