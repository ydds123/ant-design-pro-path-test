/**
 * 字段属性的保存校验与发布校验（PRD 3.3、5.2、5.3、5.5）。
 * 纯函数，只看字段自身或与表单/选项来源的关系，不依赖 React 与 store。
 */
import type { ValidationIssue } from '../serviceContract';
import type {
  ConfigSnapshot,
  DateTimeField,
  FieldConfig,
  FormConfig,
  ID,
  OptionSource,
} from '../types';
import { canvasFieldIds } from './canvasOps';
import { validateConditionalDefaultsForPublish } from './conditionalDefaults';
import { validateSerialNoConfig } from './serialNo';
import {
  checkNumberValue,
  countChars,
  normalizeMultiLine,
  normalizeSingleLine,
} from './valueRules';

export type FieldPropKey =
  | 'name'
  | 'maxLength'
  | 'defaultValue'
  | 'intDigits'
  | 'unit'
  | 'refFieldId'
  | 'prefix'
  | 'suffix'
  | 'vars'
  | 'maxCount'
  | 'accept'
  | 'map'
  | 'sourceId'
  | 'defaultOptionIds'
  | 'conditionalDefaults';

export type FieldPropMessages = Partial<Record<FieldPropKey, string>>;

/** 字段名称 1–32 字符（PRD 3.3）。 */
export const FIELD_NAME_MAX = 32;

/** 单行文本字数上限 1–100，多行文本 1–2000。 */
export const TEXT_MAX_LENGTH = 100;
export const TEXTAREA_MAX_LENGTH = 2000;

/** 整数位数 1–10；附件数量 1–10。 */
export const NUMBER_INT_DIGITS_MAX = 10;
export const ATTACHMENT_COUNT_MAX = 10;

function isIntegerInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function validateFieldName(field: FieldConfig): string | undefined {
  const name = normalizeSingleLine(field.name);
  if (name.length === 0) {
    return '请输入字段名称';
  }
  if (countChars(name) > FIELD_NAME_MAX) {
    return `字段名称最多 ${FIELD_NAME_MAX} 个字符`;
  }
  return undefined;
}

/** 保存错误：只看字段自身，不依赖外部数据。 */
export function validateFieldForSave(field: FieldConfig): FieldPropMessages {
  const messages: FieldPropMessages = {};
  const nameError = validateFieldName(field);
  if (nameError) {
    messages.name = nameError;
  }

  switch (field.type) {
    case 'text': {
      if (!isIntegerInRange(field.maxLength, 1, TEXT_MAX_LENGTH)) {
        messages.maxLength = `请输入 1–${TEXT_MAX_LENGTH} 的整数`;
      } else if (
        countChars(normalizeSingleLine(field.defaultValue)) > field.maxLength
      ) {
        messages.defaultValue = '默认值不能超过字数限制';
      }
      break;
    }
    case 'textarea': {
      if (!isIntegerInRange(field.maxLength, 1, TEXTAREA_MAX_LENGTH)) {
        messages.maxLength = `请输入 1–${TEXTAREA_MAX_LENGTH} 的整数`;
      } else if (
        countChars(normalizeMultiLine(field.defaultValue)) > field.maxLength
      ) {
        messages.defaultValue = '默认值不能超过字数限制';
      }
      break;
    }
    case 'number': {
      const intDigitsValid = isIntegerInRange(
        field.intDigits,
        1,
        NUMBER_INT_DIGITS_MAX,
      );
      if (!intDigitsValid) {
        messages.intDigits = `请输入 1–${NUMBER_INT_DIGITS_MAX} 的整数`;
      }
      if (countChars(normalizeSingleLine(field.unit)) > 32) {
        messages.unit = '单位最多 32 个字符';
      }
      if (field.defaultValue !== null && intDigitsValid) {
        const error = checkNumberValue(field.defaultValue, field);
        // 负数只在不允许负数时作为发布提醒，不算保存错误。
        if (error && error.kind !== 'negative') {
          messages.defaultValue = error.message;
        }
      }
      break;
    }
    case 'datetime': {
      if (
        field.logic === 'normal' &&
        field.format === 'date' &&
        field.defaultValue
      ) {
        const time = field.defaultValue.split(' ')[1] ?? '';
        const [hour = '0', minute = '0', second = '0'] = time.split(':');
        if (
          Number(hour) !== 0 ||
          Number(minute) !== 0 ||
          Number(second) !== 0
        ) {
          messages.defaultValue = '默认值与显示格式不符，请重新选择';
        }
      }
      break;
    }
    case 'serialNo': {
      const serialErrors = validateSerialNoConfig(field);
      if (serialErrors.prefix) {
        messages.prefix = serialErrors.prefix;
      }
      if (serialErrors.suffix) {
        messages.suffix = serialErrors.suffix;
      }
      if (serialErrors.vars) {
        messages.vars = serialErrors.vars;
      }
      break;
    }
    case 'attachment': {
      if (!isIntegerInRange(field.maxCount, 1, ATTACHMENT_COUNT_MAX)) {
        messages.maxCount = `请输入 1–${ATTACHMENT_COUNT_MAX} 的整数`;
      }
      if (field.accept.length === 0) {
        messages.accept = '请至少选择一种支持类型';
      }
      break;
    }
    case 'map': {
      if (field.enablePoint && field.enableArea) {
        messages.map = '标点与标范围只能启用一项';
      }
      break;
    }
    default:
      break;
  }
  return messages;
}

/** 选项是否仍可作为候选：自身有效、可选，且其全部上级都有效。 */
function isOptionUsable(source: OptionSource, optionId: ID): boolean {
  const item = source.items.find((option) => option.id === optionId);
  if (!item) {
    return false;
  }
  if (!item.enabled || !item.selectable) {
    return false;
  }
  let parentId = item.parentId;
  const guard = new Set<ID>();
  while (parentId !== null && !guard.has(parentId)) {
    guard.add(parentId);
    const parent = source.items.find((option) => option.id === parentId);
    if (!parent) {
      return false;
    }
    if (!parent.enabled) {
      return false;
    }
    parentId = parent.parentId;
  }
  return true;
}

/** 画布上可作参考字段的日期时间字段：未停用、未标记删除，排除自身，按画布顺序。 */
export function dateRefCandidates(
  form: FormConfig,
  selfId: ID,
): DateTimeField[] {
  const result: DateTimeField[] = [];
  for (const fieldId of canvasFieldIds(form)) {
    const field = form.fields[fieldId];
    if (
      field &&
      field.type === 'datetime' &&
      field.id !== selfId &&
      field.status === 'enabled' &&
      !field.pendingDelete
    ) {
      result.push(field);
    }
  }
  return result;
}

/** 发布提醒：必填属性未填，或引用已失效。需要表单（参考字段）和选项来源。 */
export function validateFieldForPublish(
  field: FieldConfig,
  form: FormConfig,
  optionSources: OptionSource[],
): FieldPropMessages {
  const messages: FieldPropMessages = {};
  switch (field.type) {
    case 'select': {
      const source = field.sourceId
        ? optionSources.find((item) => item.id === field.sourceId)
        : undefined;
      if (!field.sourceId) {
        messages.sourceId = '请选择选项来源';
      } else if (!source?.enabled) {
        messages.sourceId = '选项来源已失效，请重新选择';
      } else if (
        field.defaultOptionIds.some(
          (optionId) => !isOptionUsable(source, optionId),
        )
      ) {
        messages.defaultOptionIds = '默认选项已失效，请重新选择';
      }
      const conditionalMessages = validateConditionalDefaultsForPublish(
        field,
        form,
        optionSources,
      );
      if (conditionalMessages.length > 0) {
        messages.conditionalDefaults = conditionalMessages.join('；');
      }
      break;
    }
    case 'categoryTree': {
      const conditionalMessages = validateConditionalDefaultsForPublish(
        field,
        form,
        optionSources,
      );
      if (conditionalMessages.length > 0) {
        messages.conditionalDefaults = conditionalMessages.join('；');
      }
      break;
    }
    case 'datetime': {
      if (field.logic === 'after' || field.logic === 'before') {
        if (!field.refFieldId) {
          messages.refFieldId = '请选择参考字段';
        } else if (
          !dateRefCandidates(form, field.id).some(
            (candidate) => candidate.id === field.refFieldId,
          )
        ) {
          messages.refFieldId =
            '参考日期字段已不可用，请重选参考字段或修改逻辑取值';
        }
      }
      break;
    }
    case 'number': {
      if (
        !field.allowNegative &&
        field.defaultValue !== null &&
        field.defaultValue < 0
      ) {
        messages.defaultValue = '不允许负数';
      }
      break;
    }
    case 'map': {
      if (!field.enablePoint && !field.enableArea) {
        messages.map = '请启用标点或标范围';
      }
      break;
    }
    default:
      break;
  }
  return messages;
}

/**
 * 供 T09：画布上未标记删除的字段逐个跑 validateFieldForPublish，
 * 每条结果转成 { tab: 'form', target: fieldId, message }。
 */
export function validateFormFieldsForPublish(
  snapshot: ConfigSnapshot,
  optionSources: OptionSource[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { form } = snapshot;
  for (const fieldId of canvasFieldIds(form)) {
    const field = form.fields[fieldId];
    if (!field || field.pendingDelete) {
      continue;
    }
    const messages = validateFieldForPublish(field, form, optionSources);
    for (const message of Object.values(messages)) {
      if (message) {
        issues.push({ tab: 'form', target: field.id, message });
      }
    }
  }
  return issues;
}
