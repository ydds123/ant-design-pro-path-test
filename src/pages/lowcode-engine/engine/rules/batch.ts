/**
 * 批量操作规则（PRD 3.4「开启表单批量操作并配置字段」、5.7）：纯函数。
 * 配置端候选、运行端有效字段与批量值校验；APP 端（T18）复用。
 */
import { SYSTEM_FIELDS } from '../constants';
import type {
  FieldConfig,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  ListConfig,
  OptionSource,
  Terminal,
} from '../types';
import {
  type FormValues,
  isEditableField,
  validateFormValues,
  visibleFormLayout,
} from './formValues';
import type { SelectSourceCtx } from './selectSource';

/** 配置弹窗里每个候选的状态，决定是否可勾选与置灰原因。 */
export type BatchCandidateState =
  | 'available'
  | 'system'
  | 'disabled'
  | 'unique'
  | 'noColumn'
  | 'unsupported';

export interface BatchCandidate {
  ref: FieldRef;
  name: string;
  state: BatchCandidateState;
}

export interface BatchCandidateGroup {
  group: string;
  items: BatchCandidate[];
}

/** 可批量修改的字段类型（PRD 5.7；其余显示「不支持批量」）。 */
const BATCHABLE_TYPES: ReadonlySet<FieldConfig['type']> = new Set<
  FieldConfig['type']
>(['text', 'textarea', 'number', 'datetime', 'select', 'categoryTree']);

function isUniqueText(field: FieldConfig): boolean {
  return (field.type === 'text' || field.type === 'textarea') && field.unique;
}

function hasReadyColumn(field: FieldConfig): boolean {
  return (
    field.binding.kind === 'column' && field.binding.columnStatus === 'ready'
  );
}

/** 单个表单字段在配置弹窗中的状态。 */
function candidateState(field: FieldConfig): BatchCandidateState {
  if (field.status === 'disabled') {
    return 'disabled';
  }
  if (!BATCHABLE_TYPES.has(field.type)) {
    return 'unsupported';
  }
  if (isUniqueText(field)) {
    return 'unique';
  }
  if (!hasReadyColumn(field)) {
    return 'noColumn';
  }
  return 'available';
}

/**
 * 配置弹窗的候选（PRD 3.4）：先「系统默认字段」12 项（含「版本」），
 * 再按画布分组列出表单字段；待删除、已移出画布与系统字段不进表单分组。
 */
export function batchConfigCandidates(form: FormConfig): BatchCandidateGroup[] {
  const groups: BatchCandidateGroup[] = [
    {
      group: '系统默认字段',
      items: SYSTEM_FIELDS.map((meta) => ({
        ref: { kind: 'system', key: meta.key },
        name: meta.label,
        state: 'system',
      })),
    },
  ];

  for (const node of form.canvas) {
    if (node.kind !== 'group') {
      continue;
    }
    const items: BatchCandidate[] = [];
    for (const fieldId of node.fieldIds) {
      const field = form.fields[fieldId];
      if (!field || field.type === 'system') {
        continue;
      }
      if (field.pendingDelete || field.removedFromCanvas) {
        continue;
      }
      items.push({
        ref: { kind: 'field', fieldId },
        name: field.name,
        state: candidateState(field),
      });
    }
    if (items.length > 0) {
      groups.push({ group: node.name, items });
    }
  }
  return groups;
}

/** 运行端有效：启用、可录入、可批改类型、已建列、非唯一文本。 */
function isEffectiveBatchField(field: FieldConfig): boolean {
  if (field.status !== 'enabled' || field.pendingDelete) {
    return false;
  }
  if (field.removedFromCanvas || !isEditableField(field)) {
    return false;
  }
  if (!BATCHABLE_TYPES.has(field.type) || isUniqueText(field)) {
    return false;
  }
  return hasReadyColumn(field);
}

/**
 * 运行端有效字段（PRD 5.7 第 1 条）：按正式表单顺序，取该端白名单中
 * 启用、未待删除、可录入、已建列、非唯一文本的自定义字段。
 */
export function effectiveBatchFields(
  form: FormConfig,
  list: ListConfig,
  terminal: Terminal,
): FieldConfig[] {
  const whitelist = new Set<ID>(list.batchWhitelist[terminal] ?? []);
  if (whitelist.size === 0) {
    return [];
  }
  const result: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      if (whitelist.has(field.id) && isEffectiveBatchField(field)) {
        result.push(field);
      }
    }
  }
  return result;
}

/** 空值：null／undefined／纯空白文本／空数组；批量操作不提交空值。 */
export function isEmptyBatchValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim().length === 0;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

/**
 * 批量值校验只针对实际填写的字段（空即不提交）：
 * 复用 validateFormValues 的单字段规则，但关闭必填与日期比较
 * （日期比较在 service 中按合并后的整条记录逐条执行）。
 */
export function validateBatchValues(
  form: FormConfig,
  values: FormValues,
  optionSources: OptionSource[],
  selectCtx?: SelectSourceCtx,
): Record<ID, string> {
  const filled: FormValues = {};
  for (const [fieldId, value] of Object.entries(values)) {
    if (!form.fields[fieldId] || isEmptyBatchValue(value)) {
      continue;
    }
    filled[fieldId] = value;
  }
  if (Object.keys(filled).length === 0) {
    return {};
  }

  const neutralFields: Record<ID, FieldConfig> = {};
  for (const [fieldId, field] of Object.entries(form.fields)) {
    neutralFields[fieldId] = neutralizeField(field);
  }
  const neutralForm: FormConfig = {
    canvas: form.canvas,
    fields: neutralFields,
  };
  const errors = validateFormValues(neutralForm, filled, {
    mode: 'edit',
    optionSources,
    selectCtx,
  });

  const result: Record<ID, string> = {};
  for (const fieldId of Object.keys(filled)) {
    if (errors[fieldId]) {
      result[fieldId] = errors[fieldId];
    }
  }
  return result;
}

/**
 * 去掉必填与日期比较，只保留单字段取值规则。
 * 逻辑表单的目标字段仍可批量修改：批量不计算显隐，因此清空规则。
 */
function neutralizeField(field: FieldConfig): FieldConfig {
  if (
    field.type === 'datetime' &&
    (field.range.min !== null || field.range.max !== null)
  ) {
    return { ...field, required: false, range: { min: null, max: null } };
  }
  if (
    (field.type === 'select' || field.type === 'categoryTree') &&
    (field.logicRules?.length ?? 0) > 0
  ) {
    return { ...field, required: false, logicRules: [] };
  }
  if (field.required) {
    return { ...field, required: false };
  }
  return field;
}
