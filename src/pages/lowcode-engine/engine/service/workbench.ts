import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 工作台与草稿（PRD 3.2–3.5）由 T03 实现。 */
export const workbenchService: Pick<
  LedgerService,
  'openWorkbench' | 'saveDraft' | 'retryCreateTable'
> = {
  openWorkbench() {
    return run('openWorkbench', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'openWorkbench 由 T03 实现');
    });
  },
  saveDraft() {
    return run('saveDraft', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'saveDraft 由 T03 实现');
    });
  },
  retryCreateTable() {
    return run('retryCreateTable', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'retryCreateTable 由 T03 实现');
    });
  },
};
