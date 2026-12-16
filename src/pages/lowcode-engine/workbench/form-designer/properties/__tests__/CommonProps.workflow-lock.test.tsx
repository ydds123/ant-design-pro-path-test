import { fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import type { ConfigSnapshot, TextField } from '../../../../engine/types';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
type CommonPropsComponent = typeof import('../CommonProps').default;
type WorkbenchContextModule = typeof import('../../../WorkbenchContext');
type SeedModule = typeof import('../../../../engine/seed');
let CommonProps: CommonPropsComponent;
let WorkbenchProvider: WorkbenchContextModule['WorkbenchProvider'];
let createSeedState: SeedModule['createSeedState'];

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  CommonProps = jest.requireActual<{ default: CommonPropsComponent }>(
    '../CommonProps',
  ).default;
  WorkbenchProvider = jest.requireActual<WorkbenchContextModule>(
    '../../../WorkbenchContext',
  ).WorkbenchProvider;
  createSeedState = jest.requireActual<SeedModule>(
    '../../../../engine/seed',
  ).createSeedState;
});

function fieldOf(name: string): TextField {
  return {
    id: 'fld-test-text',
    type: 'text',
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: true,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-10 10:00:00',
    binding: { kind: 'column', column: 'f_col', columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function snapshotWithApproval(involveApproval: boolean): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return {
    ...snapshot,
    menu: { ...snapshot.menu, involveApproval },
  };
}

function renderField(
  involveApproval: boolean,
  gotoTab: (tab: 'menu' | 'form' | 'list' | 'workflow') => void,
) {
  const snapshot = snapshotWithApproval(involveApproval);
  return render(
    <App>
      <WorkbenchProvider
        mode="edit"
        ledger={null}
        snapshot={snapshot}
        draftRev={1}
        gotoTab={gotoTab}
        onFirstSave={jest.fn()}
        onLedgerChange={jest.fn()}
        getCurrentTab={() => 'form'}
      >
        <CommonProps field={fieldOf('检修设备')} onUpdateField={jest.fn()} />
      </WorkbenchProvider>
    </App>,
  );
}

describe('表单字段「必填」随是否涉及审批置灰（Q02 规格第 6 节）', () => {
  it('涉及审批时：必填开关禁用，显示提示与「去流程配置」链接，原值保留', () => {
    const gotoTab = jest.fn();
    renderField(true, gotoTab);
    const requiredSwitch = screen.getByRole('switch', {
      name: '必填',
    }) as HTMLButtonElement;
    expect(requiredSwitch.disabled).toBe(true);
    expect(requiredSwitch.getAttribute('aria-checked')).toBe('true');
    expect(
      screen.getByText('由流程配置：开始节点和各审批节点的表单内容'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '去流程配置' }));
    expect(gotoTab).toHaveBeenCalledWith('workflow');
  });

  it('不涉及审批时：必填开关可用，不显示流程配置提示', () => {
    renderField(false, jest.fn());
    const requiredSwitch = screen.getByRole('switch', {
      name: '必填',
    }) as HTMLButtonElement;
    expect(requiredSwitch.disabled).toBe(false);
    expect(
      screen.queryByText('由流程配置：开始节点和各审批节点的表单内容'),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: '去流程配置' })).toBeNull();
  });
});
