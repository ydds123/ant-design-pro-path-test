import { ledgerService } from '../service';
import { __resetStoreForTest, getState, updateState } from '../store';
import type { FaultRule } from '../types';

function fault(op: string, mode: FaultRule['mode'] = 'fail'): FaultRule {
  return {
    id: `fault-${op}-${mode}`,
    op,
    mode,
    message: `模拟 ${op} ${mode}`,
    once: true,
  };
}

function query() {
  return {
    ledgerId: 'L1',
    terminal: 'web' as const,
    category: 'all',
    filters: {},
    sort: { refKey: 'sys:updateTime', order: 'desc' as const },
    page: 1,
    pageSize: 50,
  };
}

function createValues() {
  return {
    'fld-l1-name': '注入测试巡检点',
    'fld-l1-area': [
      { sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' },
    ],
    'fld-l1-cycle': [
      { sourceId: 'src-cycle', id: 'oi-cycle-day', label: '每日' },
    ],
    'fld-l1-start': '2026-12-10',
  };
}

function activeRecordCount(): number {
  return getState().records.filter((item) => !item.deleted).length;
}

beforeEach(() => {
  __resetStoreForTest();
  updateState((draft) => {
    draft.demo.currentUserId = 'u-zhangsan';
  });
});

describe('运行端读取方法都经过失败注入（FX1 自动验收 1）', () => {
  it('getRuntimeMeta 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('getRuntimeMeta')]);
    await expect(
      ledgerService.getRuntimeMeta('LDG0001', 'web'),
    ).rejects.toMatchObject({ code: 'FAILED' });
  });

  it('queryRecords 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('queryRecords')]);
    await expect(ledgerService.queryRecords(query())).rejects.toMatchObject({
      code: 'FAILED',
    });
  });

  it('getCategoryCounts 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('getCategoryCounts')]);
    await expect(
      ledgerService.getCategoryCounts({ ledgerId: 'L1', terminal: 'web' }),
    ).rejects.toMatchObject({ code: 'FAILED' });
  });

  it('getRecord 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('getRecord')]);
    await expect(ledgerService.getRecord('L1', '10001')).rejects.toMatchObject({
      code: 'FAILED',
    });
  });

  it('saveRecord 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('saveRecord')]);
    await expect(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: createValues(),
        terminal: 'web',
      }),
    ).rejects.toMatchObject({ code: 'FAILED' });
  });

  it('deleteRecord 注入失败返回 FAILED', async () => {
    await ledgerService.demoSetFaults([fault('deleteRecord')]);
    await expect(
      ledgerService.deleteRecord('L1', '10001'),
    ).rejects.toMatchObject({ code: 'FAILED' });
  });
});

describe('saveRecord 失败注入不写入（FX1 自动验收 1）', () => {
  it('注入无权限返回 FORBIDDEN，且记录数不变', async () => {
    const before = activeRecordCount();
    await ledgerService.demoSetFaults([fault('saveRecord', 'forbidden')]);

    await expect(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: createValues(),
        terminal: 'web',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(activeRecordCount()).toBe(before);
    expect(getState().records.some((item) => item.id === '10026')).toBe(false);
  });

  it('注入的失败规则只生效一次，再次保存正常写入', async () => {
    await ledgerService.demoSetFaults([fault('saveRecord')]);
    await expect(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: createValues(),
        terminal: 'web',
      }),
    ).rejects.toMatchObject({ code: 'FAILED' });

    const saved = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: createValues(),
      terminal: 'web',
    });
    expect(saved.values['fld-l1-name']).toBe('注入测试巡检点');
    expect(getState().demo.faults).toHaveLength(0);
  });
});
