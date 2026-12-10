import { ledgerService } from '../service';
import { __resetStoreForTest } from '../store';

describe('占位领域', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('尚未实现的明细批改抛 NOT_IMPLEMENTED', async () => {
    await expect(
      ledgerService.batchUpdateDetailRows({
        recordId: '10001',
        fieldId: 'fld-l1-note',
        rowIds: [],
        cells: {},
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'NOT_IMPLEMENTED',
    });
  });
});
