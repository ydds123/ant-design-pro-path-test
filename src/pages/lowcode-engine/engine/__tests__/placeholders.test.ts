import { ledgerService } from '../service';
import { __resetStoreForTest } from '../store';

describe('占位领域', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('尚未实现的明细领域抛 NOT_IMPLEMENTED', async () => {
    await expect(
      ledgerService.listDetailRows('10001', 'fld-l1-note'),
    ).rejects.toMatchObject({
      code: 'NOT_IMPLEMENTED',
    });
  });
});
