import { fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { Dept, User } from '../../../engine/types';

let BackDialog: typeof import('../BackDialog').default;
let TerminateDialog: typeof import('../TerminateDialog').default;
let TransferDialog: typeof import('../TransferDialog').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  BackDialog = jest.requireActual<{
    default: typeof BackDialog;
  }>('../BackDialog').default;
  TerminateDialog = jest.requireActual<{
    default: typeof TerminateDialog;
  }>('../TerminateDialog').default;
  TransferDialog = jest.requireActual<{
    default: typeof TransferDialog;
  }>('../TransferDialog').default;
});

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

const USER: User = {
  id: 'u-sunqi',
  name: '孙七',
  deptId: 'd-it',
  roleIds: [],
  postIds: [],
  enabled: true,
};

const DEPT: Dept = {
  id: 'd-it',
  name: '信息部',
  parentId: null,
  order: 0,
  enabled: true,
  leaderId: null,
};

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([USER]);
  jest.spyOn(ledgerService, 'getCurrentUser').mockResolvedValue({
    user: USER,
    roles: [],
    dept: DEPT,
  });
});

describe('FX11 退回/终止/转办弹窗：原因必填与退回目标', () => {
  it('退回弹窗默认选中 defaultBackTargetId，原因为空时确定按钮禁用并提示', () => {
    const onCancel = jest.fn();
    render(
      <App>
        <BackDialog
          open
          taskId="wft-1"
          backTargets={[
            { nodeId: 'wf-start', nodeName: '发起人' },
            { nodeId: 'wf-dept', nodeName: '部门负责人审批' },
          ]}
          defaultTargetId="wf-dept"
          onCancel={onCancel}
          onDone={jest.fn()}
        />
      </App>,
    );

    expect(
      screen.getByRole('combobox').closest('.ant-select')?.textContent,
    ).toContain('部门负责人审批');
    const confirmButton = screen.getByRole('button', {
      name: buttonName('确认退回'),
    }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    expect(screen.getByText('请填写原因')).toBeTruthy();
    expect(screen.getByPlaceholderText('请输入原因')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('请输入原因'), {
      target: { value: '资料不完整' },
    });
    expect(confirmButton.disabled).toBe(false);
    expect(screen.queryByText('请填写原因')).toBeNull();
  });

  it('待生效目标节点退回目标固定为发起节点，不可修改', () => {
    render(
      <App>
        <BackDialog
          open
          taskId="wft-1"
          backTargets={[
            { nodeId: 'wf-start', nodeName: '发起人' },
            { nodeId: 'wf-dept', nodeName: '部门负责人审批' },
          ]}
          defaultTargetId="wf-dept"
          lockedTargetId="wf-dept"
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );
    expect(document.querySelector('.ant-select-disabled')).toBeTruthy();
    expect(
      screen.getByRole('combobox').closest('.ant-select')?.textContent,
    ).toContain('部门负责人审批');
  });

  it('申请终止弹窗：标题/按钮用「申请终止」，说明需审批通过后生效，原因为空禁用', () => {
    render(
      <App>
        <TerminateDialog
          open
          taskId="wft-1"
          effectAfter
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );
    expect(screen.getAllByText('申请终止').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('需审批通过后生效')).toBeTruthy();
    const actionButton = screen.getByRole('button', {
      name: buttonName('申请终止'),
    }) as HTMLButtonElement;
    expect(actionButton.disabled).toBe(true);
    expect(screen.getByText('请填写原因')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('请输入原因'), {
      target: { value: '设备已报废' },
    });
    expect(actionButton.disabled).toBe(false);
  });

  it('申请转办弹窗：标题/按钮用「申请转办」，说明需审批通过后生效，原因为空禁用', () => {
    render(
      <App>
        <TransferDialog
          open
          taskId="wft-1"
          effectAfter
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );
    expect(screen.getAllByText('申请转办').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('需审批通过后生效')).toBeTruthy();
    const actionButton = screen.getByRole('button', {
      name: buttonName('申请转办'),
    }) as HTMLButtonElement;
    expect(actionButton.disabled).toBe(true);
    expect(screen.getByText('请填写原因')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('请输入原因'), {
      target: { value: '请李四接手' },
    });
    expect(actionButton.disabled).toBe(false);
  });
});
