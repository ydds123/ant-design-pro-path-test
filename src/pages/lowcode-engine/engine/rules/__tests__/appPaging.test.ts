import { APP_BATCH_SIZE } from '../../constants';
import { ledgerService } from '../../service';
import { __resetStoreForTest } from '../../store';
import type { LedgerRecord } from '../../types';
import { refKey } from '../listColumns';

async function batchOfApp(
  ledgerId: string,
  sort: { refKey: string; order: 'asc' | 'desc' },
  page: number,
  pageSize: number,
): Promise<{ rows: LedgerRecord[]; total: number }> {
  return ledgerService.queryRecords({
    ledgerId,
    terminal: 'app',
    category: 'all',
    filters: {},
    sort,
    page,
    pageSize,
  });
}

describe('APP 分批加载（PRD 4.2「进入与卡片展示」）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('连续三批拼起来与一次查全部的顺序一致，不重不漏', async () => {
    const meta = await ledgerService.getRuntimeMeta('LDG0001', 'app');
    const snapshot = meta.version.snapshot;
    const sort = {
      refKey: refKey(snapshot.list.defaultSort.ref),
      order: snapshot.list.defaultSort.order,
    };
    const ledgerId = meta.ledger.id;

    const all = await batchOfApp(ledgerId, sort, 1, 10_000);
    expect(all.total).toBeGreaterThan(APP_BATCH_SIZE * 2);

    const first = await batchOfApp(ledgerId, sort, 1, APP_BATCH_SIZE);
    const second = await batchOfApp(ledgerId, sort, 2, APP_BATCH_SIZE);
    const third = await batchOfApp(ledgerId, sort, 3, APP_BATCH_SIZE);
    const appended = [...first.rows, ...second.rows, ...third.rows];

    expect(appended.map((record) => record.id)).toEqual(
      all.rows.slice(0, APP_BATCH_SIZE * 3).map((record) => record.id),
    );
    expect(new Set(appended.map((record) => record.id)).size).toBe(
      appended.length,
    );
  });
});
