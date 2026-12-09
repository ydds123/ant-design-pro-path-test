import { ledgerService } from '../service';
import { __resetStoreForTest } from '../store';

describe('占位领域', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('其他未实现领域同样抛 NOT_IMPLEMENTED', async () => {
    await expect(
      ledgerService.openWorkbench({ mode: 'create', webParentId: null }),
    ).rejects.toMatchObject({
      code: 'NOT_IMPLEMENTED',
    });
    await expect(ledgerService.preparePublish('L1')).rejects.toMatchObject({
      code: 'NOT_IMPLEMENTED',
    });
    await expect(
      ledgerService.listDetailRows('10001', 'fld-l1-note'),
    ).rejects.toMatchObject({
      code: 'NOT_IMPLEMENTED',
    });
  });
});
