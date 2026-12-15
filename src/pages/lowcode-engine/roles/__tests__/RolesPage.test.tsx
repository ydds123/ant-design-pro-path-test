import { render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { __resetStoreForTest } from '../../engine/store';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let RolesPage: typeof import('../index').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  RolesPage = jest.requireActual<{
    default: typeof RolesPage;
  }>('../index').default;
});

beforeEach(() => {
  __resetStoreForTest();
});

describe('角色授权页的流程按钮（P07）', () => {
  it('授权树显示提交、审批、审批记录三个流程按钮', async () => {
    render(
      <App>
        <RolesPage />
      </App>,
    );

    expect(await screen.findByText('设备检修申请-提交')).toBeTruthy();
    expect(screen.getByText('设备检修申请-审批')).toBeTruthy();
    expect(screen.getByText('设备检修申请-审批记录')).toBeTruthy();
  });
});
