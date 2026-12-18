import { deepClone } from '../clone';
import { normalizeCategoryDepth } from '../rules/category';
import { provisionColumns } from '../rules/columns';
import { createEmptySnapshot } from '../rules/draftDefaults';
import { validateDraftForSave } from '../rules/draftValidation';
import { collectListWarnings } from '../rules/draftValidation.list';
import { type LedgerService, ServiceError } from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type { ConfigSnapshot, ID, LedgerFunction } from '../types';
import { checkFault, nextId, nextLedgerCode, run } from './core';

/** PRD 3.1 / 3.2 的权限与状态提示文案。 */
const FORBIDDEN_MESSAGE = '当前无权执行此操作，请核对角色授权';
const NOT_FOUND_MESSAGE = '该台账已删除，请返回控制台重新选择';
const CONFLICT_MESSAGE = '草稿已被其他配置人员更新，请载入最新草稿核对后再保存';
const MISSING_TABLE_INFO_MESSAGE =
  '请先在菜单配置中补齐菜单名称、状态和已启用端的图标并保存';

/** 当前演示身份的角色合并后的配置权限。 */
function hasConsolePermission(permission: 'create' | 'edit'): boolean {
  const state = getState();
  const user = state.platform.users.find(
    (item) => item.id === state.demo.currentUserId,
  );
  if (!user) {
    return false;
  }
  return state.platform.roles.some(
    (role) => user.roleIds.includes(role.id) && role.consolePerms[permission],
  );
}

/** 建表条件（PRD 2.3「建表」）：名称、状态与已启用端的图标齐全。 */
function hasTableInfo(snapshot: ConfigSnapshot): boolean {
  const { menu } = snapshot;
  return (
    menu.name.trim().length > 0 &&
    !!menu.webIcon &&
    (!menu.supportApp || !!menu.appIcon)
  );
}

function findLedger(ledgerId: ID): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === ledgerId);
  if (!ledger) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
  }
  return ledger;
}

export const workbenchService: Pick<
  LedgerService,
  'openWorkbench' | 'saveDraft' | 'retryCreateTable'
> = {
  openWorkbench(params) {
    return run('openWorkbench', () => {
      const state = getState();
      if (params.mode === 'create') {
        if (!hasConsolePermission('create')) {
          throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
        }
        return {
          ledger: null,
          snapshot: createEmptySnapshot(params.webParentId),
          draftRev: 0,
        };
      }
      if (!hasConsolePermission('edit')) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
      }
      const ledger = state.ledgers.find((item) => item.id === params.ledgerId);
      if (!ledger) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }
      if (ledger.draft) {
        return {
          ledger: deepClone(ledger),
          snapshot: deepClone(ledger.draft),
          draftRev: ledger.draftRev,
        };
      }
      const published = ledger.versions.find(
        (version) => version.version === ledger.currentVersion,
      );
      if (!published) {
        throw new ServiceError('FAILED', '该台账没有可用的正式版本');
      }
      return {
        ledger: deepClone(ledger),
        snapshot: deepClone(published.snapshot),
        draftRev: ledger.draftRev,
      };
    });
  },

  saveDraft(input) {
    return run('saveDraft', () => {
      const state = getState();
      const userId = state.demo.currentUserId;
      const snapshot = deepClone(input.snapshot);
      snapshot.menu.name = snapshot.menu.name.trim();
      if (snapshot.list.category) {
        snapshot.list.category.maxDepth = normalizeCategoryDepth(
          snapshot.list.category.maxDepth,
        );
      }

      const requiredPermission = input.ledgerId === null ? 'create' : 'edit';
      if (!hasConsolePermission(requiredPermission)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
      }

      const existing =
        input.ledgerId === null ? null : findLedger(input.ledgerId);
      if (existing && input.baseDraftRev !== existing.draftRev) {
        throw new ServiceError('CONFLICT', CONFLICT_MESSAGE);
      }

      const issues = validateDraftForSave({
        snapshot,
        ledgerId: input.ledgerId,
        menus: state.platform.menus,
        ledgers: state.ledgers,
        icons: state.platform.icons,
      });
      if (issues.length > 0) {
        throw new ServiceError('VALIDATION', issues[0].message, issues);
      }

      let tableStatus: LedgerFunction['tableStatus'] =
        existing?.tableStatus ?? 'none';
      let tableCreated: 'none' | 'created' | 'failed' = 'none';
      const shouldBuildTable =
        tableStatus !== 'ready' && hasTableInfo(snapshot);
      if (shouldBuildTable) {
        try {
          checkFault('createTable');
          tableStatus = 'ready';
          tableCreated = 'created';
        } catch {
          // 建表失败不影响草稿保存（PRD 2.3），保留已保存草稿供重试。
          tableStatus = 'failed';
          tableCreated = 'failed';
        }
      }
      const finalSnapshot =
        tableStatus === 'ready' ? provisionColumns(snapshot) : snapshot;
      const savedAt = nowStr();

      let ledgerId = input.ledgerId;
      if (existing) {
        updateState((draft) => {
          const target = draft.ledgers.find((item) => item.id === existing.id);
          if (!target) {
            return;
          }
          target.draft = finalSnapshot;
          target.draftRev += 1;
          target.draftSavedAt = savedAt;
          target.draftSavedBy = userId;
          target.tableStatus = tableStatus;
          if (tableStatus === 'ready' && !target.tableName) {
            target.tableName = `lc_${target.code.toLowerCase()}`;
          }
        });
      } else {
        const id = nextId('ledger');
        const code = nextLedgerCode();
        const createdAt = nowStr();
        ledgerId = id;
        updateState((draft) => {
          draft.ledgers.push({
            id,
            code,
            status: 'active',
            deletedAt: null,
            createdAt,
            tableStatus,
            tableName:
              tableStatus === 'ready' ? `lc_${code.toLowerCase()}` : undefined,
            draft: finalSnapshot,
            draftRev: 1,
            draftSavedAt: savedAt,
            draftSavedBy: userId,
            currentVersion: 0,
            versions: [],
            registeredMenuIds: {},
            registeredButtons: {},
          });
        });
      }

      if (!ledgerId) {
        throw new ServiceError('FAILED', '草稿保存失败，请重试');
      }
      const savedLedger = getState().ledgers.find(
        (item) => item.id === ledgerId,
      );
      if (!savedLedger) {
        throw new ServiceError('FAILED', '草稿保存失败，请重试');
      }
      const warnings = collectListWarnings({
        snapshot: finalSnapshot,
        ledgerId,
        menus: state.platform.menus,
        ledgers: state.ledgers,
        icons: state.platform.icons,
      });
      return { ledger: savedLedger, tableCreated, warnings };
    });
  },

  retryCreateTable(ledgerId) {
    return run('retryCreateTable', () => {
      if (!hasConsolePermission('edit')) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
      }
      const ledger = findLedger(ledgerId);
      if (ledger.tableStatus === 'ready') {
        return ledger;
      }
      if (!ledger.draft || !hasTableInfo(ledger.draft)) {
        throw new ServiceError('FAILED', MISSING_TABLE_INFO_MESSAGE);
      }
      checkFault('createTable');
      updateState((draft) => {
        const target = draft.ledgers.find((item) => item.id === ledgerId);
        if (!target) {
          return;
        }
        target.tableStatus = 'ready';
        target.tableName = `lc_${target.code.toLowerCase()}`;
        if (target.draft) {
          target.draft = provisionColumns(target.draft);
        }
      });
      return findLedger(ledgerId);
    });
  },
};
