/**
 * 取值来源（契约 v2.2）：条件默认与节点默认值共用的纯函数。
 * 负责来源种类与字段候选、运行时取值、以及发布校验的问题提示。
 * 不依赖 React 与 store。
 */
import { nowStr } from '../time';
import type {
  BusinessSourceType,
  Dept,
  FieldConfig,
  FieldRef,
  FieldValue,
  FormConfig,
  ID,
  OptionItem,
  OptionRef,
  OptionSource,
  Role,
  SelectField,
  SystemFieldKey,
  User,
  ValueAssignment,
  ValueSource,
} from '../types';
import { type FormValues, isVisibleField } from './formValues';
import {
  emptyBusinessData,
  type SelectSourceCtx,
  selectCandidates,
  selectSourceKey,
} from './selectSource';

/** 可作为赋值目标的字段类型：非系统、非单据编号、非自定义表格、非附件、非富文本、非地图、非分类树。 */
const TARGET_TYPES = new Set<FieldConfig['type']>([
  'text',
  'textarea',
  'number',
  'datetime',
  'select',
]);

/** 文本目标可用的系统字段：创建人、修改人（姓名）、创建部门、修改部门（名称）、业务编号。 */
const TEXT_SYSTEM_SOURCES: SystemFieldKey[] = [
  'createBy',
  'updateBy',
  'createDept',
  'updateDept',
  'businessNo',
];

/** 日期目标可用的系统字段：创建时间、最近更新时间。 */
const DATETIME_SYSTEM_SOURCES: SystemFieldKey[] = ['createTime', 'updateTime'];

export type ValueSourceKind = ValueSource['kind'];

export const VALUE_SOURCE_KIND_LABELS: Record<ValueSourceKind, string> = {
  field: '字段',
  currentUser: '当前操作人',
  currentDept: '当前部门',
  now: '当前时间',
  fixed: '固定值',
};

/** 取值来源候选（字段列表用于 kind=field 的第二段选择）。 */
export interface ValueSourceCandidates {
  kinds: ValueSourceKind[];
  fields: FieldRef[];
}

/** 平台数据容器：只取取值来源需要的部分，便于在纯函数与测试间传递。 */
export interface ValueSourcePlatform {
  optionSources?: OptionSource[];
  businessData?: Record<BusinessSourceType, OptionItem[]>;
  users?: User[];
  depts?: Dept[];
  roles?: Role[];
}

/** 取值来源运行时上下文：当前用户、当前时间、表单当前值与平台数据。 */
export interface ValueSourceCtx extends ValueSourcePlatform {
  form: FormConfig;
  values: FormValues;
  sysValues?: Partial<Record<SystemFieldKey, FieldValue>>;
  currentUser?: User | null;
  currentDept?: Dept | null;
  now?: string;
}

/** 表单草稿里的来源：允许 kind 已选但第二段尚未选完。 */
export interface ValueSourceDraft {
  kind: ValueSourceKind;
  ref?: FieldRef;
  value?: FieldValue;
}

function canvasFields(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  const collect = (fieldId: ID) => {
    const field = form.fields[fieldId];
    if (field) {
      fields.push(field);
    }
  };
  for (const node of form.canvas) {
    if (node.kind === 'standalone') {
      collect(node.fieldId);
      continue;
    }
    for (const fieldId of node.fieldIds) {
      collect(fieldId);
    }
  }
  return fields;
}

function systemSourceKeys(target: FieldConfig): SystemFieldKey[] {
  if (target.type === 'text') {
    return TEXT_SYSTEM_SOURCES;
  }
  if (target.type === 'datetime') {
    return DATETIME_SYSTEM_SOURCES;
  }
  return [];
}

/**
 * 选择器字段作为来源时的兼容规则（FX12）：
 * 目标是选择器时，来源可以是同一来源类型的选择器字段。
 * - 企业员工、企业部门、同一业务来源：sourceType 相同即可；
 * - 同一字典：sourceType='dict' 且字典 id 相同；
 * - 自定义选项：要求来源是同一个字段（等于不能跨字段，已在调用前排除目标自身）。
 * 多选目标可以接受单选来源，单选目标接受多选来源时只取第一个（取值时处理）。
 */
function isCompatibleSelectSource(
  target: SelectField,
  source: FieldConfig,
): boolean {
  if (source.type !== 'select') {
    return false;
  }
  if (target.sourceType === null || source.sourceType === null) {
    return false;
  }
  if (target.sourceType !== source.sourceType) {
    return false;
  }
  if (target.sourceType === 'custom') {
    return source.id === target.id;
  }
  if (target.sourceType === 'dict') {
    return target.sourceId !== null && source.sourceId === target.sourceId;
  }
  return true;
}

/** 自定义字段是否可作为目标的来源。 */
function isCompatibleCustomSource(
  target: FieldConfig,
  source: FieldConfig,
): boolean {
  if (source.id === target.id || !isVisibleField(source)) {
    return false;
  }
  switch (target.type) {
    case 'text':
      return source.type === 'text' || source.type === 'textarea';
    case 'textarea':
      return source.type === 'text' || source.type === 'textarea';
    case 'number':
      return source.type === 'number';
    case 'datetime':
      return source.type === 'datetime';
    case 'select':
      return isCompatibleSelectSource(target, source);
    default:
      return false;
  }
}

/**
 * 来源候选：与目标类型相容的自定义字段及系统字段，排除目标自身；
 * 自定义字段按画布顺序在前，系统字段按画布顺序在后（沿用原 conditionalDefaults 规则）。
 */
export function sourceCandidates(
  form: FormConfig,
  target: FieldConfig,
): FieldRef[] {
  if (!TARGET_TYPES.has(target.type)) {
    return [];
  }
  const custom: FieldRef[] = [];
  const system: FieldRef[] = [];
  const allowedSystemKeys = systemSourceKeys(target);
  for (const field of canvasFields(form)) {
    if (field.type === 'system') {
      if (
        isVisibleField(field) &&
        allowedSystemKeys.includes(field.systemKey)
      ) {
        system.push({ kind: 'system', key: field.systemKey });
      }
      continue;
    }
    if (isCompatibleCustomSource(target, field)) {
      custom.push({ kind: 'field', fieldId: field.id });
    }
  }
  return [...custom, ...system];
}

export function fieldRefLabel(ref: FieldRef, form: FormConfig): string {
  if (ref.kind === 'system') {
    return SYSTEM_FIELD_LABEL_FALLBACK[ref.key] ?? ref.key;
  }
  return form.fields[ref.fieldId]?.name ?? ref.fieldId;
}

const SYSTEM_FIELD_LABEL_FALLBACK: Record<SystemFieldKey, string> = {
  id: '记录 ID',
  createDept: '创建部门',
  createBy: '创建人',
  updateDept: '修改部门',
  updateBy: '修改人',
  createTime: '创建时间',
  updateTime: '最近编辑时间',
  businessNo: '业务编号',
  status: '流程状态',
  taskNodeName: '当前节点',
  taskAssignee: '当前任务节点办理人',
  version: '数据版本',
};

export function sameFieldRef(left: FieldRef, right: FieldRef): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === 'system' && right.kind === 'system') {
    return left.key === right.key;
  }
  if (left.kind === 'field' && right.kind === 'field') {
    return left.fieldId === right.fieldId;
  }
  return false;
}

export function fieldRefKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `field:${ref.fieldId}`;
}

function isPersonSelect(
  target: FieldConfig,
): target is SelectField & { sourceType: 'employee' | 'mixPerson' } {
  return (
    target.type === 'select' &&
    (target.sourceType === 'employee' || target.sourceType === 'mixPerson')
  );
}

function isDeptSelect(
  target: FieldConfig,
): target is SelectField & { sourceType: 'dept' | 'deptOrCompany' } {
  return (
    target.type === 'select' &&
    (target.sourceType === 'dept' || target.sourceType === 'deptOrCompany')
  );
}

function isFixedSelect(target: FieldConfig): target is SelectField {
  return (
    target.type === 'select' &&
    (target.sourceType === 'custom' || target.sourceType === 'dict')
  );
}

export function isFixedValueTarget(target: FieldConfig): boolean {
  return (
    target.type === 'text' ||
    target.type === 'textarea' ||
    target.type === 'number' ||
    target.type === 'datetime' ||
    isFixedSelect(target)
  );
}

/** 某种来源是否与目标字段类型兼容（不含具体字段/固定值内容）。 */
export function isValueSourceKindCompatible(
  kind: ValueSourceKind,
  target: FieldConfig,
): boolean {
  if (!TARGET_TYPES.has(target.type)) {
    return false;
  }
  switch (kind) {
    case 'field':
      return true;
    case 'currentUser':
      return (
        isPersonSelect(target) ||
        target.type === 'text' ||
        target.type === 'textarea'
      );
    case 'currentDept':
      return (
        isDeptSelect(target) ||
        target.type === 'text' ||
        target.type === 'textarea'
      );
    case 'now':
      return target.type === 'datetime';
    case 'fixed':
      return isFixedValueTarget(target);
  }
}

/**
 * 某个目标字段可选的来源种类与字段列表。
 * 只列出与目标类型兼容的种类；字段候选沿用 sourceCandidates 规则。
 */
export function valueSourceCandidates(
  target: FieldConfig,
  form: FormConfig,
  platform?: ValueSourcePlatform,
): ValueSourceCandidates {
  void platform;
  if (!TARGET_TYPES.has(target.type)) {
    return { kinds: [], fields: [] };
  }
  const fields = sourceCandidates(form, target);
  const kinds: ValueSourceKind[] = [];
  if (fields.length > 0) {
    kinds.push('field');
  }
  if (isValueSourceKindCompatible('currentUser', target)) {
    kinds.push('currentUser');
  }
  if (isValueSourceKindCompatible('currentDept', target)) {
    kinds.push('currentDept');
  }
  if (isValueSourceKindCompatible('now', target)) {
    kinds.push('now');
  }
  if (isValueSourceKindCompatible('fixed', target)) {
    kinds.push('fixed');
  }
  return { kinds, fields };
}

function isOptionRefArrayValue(
  value: FieldValue | undefined,
): value is OptionRef[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'id' in item &&
        'label' in item &&
        'sourceId' in item,
    )
  );
}

/** 固定值与目标类型是否相容（草稿阶段用；未填值不视为不兼容）。 */
export function isFixedValueCompatible(
  target: FieldConfig,
  value: FieldValue | undefined,
): boolean {
  if (value === undefined) {
    return true;
  }
  switch (target.type) {
    case 'text':
    case 'textarea':
      return value === null || typeof value === 'string';
    case 'number':
      return (
        value === null || (typeof value === 'number' && Number.isFinite(value))
      );
    case 'datetime':
      return value === null || typeof value === 'string';
    case 'select':
      if (!isFixedSelect(target)) {
        return false;
      }
      return (
        value === null ||
        (Array.isArray(value) &&
          value.every(
            (item) =>
              typeof item === 'object' &&
              item !== null &&
              'id' in item &&
              'label' in item,
          ))
      );
    default:
      return false;
  }
}

/** 草稿来源（种类 + 已选值）与目标字段是否兼容。 */
export function isValueSourceDraftCompatible(
  source: ValueSourceDraft | undefined,
  target: FieldConfig,
  form: FormConfig,
  platform?: ValueSourcePlatform,
): boolean {
  if (!source) {
    return false;
  }
  const candidates = valueSourceCandidates(target, form, platform);
  if (!candidates.kinds.includes(source.kind)) {
    return false;
  }
  if (source.kind === 'field') {
    return Boolean(
      source.ref &&
        candidates.fields.some((candidate) =>
          sameFieldRef(candidate, source.ref as FieldRef),
        ),
    );
  }
  if (source.kind === 'fixed') {
    return isFixedValueCompatible(target, source.value);
  }
  return true;
}

/** 已完成的草稿来源是否合法（种类兼容且第二段已选）。 */
export function isValueSourceDraftComplete(
  source: ValueSourceDraft | undefined,
): source is ValueSourceDraft & ValueSource {
  if (!source) {
    return false;
  }
  if (source.kind === 'field') {
    return Boolean(source.ref);
  }
  if (source.kind === 'fixed') {
    return source.value !== undefined && source.value !== null;
  }
  return true;
}

export function draftToValueSource(
  source: ValueSourceDraft,
): ValueSource | undefined {
  if (!isValueSourceDraftComplete(source)) {
    return undefined;
  }
  switch (source.kind) {
    case 'field':
      return { kind: 'field', ref: source.ref as FieldRef };
    case 'currentUser':
      return { kind: 'currentUser' };
    case 'currentDept':
      return { kind: 'currentDept' };
    case 'now':
      return { kind: 'now' };
    case 'fixed':
      return { kind: 'fixed', value: source.value as FieldValue };
  }
}

export function valueSourceToDraft(source: ValueSource): ValueSourceDraft {
  if (source.kind === 'field') {
    return { kind: 'field', ref: source.ref };
  }
  if (source.kind === 'fixed') {
    return { kind: 'fixed', value: source.value };
  }
  return { kind: source.kind };
}

/** 来源的展示名称；固定值展示当前配置的值摘要。 */
export function valueSourceLabel(
  source: ValueSource,
  form: FormConfig,
): string {
  if (source.kind === 'field') {
    return fieldRefLabel(source.ref, form);
  }
  if (source.kind !== 'fixed') {
    return VALUE_SOURCE_KIND_LABELS[source.kind];
  }
  const value = source.value;
  if (value === null || value === undefined) {
    return '固定值';
  }
  if (Array.isArray(value)) {
    const labels = value
      .map((item) =>
        typeof item === 'object' && item !== null && 'label' in item
          ? String(item.label)
          : String(item),
      )
      .filter((label) => label.length > 0);
    return labels.length > 0 ? labels.join('、') : '固定值';
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '固定值';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '固定值';
}

function selectCtxOf(ctx: ValueSourceCtx): SelectSourceCtx {
  return {
    optionSources: ctx.optionSources ?? [],
    businessData: ctx.businessData ?? emptyBusinessData(),
    users: ctx.users ?? [],
    depts: ctx.depts ?? [],
    roles: ctx.roles ?? [],
  };
}

function isEmptyValue(value: FieldValue | undefined): boolean {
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

function validSelectableItems(
  target: SelectField,
  ctx: ValueSourceCtx,
): OptionItem[] {
  return selectCandidates(target, selectCtxOf(ctx)).items.filter(
    (item) => item.selectable,
  );
}

/** 目标为选择器时，把来源选项规范化为合法候选（单选只取第一个）。 */
function canonicalSelectRefs(
  target: SelectField,
  value: FieldValue | undefined,
  ctx: ValueSourceCtx,
): OptionRef[] | undefined {
  const sourceKey = selectSourceKey(target);
  if (sourceKey === null) {
    return undefined;
  }
  const items = validSelectableItems(target, ctx);
  if (items.length === 0) {
    return undefined;
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  let ids: ID[] = [];
  if (isOptionRefArrayValue(value)) {
    if (value.some((ref) => ref.sourceId !== sourceKey)) {
      return undefined;
    }
    ids = value.map((ref) => ref.id);
  } else if (Array.isArray(value)) {
    ids = value
      .map((item) =>
        typeof item === 'object' && item !== null && 'id' in item
          ? String(item.id)
          : null,
      )
      .filter((id): id is ID => id !== null);
  }
  const refs: OptionRef[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (item) {
      refs.push({ sourceId: sourceKey, id: item.id, label: item.label });
    }
  }
  if (refs.length === 0) {
    return undefined;
  }
  return target.selectMode === 'single' ? [refs[0]] : refs;
}

function resolveFieldCopy(
  source: Extract<ValueSource, { kind: 'field' }>,
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  const candidates = sourceCandidates(ctx.form, target);
  if (!candidates.some((candidate) => sameFieldRef(candidate, source.ref))) {
    return undefined;
  }
  const raw =
    source.ref.kind === 'system'
      ? ctx.sysValues?.[source.ref.key]
      : ctx.values[source.ref.fieldId];
  if (raw === null || raw === undefined || isEmptyValue(raw)) {
    return undefined;
  }
  switch (target.type) {
    case 'text':
    case 'textarea':
      return typeof raw === 'string' && raw.trim().length > 0 ? raw : undefined;
    case 'number':
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
    case 'datetime':
      return typeof raw === 'string' && raw.trim().length > 0 ? raw : undefined;
    case 'select':
      return canonicalSelectRefs(target, raw, ctx);
    default:
      return undefined;
  }
}

function resolveCurrentUser(
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  const user = ctx.currentUser;
  if (!user || user.enabled === false) {
    return undefined;
  }
  if (target.type === 'text' || target.type === 'textarea') {
    return user.name.trim().length > 0 ? user.name : undefined;
  }
  if (!isPersonSelect(target)) {
    return undefined;
  }
  const sourceKey = selectSourceKey(target);
  if (sourceKey === null) {
    return undefined;
  }
  if (target.sourceType === 'employee') {
    const matched = validSelectableItems(target, ctx).some(
      (item) => item.id === user.id,
    );
    if (!matched) {
      return undefined;
    }
  }
  return [{ sourceId: sourceKey, id: user.id, label: user.name }];
}

function resolveCurrentDept(
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  const depts = ctx.depts ?? [];
  const dept =
    ctx.currentDept ??
    (ctx.currentUser
      ? (depts.find((item) => item.id === ctx.currentUser?.deptId) ?? null)
      : null);
  if (!dept || dept.enabled === false) {
    return undefined;
  }
  if (target.type === 'text' || target.type === 'textarea') {
    return dept.name.trim().length > 0 ? dept.name : undefined;
  }
  if (!isDeptSelect(target)) {
    return undefined;
  }
  const sourceKey = selectSourceKey(target);
  if (sourceKey === null) {
    return undefined;
  }
  if (target.sourceType === 'dept') {
    const matched = validSelectableItems(target, ctx).some(
      (item) => item.id === dept.id,
    );
    if (!matched) {
      return undefined;
    }
  }
  return [{ sourceId: sourceKey, id: dept.id, label: dept.name }];
}

function resolveNow(
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  if (target.type !== 'datetime') {
    return undefined;
  }
  const now = ctx.now ?? nowStr();
  if (typeof now !== 'string' || now.trim().length === 0) {
    return undefined;
  }
  return target.format === 'date' ? now.slice(0, 10) : now;
}

function resolveFixed(
  source: Extract<ValueSource, { kind: 'fixed' }>,
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  const value = source.value;
  if (value === null || value === undefined) {
    return undefined;
  }
  switch (target.type) {
    case 'text':
    case 'textarea':
      return typeof value === 'string' && value.trim().length > 0
        ? value
        : undefined;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? value
        : undefined;
    case 'datetime': {
      if (typeof value !== 'string' || value.trim().length === 0) {
        return undefined;
      }
      return target.format === 'date' ? value.slice(0, 10) : value;
    }
    case 'select':
      return isFixedSelect(target)
        ? canonicalSelectRefs(target, value, ctx)
        : undefined;
    default:
      return undefined;
  }
}

/**
 * 计算取值来源要写入目标字段的值。
 * 返回 undefined 表示不写：来源为空、类型不兼容，或值不在目标候选范围内。
 */
export function resolveValueSource(
  source: ValueSource,
  target: FieldConfig,
  ctx: ValueSourceCtx,
): FieldValue | undefined {
  if (!TARGET_TYPES.has(target.type)) {
    return undefined;
  }
  switch (source.kind) {
    case 'field':
      return resolveFieldCopy(source, target, ctx);
    case 'currentUser':
      return resolveCurrentUser(target, ctx);
    case 'currentDept':
      return resolveCurrentDept(target, ctx);
    case 'now':
      return resolveNow(target, ctx);
    case 'fixed':
      return resolveFixed(source, target, ctx);
  }
}

function findSystemFieldRecord(
  form: FormConfig,
  key: SystemFieldKey,
): FieldConfig | undefined {
  return Object.values(form.fields).find(
    (field) => field.type === 'system' && field.systemKey === key,
  );
}

function isUsableField(field: FieldConfig): boolean {
  return isVisibleField(field);
}

/**
 * 发布校验：目标字段已删除、来源字段已删除、类型不兼容都报问题。
 * 返回的问题文案可直接展示在发布问题清单里。
 */
export function checkValueAssignment(
  assignment: ValueAssignment,
  form: FormConfig,
  platform?: ValueSourcePlatform,
): string[] {
  const messages: string[] = [];
  const target = form.fields[assignment.targetFieldId];
  if (!target || target.pendingDelete) {
    messages.push('默认值引用的目标字段已删除');
    return messages;
  }
  if (target.status !== 'enabled' || target.removedFromCanvas) {
    messages.push(`目标字段「${target.name}」已停用或不在表单中`);
  }
  const candidates = valueSourceCandidates(target, form, platform);
  const source = assignment.source;
  if (source.kind === 'field') {
    if (source.ref.kind === 'field') {
      const sourceField = form.fields[source.ref.fieldId];
      if (!sourceField || sourceField.pendingDelete) {
        messages.push(
          `来源字段「${form.fields[source.ref.fieldId]?.name ?? source.ref.fieldId}」已删除`,
        );
        return messages;
      }
      if (!isUsableField(sourceField)) {
        messages.push(`来源字段「${sourceField.name}」已停用或不在表单中`);
      }
      if (
        !candidates.fields.some((candidate) =>
          sameFieldRef(candidate, source.ref),
        )
      ) {
        messages.push(
          `目标字段「${target.name}」与来源字段「${sourceField.name}」类型不兼容`,
        );
      }
      return messages;
    }
    const systemField = findSystemFieldRecord(form, source.ref.key);
    const label =
      systemField?.name ?? SYSTEM_FIELD_LABEL_FALLBACK[source.ref.key];
    if (!systemField || systemField.pendingDelete) {
      messages.push(`来源字段「${label}」已删除`);
      return messages;
    }
    if (
      !candidates.fields.some((candidate) =>
        sameFieldRef(candidate, source.ref),
      )
    ) {
      messages.push(
        `目标字段「${target.name}」与来源字段「${label}」类型不兼容`,
      );
    }
    return messages;
  }
  if (!candidates.kinds.includes(source.kind)) {
    messages.push(
      `目标字段「${target.name}」与来源「${VALUE_SOURCE_KIND_LABELS[source.kind]}」类型不兼容`,
    );
  }
  return messages;
}
