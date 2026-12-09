import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 发布（PRD 3.5）由 T09 实现。 */
export const publishService: Pick<LedgerService, 'preparePublish' | 'publish'> =
  {
    preparePublish() {
      return run('preparePublish', () => {
        throw new ServiceError('NOT_IMPLEMENTED', 'preparePublish 由 T09 实现');
      });
    },
    publish() {
      return run('publish', () => {
        throw new ServiceError('NOT_IMPLEMENTED', 'publish 由 T09 实现');
      });
    },
  };
