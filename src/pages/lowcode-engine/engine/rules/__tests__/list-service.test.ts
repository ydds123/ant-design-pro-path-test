import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest } from '../../store';
import type { ConfigSnapshot } from '../../types';
import { refKey } from '../listColumns';

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    return error as ServiceError;
  }
  throw new Error('应当抛出 ServiceError');
}

async function openL1(): Promise<{
  snapshot: ConfigSnapshot;
  draftRev: number;
}> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  return { snapshot: deepClone(data.snapshot), draftRev: data.draftRev };
}

describe('列表配置与保存草稿的集成（PRD 2.3、3.4）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('9. 列宽 70：saveDraft 返回 VALIDATION，issue 的 tab 为 list', async () => {
    const { snapshot, draftRev } = await openL1();
    const target = snapshot.list.columns[0].ref;
    snapshot.list.columns[0].width = 70;
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: 'L1',
        snapshot,
        baseDraftRev: draftRev,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      {
        tab: 'list',
        target: `column:${refKey(target)}`,
        message: '请输入 80 至 600 之间的整数列宽',
      },
    ]);
  });

  it('9. 把唯一的主标题改为「不展示」后保存成功，warnings 含主标题提醒', async () => {
    const { snapshot, draftRev } = await openL1();
    const titleColumn = snapshot.list.columns.find(
      (column) => column.appStyle === 'title',
    );
    if (!titleColumn) {
      throw new Error('L1 的 V2 配置应有主标题列');
    }
    titleColumn.appStyle = 'hidden';
    const result = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: draftRev,
    });
    expect(result.ledger.draftRev).toBe(draftRev + 1);
    expect(result.warnings).toContainEqual({
      tab: 'list',
      target: 'list.appStyle',
      message: '请选择一个可展示的字段作为 APP 主标题',
    });
  });

  it('9. 合法列表配置保存时 warnings 为空', async () => {
    const { snapshot, draftRev } = await openL1();
    const result = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: draftRev,
    });
    expect(result.warnings).toEqual([]);
  });
});
