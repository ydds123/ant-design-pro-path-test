import { ledgerService } from '../service';
import { __resetStoreForTest, getState } from '../store';

describe('模拟他人保存草稿', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('L2 有草稿，draftRev 从 3 变 4，并记录保存人和时间', async () => {
    await ledgerService.demoBumpDraft('L2');
    const ledger = getState().ledgers.find((item) => item.id === 'L2');
    expect(ledger?.draftRev).toBe(4);
    expect(ledger?.draftSavedBy).toBe('u-zhaoliu');
    expect(ledger?.draftSavedAt).toBeTruthy();
  });

  it('L1 没有草稿，抛 FAILED「该台账没有草稿」', async () => {
    await expect(ledgerService.demoBumpDraft('L1')).rejects.toMatchObject({
      code: 'FAILED',
      message: '该台账没有草稿',
    });
  });
});
