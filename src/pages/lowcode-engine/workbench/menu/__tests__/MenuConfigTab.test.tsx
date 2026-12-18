import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { deepClone } from '../../../engine/clone';
import { createSeedState } from '../../../engine/seed';
import { ledgerService } from '../../../engine/service';
import type { ConfigSnapshot, LedgerFunction } from '../../../engine/types';
import { WorkbenchProvider } from '../../WorkbenchContext';
import MenuConfigTab from '../MenuConfigTab';

let MenuConfigTabComponent: typeof import('../MenuConfigTab').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  MenuConfigTabComponent = jest.requireActual<{
    default: typeof MenuConfigTabComponent;
  }>('../MenuConfigTab').default;
});

const seed = createSeedState();

function l4Snapshot(): { snapshot: ConfigSnapshot; ledger: LedgerFunction } {
  const ledger = seed.ledgers.find((item) => item.id === 'L4');
  if (!ledger) {
    throw new Error('种子缺少 L4');
  }
  const snapshot = deepClone(ledger.versions[0].snapshot);
  snapshot.menu.involveApproval = true;
  snapshot.workflow = {
    ...snapshot.workflow,
    statusSourceId: 'os-wf-status',
    actionStatus: {
      back: 'oi-wf-rejected',
      withdraw: 'oi-wf-withdrawn',
      terminate: 'oi-wf-terminated',
    },
    nodes: [],
    edges: [],
  };
  return { snapshot, ledger: deepClone(ledger) };
}

function renderTab(snapshot: ConfigSnapshot, ledger: LedgerFunction) {
  return render(
    <App>
      <WorkbenchProvider
        mode="edit"
        ledger={ledger}
        snapshot={snapshot}
        draftRev={ledger.draftRev}
        gotoTab={jest.fn()}
        onFirstSave={jest.fn()}
        onLedgerChange={jest.fn()}
        getCurrentTab={() => 'menu'}
      >
        <MenuConfigTabComponent inlineCreate={false} inlineWebParentId={null} />
      </WorkbenchProvider>
    </App>,
  );
}

describe('菜单配置：状态字典下方的三项动作状态（契约 v2.2）', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('状态字典下方显示退回/撤回/终止后状态；换字典后清空并有提示', async () => {
    jest
      .spyOn(ledgerService, 'listMenus')
      .mockResolvedValue(seed.platform.menus);
    jest
      .spyOn(ledgerService, 'listIcons')
      .mockResolvedValue(seed.platform.icons);
    jest
      .spyOn(ledgerService, 'listOptionSources')
      .mockResolvedValue(seed.platform.optionSources);
    const { snapshot, ledger } = l4Snapshot();
    renderTab(snapshot, ledger);

    expect(await screen.findByText('退回后状态')).toBeTruthy();
    expect(screen.getByText('撤回后状态')).toBeTruthy();
    expect(screen.getByText('终止后状态')).toBeTruthy();

    const statusSelect = await screen.findByRole('combobox', {
      name: '状态字典',
    });
    await waitFor(() => {
      expect((statusSelect as HTMLInputElement).disabled).toBe(false);
    });
    fireEvent.mouseDown(statusSelect);
    fireEvent.click(await screen.findByText('隐患状态'));

    expect(
      await screen.findByText('已清空 3 个不在新字典中的状态，请重新选择'),
    ).toBeTruthy();
    expect(await screen.findByText('退回、撤回、终止')).toBeTruthy();
  });
});
