import { ledgerService } from '../../engine/service';
import type { ConsoleRow } from '../../engine/serviceContract';
import { __resetStoreForTest, getState } from '../../engine/store';

function flatten(rows: ConsoleRow[]): ConsoleRow[] {
  return rows.flatMap((row) => [row, ...flatten(row.children ?? [])]);
}

function rowOf(rows: ConsoleRow[], ledgerId: string): ConsoleRow | undefined {
  return flatten(rows).find((row) => row.ledgerId === ledgerId);
}

describe('控制台启用停用与删除（UX5）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('停用后 Web、APP 菜单都隐藏该台账，重新启用后恢复', async () => {
    const webBefore = await ledgerService.listVisibleMenus('web');
    const appBefore = await ledgerService.listVisibleMenus('app');
    expect(webBefore.some((menu) => menu.id === 'w-inspect-ledger')).toBe(true);
    expect(appBefore.some((menu) => menu.id === 'a-inspect-ledger')).toBe(true);

    const disabled = await ledgerService.setLedgerStatus({
      ledgerId: 'L1',
      status: 'disabled',
    });
    expect(disabled.status).toBe('disabled');

    const webAfter = await ledgerService.listVisibleMenus('web');
    const appAfter = await ledgerService.listVisibleMenus('app');
    expect(webAfter.some((menu) => menu.id === 'w-inspect-ledger')).toBe(false);
    expect(appAfter.some((menu) => menu.id === 'a-inspect-ledger')).toBe(false);

    const tree = await ledgerService.listConsoleTree({});
    expect(rowOf(tree, 'L1')?.status).toBe('disabled');

    const enabled = await ledgerService.setLedgerStatus({
      ledgerId: 'L1',
      status: 'active',
    });
    expect(enabled.status).toBe('active');

    const webRestored = await ledgerService.listVisibleMenus('web');
    const appRestored = await ledgerService.listVisibleMenus('app');
    expect(webRestored.some((menu) => menu.id === 'w-inspect-ledger')).toBe(
      true,
    );
    expect(appRestored.some((menu) => menu.id === 'a-inspect-ledger')).toBe(
      true,
    );
    expect(rowOf(await ledgerService.listConsoleTree({}), 'L1')?.status).toBe(
      'active',
    );
  });

  it('未停用直接删除报 CONFLICT「请先停用后再删除」且不写 deletedAt', async () => {
    await expect(ledgerService.deleteLedger('L1')).rejects.toMatchObject({
      code: 'CONFLICT',
      message: '请先停用后再删除',
    });
    const ledger = getState().ledgers.find((item) => item.id === 'L1');
    expect(ledger?.deletedAt).toBeNull();
    expect(ledger?.status).toBe('active');
  });

  it('先停用再删除：写 deletedAt 并注销已注册菜单，控制台不再返回该台账', async () => {
    const recordCount = getState().records.filter(
      (record) => record.ledgerId === 'L1',
    ).length;

    await ledgerService.setLedgerStatus({
      ledgerId: 'L1',
      status: 'disabled',
    });
    await ledgerService.deleteLedger('L1');

    const state = getState();
    const ledger = state.ledgers.find((item) => item.id === 'L1');
    expect(ledger?.deletedAt).toBeTruthy();
    expect(ledger?.status).toBe('disabled');
    // 逻辑删除：记录保留在数据里
    expect(
      state.records.filter((record) => record.ledgerId === 'L1').length,
    ).toBe(recordCount);
    // 已注册的两端菜单及其按钮权限项被注销
    expect(
      state.platform.menus.some((menu) => menu.id === 'w-inspect-ledger'),
    ).toBe(false);
    expect(
      state.platform.menus.some((menu) => menu.id === 'a-inspect-ledger'),
    ).toBe(false);
    expect(
      state.platform.menus.some(
        (menu) =>
          menu.parentId === 'w-inspect-ledger' ||
          menu.parentId === 'a-inspect-ledger',
      ),
    ).toBe(false);

    const tree = await ledgerService.listConsoleTree({});
    expect(rowOf(tree, 'L1')).toBeUndefined();
    expect(
      rowOf(await ledgerService.listConsoleTree({ status: 'disabled' }), 'L1'),
    ).toBeUndefined();
    expect(
      (await ledgerService.listVisibleMenus('web')).some(
        (menu) => menu.id === 'w-inspect-ledger',
      ),
    ).toBe(false);
    expect(
      (await ledgerService.listVisibleMenus('app')).some(
        (menu) => menu.id === 'a-inspect-ledger',
      ),
    ).toBe(false);
  });

  it('未发布过的草稿台账停用再删除后也从控制台列表消失', async () => {
    expect(rowOf(await ledgerService.listConsoleTree({}), 'L2')?.key).toBe(
      'draft:L2',
    );
    await ledgerService.setLedgerStatus({
      ledgerId: 'L2',
      status: 'disabled',
    });
    expect(rowOf(await ledgerService.listConsoleTree({}), 'L2')?.status).toBe(
      'disabled',
    );
    await ledgerService.deleteLedger('L2');
    expect(
      rowOf(await ledgerService.listConsoleTree({}), 'L2'),
    ).toBeUndefined();
    expect(
      getState().ledgers.find((item) => item.id === 'L2')?.deletedAt,
    ).toBeTruthy();
  });

  it('两个新筛选条件生效：功能类型与状态', async () => {
    const workflowRows = flatten(
      await ledgerService.listConsoleTree({ functionType: 'ledgerWorkflow' }),
    );
    expect(workflowRows.some((row) => row.ledgerId === 'L4')).toBe(true);
    expect(workflowRows.some((row) => row.ledgerId === 'L1')).toBe(false);
    expect(
      workflowRows
        .filter((row) => row.functionType !== null)
        .every((row) => row.functionType === 'ledgerWorkflow'),
    ).toBe(true);

    const ledgerRows = flatten(
      await ledgerService.listConsoleTree({ functionType: 'ledger' }),
    );
    expect(ledgerRows.some((row) => row.ledgerId === 'L1')).toBe(true);
    expect(ledgerRows.some((row) => row.ledgerId === 'L4')).toBe(false);
    expect(
      ledgerRows
        .filter((row) => row.functionType !== null)
        .every((row) => row.functionType === 'ledger'),
    ).toBe(true);

    await ledgerService.setLedgerStatus({
      ledgerId: 'L1',
      status: 'disabled',
    });

    const disabledRows = flatten(
      await ledgerService.listConsoleTree({ status: 'disabled' }),
    );
    expect(disabledRows.some((row) => row.ledgerId === 'L1')).toBe(true);
    expect(disabledRows.some((row) => row.ledgerId === 'L4')).toBe(false);
    expect(
      disabledRows
        .filter((row) => row.status !== null)
        .every((row) => row.status === 'disabled'),
    ).toBe(true);

    const activeRows = flatten(
      await ledgerService.listConsoleTree({ status: 'active' }),
    );
    expect(activeRows.some((row) => row.ledgerId === 'L1')).toBe(false);
    expect(activeRows.some((row) => row.ledgerId === 'L4')).toBe(true);

    const combo = flatten(
      await ledgerService.listConsoleTree({
        functionType: 'ledger',
        status: 'disabled',
      }),
    );
    expect(combo.some((row) => row.ledgerId === 'L1')).toBe(true);
    expect(combo.some((row) => row.ledgerId === 'L4')).toBe(false);

    expect(
      await ledgerService.listConsoleTree({
        functionType: 'ledgerWorkflow',
        status: 'disabled',
      }),
    ).toEqual([]);
  });
});
