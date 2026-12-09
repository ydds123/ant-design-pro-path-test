import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 批量操作（PRD 5.7）由 T16 实现。 */
export const batchService: Pick<LedgerService, 'batchUpdateRecords'> = {
  batchUpdateRecords() {
    return run('batchUpdateRecords', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'batchUpdateRecords 由 T16 实现',
      );
    });
  },
};
