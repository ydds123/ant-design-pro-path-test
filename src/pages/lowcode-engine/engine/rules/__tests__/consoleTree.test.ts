import { ledgerService } from '../../service';
import type { ConsoleRow } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { ConfigSnapshot, LedgerFunction } from '../../types';

function flatten(rows: ConsoleRow[]): ConsoleRow[] {
  return rows.flatMap((row) => [row, ...flatten(row.children ?? [])]);
}

function findByName(rows: ConsoleRow[], name: string): ConsoleRow | undefined {
  return flatten(rows).find((row) => row.name === name);
}

function findByMenuId(
  rows: ConsoleRow[],
  menuId: string,
): ConsoleRow | undefined {
  return flatten(rows).find((row) => row.menuId === menuId);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function draftSnapshot(
  base: LedgerFunction,
  name: string,
  webParentId: string,
): ConfigSnapshot {
  const snapshot = clone(base.draft as ConfigSnapshot);
  snapshot.menu = { ...snapshot.menu, name, webParentId };
  return snapshot;
}

describe('控制台树表规则（PRD 3.1）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('1. 排除按钮行；停用的报警管理及其下级仍在树中，但没有新增', async () => {
    const rows = await ledgerService.listConsoleTree({});
    const all = flatten(rows);
    const menuById = new Map(
      getState().platform.menus.map((menu) => [menu.id, menu]),
    );

    expect(
      all.every(
        (row) => !row.menuId || menuById.get(row.menuId)?.kind !== 'button',
      ),
    ).toBe(true);
    expect(all.some((row) => row.name === '新增作业票')).toBe(false);

    const alarm = findByName(rows, '报警管理');
    const alarmRecord = findByName(rows, '报警记录');
    expect(alarm).toBeDefined();
    expect(alarmRecord).toBeDefined();
    expect(alarm?.ops).not.toContain('add');
    expect(alarmRecord?.ops).not.toContain('add');
  });

  it('2. 巡检点台账行按正式版本展示，张三可新增、编辑、看版本说明', async () => {
    const rows = await ledgerService.listConsoleTree({});
    const row = findByMenuId(rows, 'w-inspect-ledger');

    expect(row).toMatchObject({
      editable: true,
      terminalsLabel: 'Web＋APP',
      currentVersionLabel: 'V2',
      updatedAtLabel: '2026-11-25 16:05',
      ops: ['add', 'edit', 'versionNotes'],
      isDraftOnly: false,
    });
  });

  it('3. 设备完整性下最后一个子行是未首发草稿「设备点检」', async () => {
    const rows = await ledgerService.listConsoleTree({});
    const equipment = findByName(rows, '设备完整性');
    expect(equipment).toBeDefined();

    const descendants = flatten(equipment?.children ?? []);
    const last = descendants[descendants.length - 1];
    expect(last).toMatchObject({
      key: 'draft:L2',
      name: '设备点检',
      editable: true,
      terminalsLabel: 'Web',
      currentVersionLabel: '—',
      updatedAtLabel: '2026-12-05 14:20',
      ops: ['edit'],
      isDraftOnly: true,
    });
  });

  it('4. 同一上级的两个草稿按 createdAt 升序排在同级正式菜单之后', async () => {
    updateState((state) => {
      const base = state.ledgers.find((ledger) => ledger.id === 'L2');
      if (!base) {
        throw new Error('缺少种子台账 L2');
      }
      state.ledgers.push(
        {
          ...clone(base),
          id: 'L4',
          code: 'LDG0004',
          createdAt: '2026-12-06 09:00:00',
          draftSavedAt: '2026-12-06 09:20:00',
          draft: draftSnapshot(base, '后建草稿', 'w-inspect'),
        },
        {
          ...clone(base),
          id: 'L5',
          code: 'LDG0005',
          createdAt: '2026-12-05 08:00:00',
          draftSavedAt: '2026-12-05 08:20:00',
          draft: draftSnapshot(base, '先建草稿', 'w-inspect'),
        },
      );
    });

    const rows = await ledgerService.listConsoleTree({});
    const inspect = findByName(rows, '智能巡检');
    const names = (inspect?.children ?? []).map((row) => row.name);

    expect(names).toEqual([
      '巡检任务管理',
      '巡检点台账',
      '先建草稿',
      '后建草稿',
    ]);
  });

  it('5. 已发布台账的支持端取正式版，不看草稿', async () => {
    updateState((state) => {
      const ledger = state.ledgers.find((item) => item.id === 'L1');
      if (!ledger) {
        throw new Error('缺少种子台账 L1');
      }
      const draft = clone(ledger.versions[1].snapshot);
      draft.menu.supportApp = false;
      ledger.draft = draft;
      ledger.draftSavedAt = '2026-12-10 10:00:00';
    });

    const rows = await ledgerService.listConsoleTree({});
    expect(findByMenuId(rows, 'w-inspect-ledger')?.terminalsLabel).toBe(
      'Web＋APP',
    );
  });

  it('6. 名称包含匹配、首尾空白、类型/支持端组合与无结果', async () => {
    const hit = await ledgerService.listConsoleTree({ name: '点检' });
    expect(flatten(hit).map((row) => row.name)).toEqual([
      '设备完整性',
      '设备管理',
      '设备点检',
    ]);

    const trimmed = await ledgerService.listConsoleTree({ name: ' 点检 ' });
    expect(trimmed).toEqual(hit);

    const combo = await ledgerService.listConsoleTree({
      editable: 'readonly',
      terminals: 'web+app',
    });
    const comboRows = flatten(combo);
    expect(comboRows.length).toBeGreaterThan(0);
    expect(comboRows.every((row) => row.editable === false)).toBe(true);
    expect(comboRows.every((row) => row.terminalsLabel === 'Web＋APP')).toBe(
      true,
    );
    expect(comboRows.map((row) => row.name)).toEqual(
      expect.arrayContaining([
        '作业安全',
        '作业许可管理',
        '智能巡检',
        '巡检任务管理',
        '设备完整性',
        '隐患排查治理',
        '隐患排查计划',
      ]),
    );

    expect(await ledgerService.listConsoleTree({ name: '不存在' })).toEqual([]);
  });

  it('7. 赵六只有版本说明；王五无编辑权限时 checkConsoleOp 抛 FORBIDDEN', async () => {
    await ledgerService.demoSwitchUser('u-zhaoliu');
    const rows = await ledgerService.listConsoleTree({});
    expect(findByMenuId(rows, 'w-inspect-ledger')?.ops).toEqual([
      'versionNotes',
    ]);
    const all = flatten(rows);
    expect(all.some((row) => row.ops.includes('add'))).toBe(false);
    expect(all.some((row) => row.ops.includes('edit'))).toBe(false);

    await ledgerService.demoSwitchUser('u-wangwu');
    await expect(
      ledgerService.checkConsoleOp({
        rowKey: 'w-inspect-ledger',
        op: 'edit',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权执行此操作，请核对角色授权',
    });
  });

  it('8. checkConsoleOp 对不存在的 rowKey 抛 NOT_FOUND', async () => {
    await expect(
      ledgerService.checkConsoleOp({ rowKey: 'not-exists', op: 'edit' }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: '该菜单已删除，请重新选择上级或台账',
    });
  });

  it('9. 发布历史按发布时间倒序，同刻按版本号数值倒序', async () => {
    const first = await ledgerService.listPublishHistory('L1');
    expect(first.map((version) => version.version)).toEqual([2, 1]);

    updateState((state) => {
      const ledger = state.ledgers.find((item) => item.id === 'L1');
      if (!ledger) {
        throw new Error('缺少种子台账 L1');
      }
      const publishedV2 = ledger.versions.find(
        (version) => version.version === 2,
      );
      if (!publishedV2) {
        throw new Error('缺少 L1 的 V2');
      }
      ledger.versions.push({
        ...clone(publishedV2),
        version: 3,
        note: '与 V2 同一时刻发布',
      });
    });

    const next = await ledgerService.listPublishHistory('L1');
    expect(next.map((version) => version.version)).toEqual([3, 2, 1]);
  });

  it('4.4 失败注入 mode=fail 映射为 NOT_FOUND，并保留规则提示文字', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-console-op',
        op: 'checkConsoleOp',
        mode: 'fail',
        message: '菜单位置已变更，请在最新菜单树中重新选择',
        once: true,
      },
    ]);

    await expect(
      ledgerService.checkConsoleOp({
        rowKey: 'w-inspect-ledger',
        op: 'edit',
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: '菜单位置已变更，请在最新菜单树中重新选择',
    });
  });
});
