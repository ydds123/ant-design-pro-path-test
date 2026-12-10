import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import { __resetStoreForTest } from '../../store';
import { applyCategoryConfig } from '../category';

describe('分类配置与保存草稿的集成（PRD 2.3、5.5）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('12. 编辑 L1 把统计范围改为含子级，saveDraft 后重新打开能读回', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(data.snapshot);
    const category = snapshot.list.category;
    if (!category) {
      throw new Error('L1 的配置缺少分类树');
    }

    applyCategoryConfig(snapshot, {
      ...category,
      countScope: 'selfAndChildren',
    });
    const result = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    expect(result.ledger.draftRev).toBe(data.draftRev + 1);

    const reopened = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    expect(reopened.snapshot.list.category?.countScope).toBe('selfAndChildren');
    expect(reopened.snapshot.list.category).toEqual(snapshot.list.category);
  });
});
