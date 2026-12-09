import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 自定义表格明细（PRD 5.6）由 T15 实现。 */
export const detailService: Pick<
  LedgerService,
  'listDetailRows' | 'saveDetailRows' | 'batchUpdateDetailRows'
> = {
  listDetailRows() {
    return run('listDetailRows', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'listDetailRows 由 T15 实现');
    });
  },
  saveDetailRows() {
    return run('saveDetailRows', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'saveDetailRows 由 T15 实现');
    });
  },
  batchUpdateDetailRows() {
    return run('batchUpdateDetailRows', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'batchUpdateDetailRows 由 T15 实现',
      );
    });
  },
};
