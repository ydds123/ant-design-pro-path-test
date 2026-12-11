import { canSeeRecord } from '../rules/dataScope';
import type { DisplayCtx } from '../rules/fieldDisplay';
import { formatFieldValue, formatSystemValue } from '../rules/fieldDisplay';
import { isVisibleField } from '../rules/formValues';
import { currentSnapshotOf } from '../rules/publishPreview';
import { dedupeColumns, groupDuplicates, uniqueKey } from '../rules/uniqueness';
import { normalizeSingleLine } from '../rules/valueRules';
import {
  type DuplicateGroup,
  type LedgerService,
  ServiceError,
} from '../serviceContract';
import { getState, updateState } from '../store';
import type {
  ConfigSnapshot,
  DemoState,
  ID,
  LedgerFunction,
  LedgerRecord,
} from '../types';
import { run } from './core';

const FORBIDDEN_MESSAGE = '当前无权清理所选记录，请刷新并核对授权';
const CHANGED_MESSAGE = '所选记录已变更，请刷新重复清单后重新选择';
const STATUS_CHANGED_MESSAGE = '重复状态已变化，请重新检查后选择';
const NOT_FOUND_MESSAGE = '台账不存在或尚未发布';

function currentUser(state: DemoState) {
  return state.platform.users.find(
    (user) => user.id === state.demo.currentUserId,
  );
}

/** 任一角色 consolePerms.dedupe 为 true（PRD 5.3）。 */
function hasDedupePermission(state: DemoState): boolean {
  const user = currentUser(state);
  if (!user) {
    return false;
  }
  return state.platform.roles.some(
    (role) => user.roleIds.includes(role.id) && role.consolePerms.dedupe,
  );
}

function displayContext(state: DemoState, ledger: LedgerFunction): DisplayCtx {
  return {
    users: state.platform.users,
    depts: state.platform.depts,
    currentVersion: ledger.currentVersion,
  };
}

/** 一条记录在清理页展示列上的显示文本，供关键词检索（PRD 5.3）。 */
function recordDisplayText(
  record: LedgerRecord,
  snapshot: ConfigSnapshot,
  fieldId: ID,
  ctx: DisplayCtx,
): string {
  return dedupeColumns(snapshot, fieldId)
    .map((column) => {
      if (column.ref.kind === 'system') {
        return formatSystemValue(column.ref.key, record, ctx);
      }
      const field = snapshot.form.fields[column.ref.fieldId];
      if (!field) {
        return '';
      }
      return formatFieldValue(field, record.values[field.id], ctx);
    })
    .join(' ');
}

/** 按最近更新时间、记录 ID 倒序（PRD 5.3）。 */
function compareRecordsDesc(left: LedgerRecord, right: LedgerRecord): number {
  if (left.sys.updateTime !== right.sys.updateTime) {
    return left.sys.updateTime < right.sys.updateTime ? 1 : -1;
  }
  if (/^\d+$/.test(left.id) && /^\d+$/.test(right.id)) {
    return Number(right.id) - Number(left.id);
  }
  return left.id < right.id ? 1 : left.id > right.id ? -1 : 0;
}

/** 正式版开启唯一性的可见文本字段，用于复核重复状态（PRD 5.3）。 */
function uniqueTextFields(snapshot: ConfigSnapshot) {
  return Object.values(snapshot.form.fields).filter(
    (field) =>
      (field.type === 'text' || field.type === 'textarea') &&
      field.unique &&
      isVisibleField(field),
  );
}

/** 该记录在正式版唯一性字段上是否仍与另一条未删除记录重复。 */
function stillDuplicated(
  state: DemoState,
  snapshot: ConfigSnapshot,
  ledgerId: ID,
  record: LedgerRecord,
): boolean {
  const fields = uniqueTextFields(snapshot);
  if (fields.length === 0) {
    return false;
  }
  const others = state.records.filter(
    (item) =>
      !item.deleted && item.ledgerId === ledgerId && item.id !== record.id,
  );
  return fields.some((field) => {
    const key = uniqueKey(record.values[field.id]);
    if (!key) {
      return false;
    }
    return others.some((other) => uniqueKey(other.values[field.id]) === key);
  });
}

/** 文本唯一性与重复清理（PRD 5.3）。 */
export const dedupeService: Pick<
  LedgerService,
  'listDuplicateGroups' | 'purgeDuplicateRecords'
> = {
  listDuplicateGroups(ledgerId, fieldId, keyword) {
    return run('listDuplicateGroups', () => {
      const state = getState();
      const ledger = state.ledgers.find((item) => item.id === ledgerId);
      const snapshot = ledger ? currentSnapshotOf(ledger) : null;
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }
      if (!hasDedupePermission(state)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
      }

      const term = keyword ? normalizeSingleLine(keyword) : '';
      const context = displayContext(state, ledger);
      const records = state.records.filter(
        (record) => !record.deleted && record.ledgerId === ledgerId,
      );

      const groups: DuplicateGroup[] = [];
      let outOfScopeOnly: DuplicateGroup | null = null;
      for (const group of groupDuplicates(records, fieldId)) {
        const visible = group.records.filter((record) =>
          canSeeRecord(state, record),
        );
        const hasOutOfScope = visible.length !== group.records.length;
        const matched = term
          ? visible.filter((record) =>
              recordDisplayText(record, snapshot, fieldId, context).includes(
                term,
              ),
            )
          : visible;
        if (matched.length >= 2) {
          groups.push({
            fieldId,
            value: group.key,
            records: matched.slice().sort(compareRecordsDesc),
            hasOutOfScope,
          });
        } else if (hasOutOfScope && !outOfScopeOnly) {
          // 只有权限外重复：不返回记录，仅让页面显示权限提示（PRD 5.3）。
          outOfScopeOnly = {
            fieldId,
            value: group.key,
            records: [],
            hasOutOfScope: true,
          };
        }
      }
      if (outOfScopeOnly) {
        groups.push(outOfScopeOnly);
      }
      return groups;
    });
  },

  purgeDuplicateRecords(ledgerId, recordIds) {
    return run('purgeDuplicateRecords', () => {
      const state = getState();
      const ledger = state.ledgers.find((item) => item.id === ledgerId);
      const snapshot = ledger ? currentSnapshotOf(ledger) : null;
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }
      if (!hasDedupePermission(state)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
      }

      // 整批校验：权限、记录存在且未删除、提交时仍重复，任一不通过整批不删。
      const targets: LedgerRecord[] = [];
      for (const recordId of recordIds) {
        const found = state.records.find(
          (item) => item.id === recordId && item.ledgerId === ledgerId,
        );
        if (!found) {
          throw new ServiceError('CONFLICT', CHANGED_MESSAGE);
        }
        if (!canSeeRecord(state, found)) {
          throw new ServiceError('FORBIDDEN', FORBIDDEN_MESSAGE);
        }
        if (found.deleted) {
          throw new ServiceError('CONFLICT', CHANGED_MESSAGE);
        }
        targets.push(found);
      }
      for (const record of targets) {
        if (!stillDuplicated(state, snapshot, ledgerId, record)) {
          throw new ServiceError('CONFLICT', STATUS_CHANGED_MESSAGE);
        }
      }

      const ids = new Set(targets.map((record) => record.id));
      updateState((draft) => {
        draft.records = draft.records.filter(
          (record) => record.ledgerId !== ledgerId || !ids.has(record.id),
        );
        draft.detailRows = draft.detailRows.filter(
          (row) => !ids.has(row.recordId),
        );
      });
    });
  },
};
