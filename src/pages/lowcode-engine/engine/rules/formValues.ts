/**
 * 运行端表单的取值规则（PRD 2.5、3.3、5.1）：纯函数。
 * 可见布局、新增初始值、保存前规范化与录入校验，配置端预览与运行端共用。
 */
import { ATTACHMENT_MAX_BYTES } from '../constants';
import { nowStr } from '../time';
import type {
  AttachmentValue,
  CategoryNode,
  DateTimeStr,
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  MapValue,
  OptionRef,
  OptionSource,
} from '../types';
import { checkDateCompare } from './dateCompare';
import { hiddenByLogic } from './logicRules';
import { isRichTextEmpty } from './richText';
import {
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
  selectSourceKey,
  selectSourceNeedsPlatformData,
} from './selectSource';
import {
  checkNumberValue,
  countChars,
  normalizeMultiLine,
  normalizeSingleLine,
  numberRangeText,
} from './valueRules';

export { validOptionItems } from './selectSource';

export type FormMode = 'create' | 'edit' | 'view';

export type FormValues = Record<ID, FieldValue>;

export interface FormLayoutGroup {
  kind: 'group';
  id: ID;
  name: string;
  fields: FieldConfig[];
}

export interface FormLayoutStandalone {
  kind: 'standalone';
  field: FieldConfig;
}

/** 字段是否在表单上可见：启用、未标记删除、未移出画布（PRD 5.1）。 */
export function isVisibleField(field: FieldConfig): boolean {
  return (
    field.status === 'enabled' &&
    !field.pendingDelete &&
    !field.removedFromCanvas
  );
}

/** 业务人员可录入的字段：系统字段与单据编号只读（PRD 2.6、5.1）。 */
export function isEditableField(field: FieldConfig): boolean {
  return field.type !== 'system' && field.type !== 'serialNo';
}

/** 按画布顺序展开可见字段；分组内一个可见字段都没有时整组不出现。 */
export function visibleFormLayout(
  form: FormConfig,
): Array<FormLayoutGroup | FormLayoutStandalone> {
  const layout: Array<FormLayoutGroup | FormLayoutStandalone> = [];
  for (const node of form.canvas) {
    if (node.kind === 'standalone') {
      const field = form.fields[node.fieldId];
      if (field && isVisibleField(field)) {
        layout.push({ kind: 'standalone', field });
      }
      continue;
    }
    const fields: FieldConfig[] = [];
    for (const fieldId of node.fieldIds) {
      const field = form.fields[fieldId];
      if (field && isVisibleField(field)) {
        fields.push(field);
      }
    }
    if (fields.length > 0) {
      layout.push({ kind: 'group', id: node.id, name: node.name, fields });
    }
  }
  return layout;
}

/** 可见、可录入字段，按画布顺序（独立组件也含在内）。 */
function visibleEditableFields(form: FormConfig): FieldConfig[] {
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

export function isOptionRefArray(
  value: FieldValue | undefined,
): value is OptionRef[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'label' in item &&
        'id' in item,
    )
  );
}

export function isAttachmentArray(
  value: FieldValue | undefined,
): value is AttachmentValue[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'fileName' in item &&
        'size' in item,
    )
  );
}

export function isMapValue(value: FieldValue | undefined): value is MapValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'points' in value
  );
}

function categoryNodesById(nodes: CategoryNode[]): Map<ID, CategoryNode> {
  return new Map(nodes.map((node) => [node.id, node]));
}

function categoryRefs(
  fieldId: ID,
  nodes: CategoryNode[],
  ids: ID[],
): OptionRef[] | null {
  const byId = categoryNodesById(nodes);
  const refs: OptionRef[] = [];
  for (const id of ids) {
    const node = byId.get(id);
    if (node) {
      refs.push({ sourceId: fieldId, id: node.id, label: node.label });
    }
  }
  return refs.length > 0 ? refs : null;
}

/** 单个字段的默认值（初值与逻辑表单隐藏后的回填共用）。 */
export function fieldDefaultValue(
  field: FieldConfig,
  selectCtx: SelectSourceCtx,
): FieldValue {
  switch (field.type) {
    case 'text':
    case 'textarea':
      return field.defaultValue === '' ? null : field.defaultValue;
    case 'number':
      return field.defaultValue;
    case 'datetime':
      return field.valueDefault.mode === 'manual' && field.defaultValue
        ? field.defaultValue
        : null;
    case 'select': {
      const sourceKey = selectSourceKey(field);
      if (sourceKey === null || field.defaultOptionIds.length === 0) {
        return null;
      }
      const byId = new Map(
        selectCandidates(field, selectCtx).items.map((item) => [item.id, item]),
      );
      const refs: OptionRef[] = [];
      for (const id of field.defaultOptionIds) {
        const item = byId.get(id);
        if (item) {
          refs.push({ sourceId: sourceKey, id: item.id, label: item.label });
        }
      }
      return refs.length > 0 ? refs : null;
    }
    case 'categoryTree':
      return categoryRefs(field.id, field.nodes, field.defaultOptionIds);
    default:
      return null;
  }
}

/** 新增表单的初始值，只包含可见、可录入的自定义字段（PRD 3.3「新增可带入默认值」）。 */
export function initialValues(
  form: FormConfig,
  optionSources: OptionSource[],
  selectCtx?: SelectSourceCtx,
): FormValues {
  const ctx = selectCtx ?? emptySelectSourceCtx(optionSources);
  const values: FormValues = {};
  for (const field of visibleEditableFields(form)) {
    values[field.id] = fieldDefaultValue(field, ctx);
  }
  return values;
}

/**
 * 保存前的规范化（PRD 2.5）：单行、多行文本清理首尾空白，处理后为空存 null；
 * 新增时「年月日」字段截掉时分。编辑旧记录不截，保留已存时分（PRD 5.1）。
 */
export function normalizeFormValues(
  form: FormConfig,
  values: FormValues,
  mode: 'create' | 'edit',
): FormValues {
  const next: FormValues = {};
  for (const [fieldId, value] of Object.entries(values)) {
    const field = form.fields[fieldId];
    if (!field) {
      next[fieldId] = value;
      continue;
    }
    if (field.type === 'text' && typeof value === 'string') {
      const normalized = normalizeSingleLine(value);
      next[fieldId] = normalized.length > 0 ? normalized : null;
      continue;
    }
    if (field.type === 'textarea' && typeof value === 'string') {
      const normalized = normalizeMultiLine(value);
      next[fieldId] = normalized.length > 0 ? normalized : null;
      continue;
    }
    if (
      field.type === 'datetime' &&
      field.format === 'date' &&
      mode === 'create' &&
      typeof value === 'string' &&
      value.length > 10
    ) {
      next[fieldId] = `${value.slice(0, 10)} 00:00:00`;
      continue;
    }
    next[fieldId] = value;
  }
  return next;
}

function isEmptyOptionValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function requiredTextMissing(
  field: FieldConfig,
  value: FieldValue | undefined,
): boolean {
  switch (field.type) {
    case 'text':
      return (
        typeof value !== 'string' || normalizeSingleLine(value).length === 0
      );
    case 'textarea':
      return (
        typeof value !== 'string' || normalizeMultiLine(value).length === 0
      );
    case 'number':
      return typeof value !== 'number';
    case 'datetime':
      return value === null || value === undefined || value === '';
    case 'select':
    case 'categoryTree':
    case 'attachment':
      return isEmptyOptionValue(value);
    case 'richText':
      return typeof value !== 'string' || isRichTextEmpty(value);
    case 'map':
      return !isMapValue(value) || value.points.length === 0;
    default:
      return false;
  }
}

function requiredMessage(field: FieldConfig): string {
  switch (field.type) {
    case 'select':
    case 'categoryTree':
    case 'datetime':
      return `请选择${field.name}`;
    case 'attachment':
      return `请上传${field.name}`;
    case 'map':
      return '请在地图上标点';
    default:
      return `请输入${field.name}`;
  }
}

function numberMessage(
  field: FieldConfig,
  value: FieldValue | undefined,
): string | undefined {
  if (field.type !== 'number' || typeof value !== 'number') {
    return undefined;
  }
  const error = checkNumberValue(value, field);
  if (!error) {
    return undefined;
  }
  const range = numberRangeText(field);
  const precision = field.allowDecimal
    ? `${range}，最多 2 位小数`
    : `${range} 的整数`;
  return `${field.name}须为${precision}，请修改后再保存`;
}

function textMessage(
  field: FieldConfig,
  value: FieldValue | undefined,
): string | undefined {
  if (field.type !== 'text' && field.type !== 'textarea') {
    return undefined;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized =
    field.type === 'text'
      ? normalizeSingleLine(value)
      : normalizeMultiLine(value);
  if (countChars(normalized) > field.maxLength) {
    return `${field.name}最多 ${field.maxLength} 个字符`;
  }
  return undefined;
}

function selectMessage(
  field: FieldConfig,
  value: FieldValue | undefined,
  selectCtx: SelectSourceCtx,
  hasPlatformData: boolean,
): string | undefined {
  if (field.type !== 'select' && field.type !== 'categoryTree') {
    return undefined;
  }
  const refs = isOptionRefArray(value) ? value : [];
  if (refs.length === 0) {
    return undefined;
  }
  if (field.type === 'select') {
    const sourceKey = selectSourceKey(field);
    if (sourceKey === null || refs.some((ref) => ref.sourceId !== sourceKey)) {
      return `${field.name}的选项已失效，请重新选择`;
    }
    // 缺平台数据时（服务端校验未传）只校验来源键，不校验候选项成员。
    if (!hasPlatformData && selectSourceNeedsPlatformData(field.sourceType)) {
      return undefined;
    }
    const validIds = new Set(
      selectCandidates(field, selectCtx).items.map((item) => item.id),
    );
    const valid = refs.every((ref) => validIds.has(ref.id));
    return valid ? undefined : `${field.name}的选项已失效，请重新选择`;
  }
  const valid = refs.every((ref) => {
    if (ref.sourceId !== field.id) {
      return false;
    }
    return field.nodes.some((node) => node.id === ref.id);
  });
  return valid ? undefined : `${field.name}的选项已失效，请重新选择`;
}

function attachmentMessage(
  field: FieldConfig,
  value: FieldValue | undefined,
): string | undefined {
  if (field.type !== 'attachment' || !isAttachmentArray(value)) {
    return undefined;
  }
  if (value.length > field.maxCount) {
    return `最多可上传 ${field.maxCount} 个文件，请减少后再提交`;
  }
  for (const file of value) {
    const ext = file.ext.toUpperCase();
    if (!field.accept.map((item) => item.toUpperCase()).includes(ext)) {
      return '不支持该文件格式，请选择支持的文件';
    }
    if (file.size > ATTACHMENT_MAX_BYTES) {
      return '文件超过单件大小限制，请重新选择';
    }
  }
  return undefined;
}

function mapMessage(
  field: FieldConfig,
  value: FieldValue | undefined,
): string | undefined {
  if (field.type !== 'map' || !isMapValue(value)) {
    return undefined;
  }
  if (value.points.length === 0) {
    return field.enablePoint ? '请在地图上标点' : '请在地图上标记范围';
  }
  if (value.mode === 'area' && value.points.length < 3) {
    return `${field.name}的范围至少需要 3 个点`;
  }
  return undefined;
}

/** 单字段的第一条错误；没有错误返回 undefined。 */
function fieldError(
  field: FieldConfig,
  value: FieldValue | undefined,
  selectCtx: SelectSourceCtx,
  hasPlatformData: boolean,
): string | undefined {
  if (field.required && requiredTextMissing(field, value)) {
    if (field.type === 'map' && field.enableArea && !field.enablePoint) {
      return '请在地图上标记范围';
    }
    return requiredMessage(field);
  }
  return (
    numberMessage(field, value) ??
    textMessage(field, value) ??
    selectMessage(field, value, selectCtx, hasPlatformData) ??
    attachmentMessage(field, value) ??
    mapMessage(field, value)
  );
}

/** validateFormValues 的上下文。 */
export interface ValidateFormCtx {
  mode: 'create' | 'edit';
  optionSources: OptionSource[];
  /**
   * 完整的选择器上下文。缺省时只能校验自定义选项与数据字典来源：
   * 人员/部门/13 种业务来源只校验来源键，不校验候选项成员。
   */
  selectCtx?: SelectSourceCtx;
  /** 业务时区当前时间；不传时取系统时间（PRD 5.4 VR-02）。 */
  now?: DateTimeStr;
}

/**
 * 录入校验：返回 fieldId → 第一条错误。只校验可见、可录入的字段；
 * 编辑旧记录也按当前配置完整校验所有可见可录入字段（PRD 5.1）。
 * 被逻辑表单隐藏的字段跳过校验（PRD 3.3「不显示、不校验」）。
 * 自定义表格的明细校验归 T15，这里跳过。
 */
export function validateFormValues(
  form: FormConfig,
  values: FormValues,
  ctx: ValidateFormCtx,
): Record<ID, string> {
  const errors: Record<ID, string> = {};
  const selectCtx = ctx.selectCtx ?? emptySelectSourceCtx(ctx.optionSources);
  const hidden = hiddenByLogic(form, values);
  for (const field of visibleEditableFields(form)) {
    if (field.type === 'customTable' || hidden.has(field.id)) {
      continue;
    }
    const message = fieldError(
      field,
      values[field.id],
      selectCtx,
      ctx.selectCtx !== undefined,
    );
    if (message) {
      errors[field.id] = message;
    }
  }
  // 日期比较（PRD 5.4 VR-01、VR-02）：已有错误或已隐藏的字段不覆盖。
  const dateErrors = checkDateCompare(form, values, ctx.now ?? nowStr());
  for (const [fieldId, message] of Object.entries(dateErrors)) {
    if (!errors[fieldId] && !hidden.has(fieldId)) {
      errors[fieldId] = message;
    }
  }
  return errors;
}

/** 供预览与运行端滚动定位：按画布顺序返回第一个出错字段。 */
export function firstErrorFieldId(
  form: FormConfig,
  errors: Record<ID, string>,
): ID | undefined {
  for (const field of visibleEditableFields(form)) {
    if (errors[field.id]) {
      return field.id;
    }
  }
  return undefined;
}
