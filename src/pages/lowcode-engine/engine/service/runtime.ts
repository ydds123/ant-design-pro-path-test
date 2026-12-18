import { deepClone } from '../clone';
import {
  countCategories,
  effectiveCountScope,
  matchCategory,
  resolveCategoryNodes,
} from '../rules/category';
import { applyAllConditionalDefaults } from '../rules/conditionalDefaults';
import {
  allowedOps,
  canEnterLedger,
  canSeeRecord,
  recordHasTodo,
  recordStageBlockMessage,
} from '../rules/dataScope';
import { rowsFromTemplate } from '../rules/detailTable';
import {
  type FormValues,
  isEditableField,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../rules/formValues';
import { currentSnapshotOf } from '../rules/publishPreview';
import { compareRecords, matchFilter } from '../rules/recordQuery';
import { runSaveRules } from '../rules/recordSave';
import { effectiveFormFor } from '../rules/recordSave/permissions';
import type { SelectSourceCtx } from '../rules/selectSource';
import { normalizeSystemFieldNames } from '../rules/systemFieldNames';
import type { ValueSourceCtx } from '../rules/valueSource';
import { isApprovalInvolved } from '../rules/workflow';
import { nextStatus } from '../rules/workflowStatus';
import { type LedgerService, ServiceError } from '../serviceContract';
import { getState, updateState } from '../store';
import { nowStr } from '../time';
import type {
  ConfigSnapshot,
  CustomTableField,
  DemoState,
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  User,
} from '../types';
import { checkFault, run } from './core';

const FORBIDDEN_WRITE = '当前无权执行此操作，请返回并刷新列表';
const FORBIDDEN_META = '当前无权访问该台账';
const NOT_FOUND_LEDGER = '台账不存在或尚未发布';
const NOT_FOUND_RECORD = '记录已删除';
const CONFLICT_RECORD = '记录已更新，请刷新并核对后再保存';
const VALIDATION_SAVE = '请修正表单中的错误后再保存';

function findLedger(state: ReturnType<typeof getState>, ledgerId: ID) {
  return state.ledgers.find((item) => item.id === ledgerId);
}

/**
 * 组装完整的 `SelectSourceCtx`（字典、业务数据、人员、部门、角色）。
 * 保存记录、批量修改、发布校验都用它，让 17 种选项来源按 `selectCandidates`
 * 的真实候选判断选项是否有效，而不是只校验来源键（FX3 第 1 节）。
 */
export function selectSourceCtxOf(state: DemoState): SelectSourceCtx {
  return {
    optionSources: state.platform.optionSources,
    businessData: state.platform.businessData,
    users: state.platform.users,
    depts: state.platform.depts,
    roles: state.platform.roles,
  };
}

/** 服务端条件默认运行时上下文：当前用户、当前时间、表单当前值与平台数据。 */
export function valueSourceCtxOf(
  state: DemoState,
  form: FormConfig,
  values: FormValues,
  user: User,
  now: string,
  record: LedgerRecord | null,
): ValueSourceCtx {
  const depts = state.platform.depts;
  const users = state.platform.users;
  const deptName = (id: ID) => depts.find((item) => item.id === id)?.name ?? id;
  const userName = (id: ID) => users.find((item) => item.id === id)?.name ?? id;
  const currentDept = depts.find((item) => item.id === user.deptId) ?? null;
  const sysValues = record
    ? {
        createBy: userName(record.sys.createBy),
        updateBy: userName(record.sys.updateBy),
        createDept: deptName(record.sys.createDeptId),
        updateDept: deptName(record.sys.updateDeptId),
        createTime: record.sys.createTime,
        updateTime: record.sys.updateTime,
        businessNo: record.sys.businessNo,
      }
    : {
        createBy: user.name,
        updateBy: user.name,
        createDept: currentDept?.name ?? null,
        updateDept: currentDept?.name ?? null,
        createTime: now,
        updateTime: now,
        businessNo: null,
      };
  return {
    form,
    values,
    sysValues,
    currentUser: user,
    currentDept,
    now,
    users,
    depts,
    roles: state.platform.roles,
    optionSources: state.platform.optionSources,
    businessData: state.platform.businessData,
  };
}

/** 正式版快照只读归一：旧系统字段默认名展示为当前命名，不修改存储数据。 */
function withNormalizedFieldNames(snapshot: ConfigSnapshot): ConfigSnapshot {
  const form = normalizeSystemFieldNames(snapshot.form);
  return form === snapshot.form ? snapshot : { ...snapshot, form };
}

/** 当前正式版快照；台账不存在或未发布时返回 null。 */
function publishedSnapshot(ledger: ReturnType<typeof findLedger>) {
  if (!ledger) {
    return null;
  }
  const snapshot = currentSnapshotOf(ledger);
  return snapshot ? withNormalizedFieldNames(snapshot) : null;
}

/** 可见、可录入的字段，按画布顺序（与表单校验的范围一致）。 */
function editableFields(form: FormConfig) {
  const fields: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    const candidates = item.kind === 'group' ? item.fields : [item.field];
    for (const field of candidates) {
      if (isEditableField(field)) {
        fields.push(field);
      }
    }
  }
  return fields;
}

/** 正式版表单中可见的自定义表格字段，按画布顺序（PRD 5.6）。 */
function visibleCustomTableFields(form: FormConfig): CustomTableField[] {
  const fields: CustomTableField[] = [];
  for (const item of visibleFormLayout(form)) {
    const candidates = item.kind === 'group' ? item.fields : [item.field];
    for (const field of candidates) {
      if (field.type === 'customTable') {
        fields.push(field);
      }
    }
  }
  return fields;
}

/** 只保留本次可见、可录入字段的值；未提交的字段沿用 base。 */
function pickEditableValues(
  form: FormConfig,
  values: FormValues,
  base: FormValues,
): FormValues {
  const next: FormValues = { ...base };
  for (const field of editableFields(form)) {
    if (Object.hasOwn(values, field.id)) {
      next[field.id] = values[field.id];
    }
  }
  return next;
}

function sameValues(left: FormValues, right: FormValues): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (JSON.stringify(left[key]) !== JSON.stringify(right[key])) {
      return false;
    }
  }
  return true;
}

/** 未删除 → 本台账 → 数据权限。 */
function visibleRecords(
  state: ReturnType<typeof getState>,
  ledgerId: ID,
): LedgerRecord[] {
  return state.records.filter(
    (record) =>
      !record.deleted &&
      record.ledgerId === ledgerId &&
      canSeeRecord(state, record),
  );
}

function categoryScope(
  snapshot: NonNullable<ReturnType<typeof publishedSnapshot>>,
) {
  const config = snapshot.list.category;
  if (!config) {
    return null;
  }
  const resolved = resolveCategoryNodes(
    snapshot,
    getState().platform.optionSources,
  );
  return resolved
    ? { resolved, scope: effectiveCountScope(config, resolved.hierarchical) }
    : null;
}

export const runtimeService: Pick<
  LedgerService,
  | 'getRuntimeMeta'
  | 'queryRecords'
  | 'getCategoryCounts'
  | 'getRecord'
  | 'saveRecord'
  | 'deleteRecord'
> = {
  getRuntimeMeta(code, terminal) {
    return run('getRuntimeMeta', () => {
      const state = getState();
      const ledger = state.ledgers.find((item) => item.code === code);
      if (!ledger || ledger.currentVersion === 0) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (!canEnterLedger(state, ledger, terminal)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_META);
      }
      const version = ledger.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (!version) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      const normalized = withNormalizedFieldNames(version.snapshot);
      // 涉及审批时，新增、编辑的字段可见与必填按开始节点的表单内容返回给界面。
      const snapshot = isApprovalInvolved(normalized)
        ? { ...normalized, form: effectiveFormFor(normalized, 'start').form }
        : normalized;
      return {
        ledger,
        version: { ...version, snapshot },
        terminal,
        allowedOps: allowedOps(state, ledger, terminal),
      };
    });
  },

  queryRecords(query) {
    return run('queryRecords', () => {
      const state = getState();
      const ledger = findLedger(state, query.ledgerId);
      const snapshot = publishedSnapshot(ledger);
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (!canEnterLedger(state, ledger, query.terminal)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_META);
      }

      let rows = visibleRecords(state, ledger.id);
      if (query.todoOnly) {
        const userId = state.demo.currentUserId;
        rows = rows.filter((record) => recordHasTodo(state, record.id, userId));
      }
      const category = categoryScope(snapshot);
      if (category && query.category !== 'all') {
        const known =
          query.category === 'uncategorized' ||
          category.resolved.nodes.some((node) => node.id === query.category);
        // 分类选择失效（节点已不存在）时按「全部」处理，由页面提示。
        if (known) {
          rows = rows.filter((record) =>
            matchCategory(
              record,
              query.category,
              category.resolved,
              category.scope,
            ),
          );
        }
      }

      for (const [refKey, value] of Object.entries(query.filters)) {
        rows = rows.filter((record) =>
          matchFilter(record, refKey, value, snapshot.form),
        );
      }

      rows = rows
        .slice()
        .sort((left, right) =>
          compareRecords(left, right, query.sort, snapshot.form),
        );

      const total = rows.length;
      const pageSize = Math.max(1, query.pageSize);
      const page = Math.max(1, query.page);
      const start = (page - 1) * pageSize;
      return { rows: rows.slice(start, start + pageSize), total };
    });
  },

  getCategoryCounts(query) {
    return run('getCategoryCounts', () => {
      const state = getState();
      const ledger = findLedger(state, query.ledgerId);
      const snapshot = publishedSnapshot(ledger);
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (!canEnterLedger(state, ledger, query.terminal)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_META);
      }
      const records = visibleRecords(state, ledger.id);
      const category = categoryScope(snapshot);
      if (!category) {
        return [
          { key: 'all', count: records.length },
          { key: 'uncategorized', count: records.length },
        ];
      }
      const counts = countCategories(
        records,
        category.resolved,
        category.scope,
      );
      const nodes = category.resolved.nodes
        .slice()
        .sort((left, right) =>
          left.order !== right.order
            ? left.order - right.order
            : left.id < right.id
              ? -1
              : 1,
        );
      return [
        { key: 'all', count: counts.all },
        ...nodes.map((node) => ({
          key: node.id,
          count: counts[node.id] ?? 0,
        })),
        { key: 'uncategorized', count: counts.uncategorized },
      ];
    });
  },

  getRecord(ledgerId, recordId) {
    return run('getRecord', () => {
      const state = getState();
      const ledger = findLedger(state, ledgerId);
      const snapshot = publishedSnapshot(ledger);
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (!canEnterLedger(state, ledger, 'web')) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_META);
      }
      const record = state.records.find(
        (item) =>
          item.id === recordId && item.ledgerId === ledgerId && !item.deleted,
      );
      if (!record) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
      }
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      return record;
    });
  },

  saveRecord(input) {
    return run('saveRecord', () => {
      const state = getState();
      const mode = input.recordId ? 'edit' : 'create';
      const ledger = findLedger(state, input.ledgerId);
      const snapshot = publishedSnapshot(ledger);
      if (
        !ledger ||
        !snapshot ||
        !canEnterLedger(state, ledger, input.terminal)
      ) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      const user = state.platform.users.find(
        (item) => item.id === state.demo.currentUserId,
      );
      if (!user) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      const ops = allowedOps(state, ledger, input.terminal);
      if (mode === 'create' ? !ops.includes('add') : !ops.includes('edit')) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }

      const existing =
        mode === 'edit'
          ? (state.records.find(
              (item) =>
                item.id === input.recordId &&
                item.ledgerId === input.ledgerId &&
                !item.deleted,
            ) ?? null)
          : null;
      if (mode === 'edit') {
        if (!existing) {
          throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
        }
        if (!canSeeRecord(state, existing)) {
          throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
        }
        const blockMessage = recordStageBlockMessage(state, existing);
        if (blockMessage) {
          throw new ServiceError('FORBIDDEN', blockMessage);
        }
        if (isApprovalInvolved(snapshot) && existing.sys.createBy !== user.id) {
          throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
        }
        if (input.baseRev !== existing.rev) {
          throw new ServiceError('CONFLICT', CONFLICT_RECORD);
        }
      }

      const approvalInvolved = isApprovalInvolved(snapshot);
      const effective = approvalInvolved
        ? effectiveFormFor(snapshot, 'start')
        : null;
      const relaxForm = approvalInvolved
        ? effectiveFormFor(snapshot, 'start', { relaxRequired: true }).form
        : snapshot.form;
      const editableIds = new Set(effective?.editableFieldIds ?? []);
      const form = effective ? effective.form : snapshot.form;
      let normalized: FormValues;
      if (approvalInvolved) {
        const allowedInput: FormValues = {};
        for (const [fieldId, value] of Object.entries(input.values)) {
          if (editableIds.has(fieldId)) {
            allowedInput[fieldId] = value;
          }
        }
        normalized = normalizeFormValues(form, allowedInput, mode);
      } else {
        normalized = normalizeFormValues(form, input.values, mode);
      }
      const saveBase: FormValues = approvalInvolved
        ? mode === 'edit' && existing
          ? { ...existing.values, ...normalized }
          : normalized
        : mode === 'edit' && existing
          ? pickEditableValues(form, normalized, existing.values)
          : pickEditableValues(form, normalized, {});
      const now = nowStr();
      const defaultsCtx = valueSourceCtxOf(
        state,
        snapshot.form,
        saveBase,
        user,
        now,
        existing,
      );
      const validateValues = applyAllConditionalDefaults(
        snapshot.form,
        saveBase,
        defaultsCtx,
      );
      const fieldErrors = validateFormValues(relaxForm, validateValues, {
        mode,
        optionSources: state.platform.optionSources,
        selectCtx: selectSourceCtxOf(state),
      });
      const rules = runSaveRules({
        state,
        ledger,
        form,
        mode,
        values: validateValues,
        existing,
        user,
        now,
      });
      if (rules.error) {
        throw rules.error;
      }
      Object.assign(fieldErrors, rules.fieldErrors);
      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(
          'VALIDATION',
          VALIDATION_SAVE,
          Object.entries(fieldErrors).map(([fieldId, message]) => ({
            tab: 'form' as const,
            target: fieldId,
            message,
          })),
        );
      }

      let saved: LedgerRecord | null = null;
      if (mode === 'edit' && existing) {
        const nextValues = validateValues;
        if (sameValues(nextValues, existing.values)) {
          // 主记录没有实际变更：系统字段保持不变（PRD 2.6）。
          return existing;
        }
        updateState((draft) => {
          const target = draft.records.find(
            (item) =>
              item.id === input.recordId &&
              item.ledgerId === input.ledgerId &&
              !item.deleted,
          );
          if (!target) {
            throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
          }
          target.values = deepClone(nextValues);
          target.sys.updateDeptId = user.deptId;
          target.sys.updateBy = user.id;
          target.sys.updateTime = now;
          target.sys.version = ledger.currentVersion;
          target.rev += 1;
          for (const [key, value] of Object.entries(rules.counterPatch)) {
            draft.serialCounters[key] = value;
          }
          saved = target;
        });
        if (!saved) {
          throw new ServiceError('FAILED', '保存失败，请重试');
        }
        return saved;
      }

      try {
        checkFault('initDetailRows');
      } catch {
        throw new ServiceError(
          'FAILED',
          '明细初始化失败，本条记录未创建，请重新保存。',
        );
      }

      const initialStatus = approvalInvolved
        ? (() => {
            const result = nextStatus(snapshot.workflow, { type: 'saveDraft' });
            return result.action === 'set' ? result.statusOptionId : null;
          })()
        : null;
      updateState((draft) => {
        const id = String(draft.sequences.recordId + 1);
        draft.sequences.recordId += 1;
        const record: LedgerRecord = {
          id,
          ledgerId: input.ledgerId,
          values: deepClone(validateValues) as Record<ID, FieldValue>,
          sys: {
            createDeptId: user.deptId,
            createBy: user.id,
            updateDeptId: user.deptId,
            updateBy: user.id,
            createTime: now,
            updateTime: now,
            businessNo: rules.sysPatch.businessNo ?? null,
            version: ledger.currentVersion,
            status: initialStatus,
            taskNodeName: null,
            taskAssignee: null,
            workflowInstanceId: null,
          },
          deleted: false,
          rev: 1,
        };
        for (const [key, value] of Object.entries(rules.counterPatch)) {
          draft.serialCounters[key] = value;
        }
        draft.records.push(record);
        // 新增时按正式版模板初始化明细；行 id 直接递增 generic 序列（T10 第 4 节）。
        const rowIdGen = () => {
          draft.sequences.generic += 1;
          return `detail-${draft.sequences.generic}`;
        };
        for (const field of visibleCustomTableFields(form)) {
          draft.detailRows.push(...rowsFromTemplate(field, id, now, rowIdGen));
        }
        saved = record;
      });
      if (!saved) {
        throw new ServiceError('FAILED', '保存失败，请重试');
      }
      return saved;
    });
  },

  deleteRecord(ledgerId, recordId) {
    return run('deleteRecord', () => {
      const state = getState();
      const ledger = findLedger(state, ledgerId);
      const snapshot = publishedSnapshot(ledger);
      if (!ledger || !snapshot) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_LEDGER);
      }
      if (
        !canEnterLedger(state, ledger, 'web') ||
        !allowedOps(state, ledger, 'web').includes('delete')
      ) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      const record = state.records.find(
        (item) =>
          item.id === recordId && item.ledgerId === ledgerId && !item.deleted,
      );
      if (!record) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_RECORD);
      }
      if (!canSeeRecord(state, record)) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      const blockMessage = recordStageBlockMessage(state, record);
      if (blockMessage) {
        throw new ServiceError('FORBIDDEN', blockMessage);
      }
      const user = state.platform.users.find(
        (item) => item.id === state.demo.currentUserId,
      );
      if (
        isApprovalInvolved(snapshot) &&
        (!user || record.sys.createBy !== user.id)
      ) {
        throw new ServiceError('FORBIDDEN', FORBIDDEN_WRITE);
      }
      updateState((draft) => {
        const target = draft.records.find(
          (item) =>
            item.id === recordId && item.ledgerId === ledgerId && !item.deleted,
        );
        if (target) {
          target.deleted = true;
        }
      });
    });
  },
};
