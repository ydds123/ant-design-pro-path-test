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
import {
  canHaveDefault,
  canHaveRules,
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
  selectModeLocked,
} from './selectSource';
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
  | 'sourceType'
  | 'sourceId'
  | 'selectMode'
  | 'customOptions'
  | 'defaultOptionIds'
  | 'conditionalDefaults'
  | 'logicRules';

export type FieldPropMessages = Partial<Record<FieldPropKey, string>>;

/** 字段名称 1–32 字符（PRD 3.3）。 */
export const FIELD_NAME_MAX = 32;

/** 自定义选项名称 1–32 字符（契约 v1.2）。 */
export const CUSTOM_OPTION_NAME_MAX = 32;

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

/** 自定义选项名称校验：非空、≤32 字、同字段内不重名（契约 v1.2）。 */
function validateCustomOptions(field: FieldConfig): string | undefined {
  if (field.type !== 'select' || field.customOptions.length === 0) {
    return undefined;
  }
  const seen = new Set<string>();
  for (const option of field.customOptions) {
    const label = normalizeSingleLine(option.label);
    if (label.length === 0) {
      return '请输入选项名称';
    }
    if (countChars(label) > CUSTOM_OPTION_NAME_MAX) {
      return `选项名称最多 ${CUSTOM_OPTION_NAME_MAX} 个字符`;
    }
    if (seen.has(label)) {
      return '选项名称不能重复';
    }
    seen.add(label);
  }
  return undefined;
}

/** 逻辑表单规则的字段级校验（第 3 节的第 1、2、4 条文案）。 */
export function validateLogicRules(field: FieldConfig): string | undefined {
  if (field.type !== 'select' && field.type !== 'categoryTree') {
    return undefined;
  }
  const rules = field.logicRules ?? [];
  if (rules.length === 0) {
    return undefined;
  }
  for (const [index, rule] of rules.entries()) {
    if (rule.triggerOptionIds.length === 0) {
      return `第 ${index + 1} 条逻辑的"指定选项"不能为空`;
    }
  }
  for (const [index, rule] of rules.entries()) {
    if (rule.targetFieldIds.length === 0) {
      return `第 ${index + 1} 条逻辑的"目标字段"不能为空`;
    }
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
    case 'select': {
      const customError = validateCustomOptions(field);
      if (customError) {
        messages.customOptions = customError;
      }
      const logicError = validateLogicRules(field);
      if (logicError) {
        messages.logicRules = logicError;
      }
      break;
    }
    case 'categoryTree': {
      const logicError = validateLogicRules(field);
      if (logicError) {
        messages.logicRules = logicError;
      }
      break;
    }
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

/** 逻辑表单规则里指定的选项是否还作为当前来源的候选。 */
function logicTriggerMissing(
  field: FieldConfig,
  selectCtx: SelectSourceCtx,
): number | null {
  if (field.type !== 'select' && field.type !== 'categoryTree') {
    return null;
  }
  const validIds =
    field.type === 'select'
      ? new Set(selectCandidates(field, selectCtx).items.map((item) => item.id))
      : new Set(field.nodes.map((node) => node.id));
  for (const [index, rule] of (field.logicRules ?? []).entries()) {
    if (rule.triggerOptionIds.some((optionId) => !validIds.has(optionId))) {
      return index + 1;
    }
  }
  return null;
}

/**
 * 逻辑表单目标字段是否仍可录入：画布上、启用、非系统字段/单据编号、非本字段。
 * 目标字段「待删除」不拦截发布：发布写入时会把该目标从规则里裁剪掉，
 * 规则没有目标后整条删除（PRD 5.1「发布后清除关联」，FX3 第 2 节）。
 */
function logicTargetMissing(
  field: FieldConfig,
  form: FormConfig,
): string | undefined {
  if (field.type !== 'select' && field.type !== 'categoryTree') {
    return undefined;
  }
  for (const rule of field.logicRules ?? []) {
    for (const targetId of rule.targetFieldIds) {
      const target = form.fields[targetId];
      if (target?.pendingDelete) {
        continue;
      }
      const onCanvas = canvasFieldIds(form).includes(targetId);
      const usable =
        target &&
        target.id !== field.id &&
        target.status === 'enabled' &&
        !target.removedFromCanvas &&
        target.type !== 'system' &&
        target.type !== 'serialNo' &&
        onCanvas;
      if (!usable) {
        return `逻辑表单引用的${target?.name ?? targetId}已不可用，请重新选择或取消该规则`;
      }
    }
  }
  return undefined;
}

/** 发布提醒：必填属性未填，或引用已失效。需要表单（参考字段）和选择器上下文。 */
export function validateFieldForPublish(
  field: FieldConfig,
  form: FormConfig,
  selectCtx: SelectSourceCtx,
): FieldPropMessages {
  const messages: FieldPropMessages = {};
  switch (field.type) {
    case 'select': {
      if (field.sourceType === null) {
        messages.sourceType = '请选择选项来源';
      } else if (field.sourceType === 'dict') {
        const source = field.sourceId
          ? selectCtx.optionSources.find((item) => item.id === field.sourceId)
          : undefined;
        if (!field.sourceId) {
          messages.sourceId = '请选择选项来源';
        } else if (!source?.enabled) {
          messages.sourceId = '选项来源已失效，请重新选择';
        }
      } else if (field.sourceType === 'custom') {
        const enabledOptions = field.customOptions.filter(
          (option) => option.enabled,
        );
        if (enabledOptions.length === 0) {
          messages.customOptions = '请至少保留一个启用的选项';
        }
      }
      const locked = selectModeLocked(field.sourceType);
      if (locked && field.selectMode !== locked) {
        messages.selectMode = '区域只能单选';
      }
      if (
        canHaveDefault(field.sourceType) &&
        field.defaultOptionIds.length > 0
      ) {
        const validIds = new Set(
          selectCandidates(field, selectCtx).items.map((item) => item.id),
        );
        if (
          field.defaultOptionIds.some((optionId) => !validIds.has(optionId))
        ) {
          messages.defaultOptionIds = '默认选项已失效，请重新选择';
        }
      }
      if (canHaveRules(field.sourceType)) {
        const conditionalMessages = validateConditionalDefaultsForPublish(
          field,
          form,
          selectCtx,
        );
        if (conditionalMessages.length > 0) {
          messages.conditionalDefaults = conditionalMessages.join('；');
        }
        const missingTrigger = logicTriggerMissing(field, selectCtx);
        if (missingTrigger !== null) {
          messages.logicRules = `逻辑表单第 ${missingTrigger} 条的"指定选项"已失效，请重新选择`;
        }
      }
      const missingTarget = logicTargetMissing(field, form);
      if (missingTarget) {
        messages.logicRules = messages.logicRules
          ? `${messages.logicRules}；${missingTarget}`
          : missingTarget;
      }
      break;
    }
    case 'categoryTree': {
      const conditionalMessages = validateConditionalDefaultsForPublish(
        field,
        form,
        selectCtx,
      );
      if (conditionalMessages.length > 0) {
        messages.conditionalDefaults = conditionalMessages.join('；');
      }
      const missingTrigger = logicTriggerMissing(field, selectCtx);
      if (missingTrigger !== null) {
        messages.logicRules = `逻辑表单第 ${missingTrigger} 条的"指定选项"已失效，请重新选择`;
      }
      const missingTarget = logicTargetMissing(field, form);
      if (missingTarget) {
        messages.logicRules = messages.logicRules
          ? `${messages.logicRules}；${missingTarget}`
          : missingTarget;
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
 * 发布流水线只传 optionSources 时，人员/部门/业务来源只做来源级校验。
 */
export function validateFormFieldsForPublish(
  snapshot: ConfigSnapshot,
  optionSources: OptionSource[],
  selectCtx?: SelectSourceCtx,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const ctx = selectCtx ?? emptySelectSourceCtx(optionSources);
  const { form } = snapshot;
  for (const fieldId of canvasFieldIds(form)) {
    const field = form.fields[fieldId];
    if (!field || field.pendingDelete) {
      continue;
    }
    const messages = validateFieldForPublish(field, form, ctx);
    for (const message of Object.values(messages)) {
      if (message) {
        issues.push({ tab: 'form', target: field.id, message });
      }
    }
  }
  return issues;
}
