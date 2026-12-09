import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 文本唯一性与重复清理（PRD 5.3）由 T13 实现。 */
export const dedupeService: Pick<
  LedgerService,
  'listDuplicateGroups' | 'purgeDuplicateRecords'
> = {
  listDuplicateGroups() {
    return run('listDuplicateGroups', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'listDuplicateGroups 由 T13 实现',
      );
    });
  },
  purgeDuplicateRecords() {
    return run('purgeDuplicateRecords', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'purgeDuplicateRecords 由 T13 实现',
      );
    });
  },
};
