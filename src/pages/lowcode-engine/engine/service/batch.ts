import {
  effectiveBatchFields,
  isEmptyBatchValue,
  validateBatchValues,
} from '../rules/batch';
import {
  allowedOps,
  canSeeRecord,
  recordStageBlockMessage,
  recordWorkflowBlockMessage,
} from '../rules/dataScope';
import { checkDateCompare } from '../rules/dateCompare';
import {
  type FormValues,
  normalizeFormValues,
  validateFormValues,
} from '../rules/formValues';
import { currentSnapshotOf } from '../rules/publishPreview';
import { effectiveFormFor } from '../rules/recordSave/permissions';
import { isApprovalInvolved } from '../rules/workflow';
import {
  type BatchResultItem,
  type LedgerService,
  ServiceError,
} from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type { ID } from '../types';
import { run } from './core';
import { selectSourceCtxOf } from './runtime';

const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NO_CHANGES = '没有可提交的修改';
const PERMISSION_MESSAGE = '当前无权修改此项，请重新选择可处理的记录';
const FIELD_MESSAGE = '所选字段已不可修改，请重新选择字段';

/** 批量操作（PRD 5.7）由 T16 实现。 */
export const batchService: Pick<LedgerService, 'batchUpdateRecords'> = {
  batchUpdateRecords(input) {
    return run('batchUpdateRecords', () => {
      const state = getState();
      const ledger = state.ledgers.find((item) => item.id === input.ledgerId);
      const snapshot = ledger ? currentSnapshotOf(ledger) : null;
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }

      // 先规范化并过滤空值字段：勾选但未填的字段不提交（PRD 5.7 第 2 条）。
      const normalized = normalizeFormValues(
        snapshot.form,
        input.values,
        'edit',
      );
      const values: FormValues = {};
      for (const [fieldId, value] of Object.entries(normalized)) {
        if (!isEmptyBatchValue(value)) {
          values[fieldId] = value;
        }
      }
      const submittedIds = Object.keys(values);
      if (submittedIds.length === 0) {
        throw new ServiceError('VALIDATION', NO_CHANGES);
      }

      const user = state.platform.users.find(
        (item) => item.id === state.demo.currentUserId,
      );
      const ops = allowedOps(state, ledger, input.terminal);
      const permitted =
        Boolean(user) && ops.includes('batchEdit') && ops.includes('edit');
      const approvalInvolved = isApprovalInvolved(snapshot);
      // 涉及审批时，批量修改按开始节点的表单内容：可编辑字段与必填校验。
      const startForm = approvalInvolved
        ? effectiveFormFor(snapshot, 'start')
        : null;
      const startEditable = startForm
        ? new Set(startForm.editableFieldIds)
        : null;
      const effectiveIds = new Set(
        effectiveBatchFields(snapshot.form, snapshot.list, input.terminal)
          .map((field) => field.id)
          .filter((fieldId) => !startEditable || startEditable.has(fieldId)),
      );
      const fieldsAvailable = submittedIds.every((fieldId) =>
        effectiveIds.has(fieldId),
      );
      // 批量值按 17 种来源的真实候选校验（FX3 第 1 节）：来源键与候选项都必须有效。
      const valueError = Object.values(
        validateBatchValues(
          snapshot.form,
          values,
          state.platform.optionSources,
          selectSourceCtxOf(state),
        ),
      )[0];
      const now = nowStr();

      const results: BatchResultItem[] = [];
      const commits: ID[] = [];
      for (const recordId of input.recordIds) {
        const record = state.records.find(
          (item) =>
            item.id === recordId &&
            item.ledgerId === input.ledgerId &&
            !item.deleted,
        );
        if (!record || !permitted || !canSeeRecord(state, record)) {
          results.push({
            targetId: recordId,
            ok: false,
            message: PERMISSION_MESSAGE,
          });
          continue;
        }
        const blockMessage = approvalInvolved
          ? recordStageBlockMessage(state, record)
          : recordWorkflowBlockMessage(record.sys.status);
        if (blockMessage) {
          results.push({
            targetId: recordId,
            ok: false,
            message: blockMessage,
          });
          continue;
        }
        if (approvalInvolved && (!user || record.sys.createBy !== user.id)) {
          results.push({
            targetId: recordId,
            ok: false,
            message: PERMISSION_MESSAGE,
          });
          continue;
        }
        if (!fieldsAvailable) {
          results.push({
            targetId: recordId,
            ok: false,
            message: FIELD_MESSAGE,
          });
          continue;
        }
        if (valueError) {
          results.push({
            targetId: recordId,
            ok: false,
            message: valueError,
          });
          continue;
        }
        const merged = { ...record.values, ...values };
        if (startForm) {
          const formErrors = validateFormValues(startForm.form, merged, {
            mode: 'edit',
            optionSources: state.platform.optionSources,
            selectCtx: selectSourceCtxOf(state),
          });
          const firstFormError = Object.values(formErrors)[0];
          if (firstFormError) {
            results.push({
              targetId: recordId,
              ok: false,
              message: firstFormError,
            });
            continue;
          }
        }
        const dateErrors = checkDateCompare(snapshot.form, merged, now);
        const firstError = Object.values(dateErrors)[0];
        if (firstError) {
          results.push({
            targetId: recordId,
            ok: false,
            message: firstError,
          });
          continue;
        }
        const changed = submittedIds.some(
          (fieldId) =>
            JSON.stringify(record.values[fieldId]) !==
            JSON.stringify(values[fieldId]),
        );
        results.push({ targetId: recordId, ok: true });
        // 值与现值完全相同不算实际变更：数据版本、最近编辑时间和 rev 保持不变（PRD 2.6）。
        if (changed) {
          commits.push(recordId);
        }
      }

      if (commits.length > 0 && user) {
        updateState((draft) => {
          const targetLedger = draft.ledgers.find(
            (item) => item.id === input.ledgerId,
          );
          if (!targetLedger) {
            return;
          }
          for (const recordId of commits) {
            const target = draft.records.find(
              (item) =>
                item.id === recordId &&
                item.ledgerId === input.ledgerId &&
                !item.deleted,
            );
            if (!target) {
              continue;
            }
            // 成功项一次写入：字段值 + 系统写值（PRD 2.6），businessNo 不变。
            Object.assign(target.values, values);
            target.sys.updateDeptId = user.deptId;
            target.sys.updateBy = user.id;
            target.sys.updateTime = now;
            target.sys.version = targetLedger.currentVersion;
            target.rev += 1;
          }
        });
      }

      return results;
    });
  },
};
