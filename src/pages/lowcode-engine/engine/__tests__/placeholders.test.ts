import { ledgerService } from '../service';
import { __resetStoreForTest } from '../store';

describe('占位领域', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('明细批改已实现：主记录不存在时抛 NOT_FOUND', async () => {
    await expect(
      ledgerService.batchUpdateDetailRows({
        recordId: '99999',
        fieldId: 'fld-l1-note',
        rowIds: [],
        cells: {},
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: '主记录已删除，无法保存明细',
    });
  });
});
