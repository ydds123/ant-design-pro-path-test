import { applyPublish } from '../rules/publishApply';
import {
  buildPublishPreview,
  currentSnapshotOf,
} from '../rules/publishPreview';
import { validateForPublish } from '../rules/publishValidation';
import { countChars, normalizeMultiLine } from '../rules/valueRules';
import {
  type LedgerService,
  ServiceError,
  type ValidationIssue,
} from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type {
  ConfigSnapshot,
  DemoState,
  ID,
  LedgerFunction,
  PublishedVersion,
} from '../types';
import { run } from './core';
import { selectSourceCtxOf } from './runtime';

const NOT_FOUND_MESSAGE = '该台账已删除，请返回控制台重新选择';
const FORBIDDEN_MESSAGE = '当前无发布权限，请核对角色授权';
const CONFLICT_MESSAGE = '草稿已更新，请核对最新草稿后重新发布';
const NO_DRAFT_MESSAGE = '没有待发布的改动';
const NOTE_TOO_LONG_MESSAGE = '版本说明最多 200 字符，请缩短后发布';
const VALIDATION_MESSAGE = '发布校验未通过';
/** 版本说明上限（PRD 3.5：规范化后最多 200 字符）。 */
const NOTE_MAX = 200;

function findLedger(state: DemoState, ledgerId: ID): LedgerFunction {
  const ledger = state.ledgers.find((item) => item.id === ledgerId);
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
  }
  return ledger;
}

/** 当前演示身份的角色里是否任一具有发布权限（PRD 2.4、3.5）。 */
function hasPublishPermission(state: DemoState): boolean {
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  if (!user) {
    return false;
  }
  return state.platform.roles.some(
    (role) => user.roleIds.includes(role.id) && role.consolePerms.publish,
  );
}

function noteIssue(): ValidationIssue {
  return { target: 'note', message: NOTE_TOO_LONG_MESSAGE };
}

/** 发布（PRD 2.3、3.5）由 T09 实现。 */
export const publishService: Pick<LedgerService, 'preparePublish' | 'publish'> =
  {
    preparePublish(ledgerId) {
      return run('preparePublish', () => {
        const ledger = findLedger(getState(), ledgerId);
        if (!ledger.draft) {
          throw new ServiceError('VALIDATION', NO_DRAFT_MESSAGE);
        }
        return buildPublishPreview(ledger);
      });
    },

    publish(input) {
      return run('publish', () => {
        let result: PublishedVersion | null = null;
        updateState((draft) => {
          const ledger = findLedger(draft, input.ledgerId);
          if (!hasPublishPermission(draft)) {
            throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
          }
          if (input.baseDraftRev !== ledger.draftRev) {
            throw new ServiceError('CONFLICT', CONFLICT_MESSAGE);
          }
          const snapshot = ledger.draft;
          if (!snapshot) {
            throw new ServiceError('VALIDATION', NO_DRAFT_MESSAGE);
          }
          if (countChars(normalizeMultiLine(input.note)) > NOTE_MAX) {
            throw new ServiceError('VALIDATION', NOTE_TOO_LONG_MESSAGE, [
              noteIssue(),
            ]);
          }
          const issues = validateForPublishSafely(draft, ledger, snapshot);
          if (issues.length > 0) {
            throw new ServiceError('VALIDATION', VALIDATION_MESSAGE, issues);
          }
          result = applyPublish(draft, input.ledgerId, {
            note: input.note,
            userId: draft.demo.currentUserId,
            now: nowStr(),
          });
        });
        if (!result) {
          throw new ServiceError('FAILED', '发布失败，请重试');
        }
        return result;
      });
    },
  };

function validateForPublishSafely(
  state: DemoState,
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
): ValidationIssue[] {
  return validateForPublish({
    ledger,
    snapshot,
    published: currentSnapshotOf(ledger),
    records: state.records.filter((record) => record.ledgerId === ledger.id),
    instances: state.workflowInstances,
    menus: state.platform.menus,
    ledgers: state.ledgers,
    icons: state.platform.icons,
    optionSources: state.platform.optionSources,
    posts: state.platform.posts,
    // 完整的候选上下文：默认选项、逻辑表单指定选项按真实候选校验（FX3 第 1 节）。
    selectCtx: selectSourceCtxOf(state),
  });
}
