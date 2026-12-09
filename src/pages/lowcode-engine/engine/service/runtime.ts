import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 运行端主记录（PRD 4.1）由 T10 实现。 */
export const runtimeService: Pick<
  LedgerService,
  | 'getRuntimeMeta'
  | 'queryRecords'
  | 'getCategoryCounts'
  | 'getRecord'
  | 'saveRecord'
  | 'deleteRecord'
> = {
  getRuntimeMeta() {
    return run('getRuntimeMeta', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'getRuntimeMeta 由 T10 实现');
    });
  },
  queryRecords() {
    return run('queryRecords', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'queryRecords 由 T10 实现');
    });
  },
  getCategoryCounts() {
    return run('getCategoryCounts', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'getCategoryCounts 由 T10 实现',
      );
    });
  },
  getRecord() {
    return run('getRecord', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'getRecord 由 T10 实现');
    });
  },
  saveRecord() {
    return run('saveRecord', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'saveRecord 由 T10 实现');
    });
  },
  deleteRecord() {
    return run('deleteRecord', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'deleteRecord 由 T10 实现');
    });
  },
};
