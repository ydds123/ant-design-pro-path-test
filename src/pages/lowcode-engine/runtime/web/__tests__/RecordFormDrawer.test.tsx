import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { RuntimeMeta } from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let RecordFormDrawer: typeof import('../RecordFormDrawer').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  RecordFormDrawer = jest.requireActual<{
    default: typeof RecordFormDrawer;
  }>('../RecordFormDrawer').default;
});

const CTX = { users: [], depts: [], currentVersion: 2 };
const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

let meta: RuntimeMeta;

beforeEach(async () => {
  __resetStoreForTest();
  meta = await ledgerService.getRuntimeMeta('LDG0001', 'web');
});

describe('新增抽屉的校验定位（R2-C R-16、R-17、R-18）', () => {
  it('校验失败时提示错误数量，并把焦点移到第一个错误字段', async () => {
    render(
      <App>
        <RecordFormDrawer
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    fireEvent.click(screen.getByRole('button', { name: buttonName('保存') }));

    // 顶部汇总 + message 都提示错误数量。
    const hints = await screen.findAllByText(/未通过校验/);
    expect(hints.length).toBeGreaterThan(0);

    // 出错字段标 aria-invalid，且焦点落在该字段的控件上。
    await waitFor(() => {
      expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull();
      const active = document.activeElement as HTMLElement | null;
      expect(active?.closest('[data-field-id]')).not.toBeNull();
    });
  });

  it('关闭时若无未保存输入，直接关闭', async () => {
    const onCancel = jest.fn();
    render(
      <App>
        <RecordFormDrawer
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={onCancel}
          onSaved={jest.fn()}
        />
      </App>,
    );
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('关闭时若有未保存输入，先确认再放弃（R-18）', async () => {
    const onCancel = jest.fn();
    render(
      <App>
        <RecordFormDrawer
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={onCancel}
          onSaved={jest.fn()}
        />
      </App>,
    );
    // label 与控件关联后可以直接按名称取到输入框。
    const input = screen.getByLabelText('巡检点名称') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '空压机A' } });
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    // antd 确认框的标题会渲染到两处（标题 + 说明），用 findAllByText。
    expect(
      (await screen.findAllByText('表单尚未保存，是否放弃本次输入？')).length,
    ).toBeGreaterThan(0);
    expect(onCancel).not.toHaveBeenCalled();
  });
});
