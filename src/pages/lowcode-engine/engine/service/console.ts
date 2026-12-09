import { type LedgerService, ServiceError } from '../serviceContract';
import { run } from './core';

/** 控制台（PRD 3.1）由 T02 实现。 */
export const consoleService: Pick<
  LedgerService,
  'listConsoleTree' | 'listPublishHistory' | 'checkConsoleOp'
> = {
  listConsoleTree() {
    return run('listConsoleTree', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'listConsoleTree 由 T02 实现');
    });
  },
  listPublishHistory() {
    return run('listPublishHistory', () => {
      throw new ServiceError(
        'NOT_IMPLEMENTED',
        'listPublishHistory 由 T02 实现',
      );
    });
  },
  checkConsoleOp() {
    return run('checkConsoleOp', () => {
      throw new ServiceError('NOT_IMPLEMENTED', 'checkConsoleOp 由 T02 实现');
    });
  },
};
