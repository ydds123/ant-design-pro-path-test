import { type LedgerService, ServiceError } from '../serviceContract';
import { getState, resetState, updateState } from '../store';
import { nowStr } from '../time';
import type { FaultRule } from '../types';
import { run } from './core';

export const demoService: Pick<
  LedgerService,
  'demoSwitchUser' | 'demoReset' | 'demoSetFaults' | 'demoBumpDraft'
> = {
  demoSwitchUser(userId) {
    return run('demoSwitchUser', () => {
      const exists = getState().platform.users.some(
        (user) => user.id === userId,
      );
      if (!exists) {
        throw new ServiceError('NOT_FOUND', '用户不存在');
      }
      updateState((draft) => {
        draft.demo.currentUserId = userId;
      });
    });
  },

  demoReset() {
    return run('demoReset', () => {
      resetState();
    });
  },

  demoSetFaults(faults: FaultRule[]) {
    return run('demoSetFaults', () => {
      updateState((draft) => {
        draft.demo.faults = faults;
      });
    });
  },

  demoBumpDraft(ledgerId) {
    return run('demoBumpDraft', () => {
      const ledger = getState().ledgers.find((item) => item.id === ledgerId);
      if (!ledger) {
        throw new ServiceError('NOT_FOUND', '台账不存在');
      }
      if (!ledger.draft) {
        throw new ServiceError('FAILED', '该台账没有草稿');
      }
      updateState((draft) => {
        const target = draft.ledgers.find((item) => item.id === ledgerId);
        if (!target || !target.draft) {
          return;
        }
        target.draftRev += 1;
        target.draftSavedAt = nowStr();
        target.draftSavedBy = 'u-zhaoliu';
      });
    });
  },
};
