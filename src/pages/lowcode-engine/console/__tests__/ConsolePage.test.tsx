import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../engine/service';
import { __resetStoreForTest } from '../../engine/store';

jest.mock('@umijs/max', () => ({
  useNavigate: () => jest.fn(),
}));

let ConsolePage: typeof import('../index').default;

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
  ConsolePage = jest.requireActual<{
    default: typeof ConsolePage;
  }>('../index').default;
});

beforeEach(() => {
  __resetStoreForTest();
});

const WAIT = { timeout: 8000 };

async function renderConsole() {
  render(
    <App>
      <ConsolePage />
    </App>,
  );
  await screen.findByText('巡检点台账', {}, WAIT);
}

function rowOfName(name: string): HTMLElement {
  const cell = screen.getByText(name);
  const row = cell.closest('tr');
  if (!row) {
    throw new Error(`未找到行：${name}`);
  }
  return row;
}

describe('控制台列表（UX5）', () => {
  it('显示「功能类型」「状态」两列，并按契约取值展示', async () => {
    await renderConsole();

    expect(screen.getAllByText('功能类型').length).toBeGreaterThan(0);
    expect(screen.getAllByText('状态').length).toBeGreaterThan(0);

    const inspectRow = rowOfName('巡检点台账');
    expect(within(inspectRow).getByText('台账')).toBeTruthy();
    expect(within(inspectRow).getByText('正常')).toBeTruthy();

    const repairRow = rowOfName('设备检修申请');
    expect(within(repairRow).getByText('台账+审批流')).toBeTruthy();
    expect(within(repairRow).getByText('正常')).toBeTruthy();
  });

  it('停用 / 启用二选一显示，停用前弹出确认框；删除只在停用后出现', async () => {
    await renderConsole();

    const initialRow = rowOfName('巡检点台账');
    expect(
      within(initialRow).getByRole('button', { name: /停\s*用/ }),
    ).toBeTruthy();
    expect(
      within(initialRow).queryByRole('button', { name: /启\s*用/ }),
    ).toBeNull();
    expect(
      within(initialRow).queryByRole('button', { name: /删\s*除/ }),
    ).toBeNull();

    fireEvent.click(
      within(initialRow).getByRole('button', { name: /停\s*用/ }),
    );
    const confirmText = await screen.findByText(
      '停用后 Web、APP 菜单将隐藏，记录保留，可重新启用',
      {},
      WAIT,
    );
    expect(confirmText).toBeTruthy();
    const popup =
      confirmText.closest('.ant-popconfirm') ??
      confirmText.closest('.ant-popover');
    if (!popup) {
      throw new Error('未找到停用确认框');
    }
    fireEvent.click(
      within(popup as HTMLElement).getByRole('button', { name: /停\s*用/ }),
    );

    await waitFor(() => {
      const disabledRow = rowOfName('巡检点台账');
      expect(
        within(disabledRow).getByRole('button', { name: /启\s*用/ }),
      ).toBeTruthy();
      expect(
        within(disabledRow).getByRole('button', { name: /删\s*除/ }),
      ).toBeTruthy();
      expect(
        within(disabledRow).queryByRole('button', { name: /停\s*用/ }),
      ).toBeNull();
      expect(within(disabledRow).getByText('停用')).toBeTruthy();
    }, WAIT);

    const otherRow = rowOfName('设备检修申请');
    expect(
      within(otherRow).queryByRole('button', { name: /删\s*除/ }),
    ).toBeNull();

    const disabledRow = rowOfName('巡检点台账');
    fireEvent.click(
      within(disabledRow).getByRole('button', { name: /启\s*用/ }),
    );
    const enableConfirm = await screen.findByText(
      '启用后 Web、APP 菜单将恢复显示',
      {},
      WAIT,
    );
    expect(enableConfirm).toBeTruthy();
    const enablePopup =
      enableConfirm.closest('.ant-popconfirm') ??
      enableConfirm.closest('.ant-popover');
    if (!enablePopup) {
      throw new Error('未找到启用确认框');
    }
    fireEvent.click(
      within(enablePopup as HTMLElement).getByRole('button', {
        name: /启\s*用/,
      }),
    );

    await waitFor(() => {
      const activeRow = rowOfName('巡检点台账');
      expect(
        within(activeRow).getByRole('button', { name: /停\s*用/ }),
      ).toBeTruthy();
      expect(
        within(activeRow).queryByRole('button', { name: /删\s*除/ }),
      ).toBeNull();
      expect(within(activeRow).getByText('正常')).toBeTruthy();
    }, WAIT);
  });

  it('删除需在 Modal 二次确认后才执行；取消不删除', async () => {
    await ledgerService.setLedgerStatus({
      ledgerId: 'L1',
      status: 'disabled',
    });
    await renderConsole();

    const disabledRow = rowOfName('巡检点台账');
    fireEvent.click(
      within(disabledRow).getByRole('button', { name: /删\s*除/ }),
    );

    const dialog = await screen.findByRole('dialog', {}, WAIT);
    expect(within(dialog).getByText('删除台账')).toBeTruthy();
    expect(
      within(dialog).getByText(
        '删除后不可恢复，菜单将被注销，已有记录不再可见',
      ),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole('button', { name: /删\s*除/ }),
    ).toBeTruthy();

    // 只是弹出二次确认，尚未删除
    expect(screen.getByText('巡检点台账')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /取\s*消/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    }, WAIT);
    expect(screen.getByText('巡检点台账')).toBeTruthy();

    const rowAgain = rowOfName('巡检点台账');
    fireEvent.click(within(rowAgain).getByRole('button', { name: /删\s*除/ }));
    const dialogAgain = await screen.findByRole('dialog', {}, WAIT);
    fireEvent.click(
      within(dialogAgain).getByRole('button', { name: /删\s*除/ }),
    );

    await waitFor(() => {
      expect(screen.queryByText('巡检点台账')).toBeNull();
    }, WAIT);
    const tree = await ledgerService.listConsoleTree({});
    const found = tree.some((row) => row.ledgerId === 'L1');
    expect(found).toBe(false);
  });
});
