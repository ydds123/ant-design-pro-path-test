import {
  allowedOps,
  canEnterLedger,
  canSeeRecord,
  recordWorkflowBlockMessage,
} from '../rules/dataScope';
import { validateDetailRows } from '../rules/detailTable';
import { currentSnapshotOf } from '../rules/publishPreview';
import {
  type BatchResultItem,
  type LedgerService,
  ServiceError,
} from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type {
  CustomTableField,
  DemoState,
  DetailColumn,
  DetailRow,
  ID,
  LedgerFunction,
  LedgerRecord,
  Terminal,
} from '../types';
import { run } from './core';

const FORBIDDEN_READ = '当前无权执行此操作，请返回并刷新列表';
const NOT_FOUND_RECORD = '记录已删除';
const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_FIELD = '明细组件不存在或已停用';
const SAVE_NOT_FOUND = '主记录已删除，无法保存明细';
const SAVE_FORBIDDEN = '当前无权保存此明细，请核对权限';
const SAVE_VALIDATION = '请修正明细中的错误后再保存';
const BATCH_PERMISSION = '当前无权修改此项，请重新选择可处理的记录';
const BATCH_FIELD = '所选字段已不可修改，请重新选择字段';

function findLedger(
  state: DemoState,
  ledgerId: ID,
): LedgerFunction | undefined {
  return state.ledgers.find((item) => item.id === ledgerId);
}

function publishedSnapshot(ledger: LedgerFunction | undefined) {
  if (!ledger) {
    return null;
  }
  return currentSnapshotOf(ledger);
}

function findLiveRecord(
  state: DemoState,
  recordId: ID,
): LedgerRecord | undefined {
  return state.records.find((item) => item.id === recordId && !item.deleted);
}

function findDetailField(
  ledger: LedgerFunction | undefined,
  fieldId: ID,
): { field: CustomTableField; ledger: LedgerFunction } {
  const snapshot = publishedSnapshot(ledger);
  if (!ledger || !snapshot) {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
  }
  const field = snapshot.form.fields[fieldId];
  if (!field || field.type !== 'customTable') {
    throw new ServiceError('NOT_FOUND', NOT_FOUND_FIELD);
  }
  return { field, ledger };
}

function rowsOf(state: DemoState, recordId: ID, fieldId: ID): DetailRow[] {
  return state.detailRows
    .filter(
      (row) =>
        row.recordId === recordId && row.fieldId === fieldId && !row.deleted,
    )
    .slice()
    .sort((left, right) =>
      left.order !== right.order
        ? left.order - right.order
        : left.id < right.id
          ? -1
          : 1,
    );
}

function nextRowId(draft: DemoState): ID {
  draft.sequences.generic += 1;
  return `detail-${draft.sequences.generic}`;
}

/** 可批量修改的明细列：可批改、未移除（APP 还须可编辑）。 */
function isBatchColumn(
  column: DetailColumn | undefined,
  terminal: Terminal,
): boolean {
  if (!column || column.removed || !column.batchEditable) {
    return false;
  }
  return terminal !== 'app' || column.editable;
}

/** 自定义表格明细（PRD 5.6）由 T15 实现。 */
export const detailService: Pick<
  LedgerService,
  'listDetailRows' | 'saveDetailRows' | 'batchUpdateDetailRows'
> = {
  listDetailRows(recordId, fieldId) {
    return run('listDetailRows', () => {
      const state = getState();
      const record = findLiveRecord(state, recordId);
      if (!record) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
      }
      const ledger = findLedger(state, record.ledgerId);
      if (!ledger || !canEnterLedger(state, ledger, 'web')) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_READ);
      }
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_READ);
      }
      findDetailField(ledger, fieldId);
      return rowsOf(state, recordId, fieldId);
    });
  },

  saveDetailRows(input) {
    return run('saveDetailRows', () => {
      const state = getState();
      const record = findLiveRecord(state, input.recordId);
      if (!record) {
        throw new ServiceError('NOT_FOUND', SAVE_NOT_FOUND);
      }
      const ledger = findLedger(state, record.ledgerId);
      if (!ledger) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (
        !canSeeRecord(state, record) ||
        !allowedOps(state, ledger, 'web').includes('edit')
      ) {
        throw new ServiceError('FORBIDDEN', SAVE_FORBIDDEN);
      }
      const blockMessage = recordWorkflowBlockMessage(record.sys.status);
      if (blockMessage) {
        throw new ServiceError('FORBIDDEN', blockMessage);
      }
      const { field } = findDetailField(ledger, input.fieldId);

      const errors = validateDetailRows(
        field.columns,
        input.rows,
        state.platform.optionSources,
      );
      if (Object.keys(errors).length > 0) {
        throw new ServiceError(
          'VALIDATION',
          SAVE_VALIDATION,
          Object.entries(errors).map(([target, message]) => ({
            target,
            message,
          })),
        );
      }

      const now = nowStr();
      updateState((draft) => {
        const active = draft.detailRows.filter(
          (row) =>
            row.recordId === input.recordId &&
            row.fieldId === input.fieldId &&
            !row.deleted,
        );
        const activeById = new Map(active.map((row) => [row.id, row]));
        const keptIds = new Set<ID>();

        input.rows.forEach((source, index) => {
          const target = activeById.get(source.id);
          if (target) {
            // 只覆盖本次提交的格子：已移除列的原值保留在数据里（PRD 5.6）。
            target.cells = { ...target.cells, ...source.cells };
            target.order = index;
            target.updatedAt = now;
            keptIds.add(target.id);
            return;
          }
          const id = nextRowId(draft);
          keptIds.add(id);
          draft.detailRows.push({
            id,
            recordId: input.recordId,
            fieldId: input.fieldId,
            cells: { ...source.cells },
            order: index,
            deleted: false,
            updatedAt: now,
          });
        });

        for (const row of active) {
          if (!keptIds.has(row.id)) {
            row.deleted = true;
            row.updatedAt = now;
          }
        }
      });

      return rowsOf(getState(), input.recordId, input.fieldId);
    });
  },

  batchUpdateDetailRows(input) {
    return run('batchUpdateDetailRows', () => {
      const state = getState();
      const record = findLiveRecord(state, input.recordId);
      if (!record) {
        throw new ServiceError('NOT_FOUND', SAVE_NOT_FOUND);
      }
      const ledger = findLedger(state, record.ledgerId);
      const { field } = findDetailField(ledger, input.fieldId);
      const blockMessage = recordWorkflowBlockMessage(record.sys.status);

      const user = state.platform.users.find(
        (item) => item.id === state.demo.currentUserId,
      );
      const ops = ledger ? allowedOps(state, ledger, input.terminal) : [];
      const permitted =
        Boolean(user) && ops.includes('edit') && canSeeRecord(state, record);
      const columnsAvailable = Object.keys(input.cells).every((columnId) =>
        isBatchColumn(
          field.columns.find((column) => column.id === columnId),
          input.terminal,
        ),
      );
      const now = nowStr();

      const results: BatchResultItem[] = [];
      const commits: ID[] = [];
      for (const rowId of input.rowIds) {
        const row = state.detailRows.find(
          (item) =>
            item.id === rowId &&
            item.recordId === input.recordId &&
            item.fieldId === input.fieldId &&
            !item.deleted,
        );
        if (!row || !permitted) {
          results.push({
            targetId: rowId,
            ok: false,
            message: BATCH_PERMISSION,
          });
          continue;
        }
        if (blockMessage) {
          results.push({
            targetId: rowId,
            ok: false,
            message: blockMessage,
          });
          continue;
        }
        if (!columnsAvailable) {
          results.push({ targetId: rowId, ok: false, message: BATCH_FIELD });
          continue;
        }
        const merged = { ...row.cells, ...input.cells };
        const errors = validateDetailRows(
          field.columns,
          [{ id: row.id, cells: merged }],
          state.platform.optionSources,
        );
        const firstError = Object.values(errors)[0];
        if (firstError) {
          results.push({
            targetId: rowId,
            ok: false,
            message: firstError,
          });
          continue;
        }
        results.push({ targetId: rowId, ok: true });
        commits.push(rowId);
      }

      if (commits.length > 0) {
        // 只改所选明细行，不触碰主记录（PRD 5.7 第 3 条）。
        updateState((draft) => {
          for (const rowId of commits) {
            const target = draft.detailRows.find(
              (item) =>
                item.id === rowId &&
                item.recordId === input.recordId &&
                item.fieldId === input.fieldId &&
                !item.deleted,
            );
            if (!target) {
              continue;
            }
            Object.assign(target.cells, input.cells);
            target.updatedAt = now;
          }
        });
      }

      return results;
    });
  },
};
