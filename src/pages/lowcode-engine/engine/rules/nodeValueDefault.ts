/**
 * 字段「节点取值」（契约 v3.0，替换 v2.2 节点默认值）：纯函数，Web 与 APP 共用。
 * - 仅人员类选择器（employee、contractorPerson、mixPerson）和日期字段可配；
 * - 人员 = 该节点的办理人（开始节点为提交人；会签取实际点「审批」的人）；
 * - 日期 = 该节点的办理时间（审批/提交时间）；
 * - 字段在该节点可编辑时，打开表单预填（可改）；
 *   不可编辑或不可见时，节点提交/审批成功时由服务端写入（覆盖为本次办理人/时间）。
 */
import type {
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  OptionRef,
  SelectField,
} from '../types';
import { visibleFormLayout } from './formValues';
import { selectSourceKey } from './selectSource';

export interface NodeValueActor {
  id: ID;
  name: string;
}

type NodeValueField = Extract<FieldConfig, { type: 'datetime' | 'select' }>;

function isPersonSelect(field: SelectField): boolean {
  return (
    field.sourceType === 'employee' ||
    field.sourceType === 'contractorPerson' ||
    field.sourceType === 'mixPerson'
  );
}

/** 字段类型是否支持「节点取值」：人员类选择器与日期字段。 */
export function supportsNodeValueDefault(field: FieldConfig): boolean {
  if (field.type === 'datetime') {
    return true;
  }
  return field.type === 'select' && isPersonSelect(field);
}

function nodeValueField(field: FieldConfig): NodeValueField | null {
  if (field.type === 'datetime') {
    return field;
  }
  if (field.type === 'select' && isPersonSelect(field)) {
    return field;
  }
  return null;
}

/** 该字段的节点取值是否绑定到某个节点。 */
export function isNodeValueDefaultForNode(
  field: FieldConfig,
  nodeId: ID,
): boolean {
  const target = nodeValueField(field);
  return (
    target !== null &&
    target.valueDefault.mode === 'node' &&
    target.valueDefault.nodeId === nodeId
  );
}

/** 按节点办理人与办理时间算出字段要写入的值。 */
export function resolveNodeValueDefault(
  field: FieldConfig,
  actor: NodeValueActor | null | undefined,
  time: string,
): FieldValue | undefined {
  const target = nodeValueField(field);
  if (!target) {
    return undefined;
  }
  if (target.type === 'datetime') {
    if (typeof time !== 'string' || time.trim().length === 0) {
      return undefined;
    }
    return target.format === 'date' ? time.slice(0, 10) : time;
  }
  if (!actor || actor.id.trim().length === 0) {
    return undefined;
  }
  const sourceKey = selectSourceKey(target);
  if (sourceKey === null) {
    return undefined;
  }
  const refs: OptionRef[] = [
    { sourceId: sourceKey, id: actor.id, label: actor.name },
  ];
  return refs;
}

function isEmptyNodeValue(value: FieldValue | undefined): boolean {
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

export interface ApplyNodeValueDefaultsInput<
  T extends Record<ID, FieldValue | undefined | null>,
> {
  form: FormConfig;
  values: T;
  /** 当前节点 id（开始节点或审批节点） */
  nodeId: ID;
  actor: NodeValueActor | null | undefined;
  time: string;
  /** 本节点可编辑字段；不传时按画布全部可见可录入字段处理 */
  editableFieldIds?: readonly ID[];
  /** 是否覆盖已有值；默认只预填空值 */
  overwrite?: boolean;
}

/**
 * 打开表单时预填本节点可编辑字段的节点取值：只填空值（除非 overwrite），
 * 返回新的 values 对象；没有任何改动时返回原对象。
 */
export function applyNodeValueDefaults<
  T extends Record<ID, FieldValue | undefined | null>,
>(input: ApplyNodeValueDefaultsInput<T>): T {
  const editable = input.editableFieldIds
    ? new Set(input.editableFieldIds)
    : null;
  let next = input.values;
  let changed = false;
  for (const item of visibleFormLayout(input.form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      if (!supportsNodeValueDefault(field)) {
        continue;
      }
      if (!isNodeValueDefaultForNode(field, input.nodeId)) {
        continue;
      }
      if (editable && !editable.has(field.id)) {
        continue;
      }
      if (!input.overwrite && !isEmptyNodeValue(input.values[field.id])) {
        continue;
      }
      const value = resolveNodeValueDefault(field, input.actor, input.time);
      if (value === undefined) {
        continue;
      }
      if (!changed) {
        next = { ...input.values };
        changed = true;
      }
      (next as Record<ID, FieldValue | undefined | null>)[field.id] = value;
    }
  }
  return next;
}

export interface NodeValueServerWritesInput {
  form: FormConfig;
  nodeId: ID;
  actor: NodeValueActor | null | undefined;
  time: string;
  /** 本节点可编辑字段；不在其中的字段（不可编辑或不可见）由服务端写入 */
  editableFieldIds: readonly ID[];
}

/**
 * 节点提交/审批成功时，服务端写入本节点不可编辑或不可见字段的节点取值。
 * 返回 fieldId → 要写入的值；没有要写的字段返回空对象。
 */
export function nodeValueServerWrites(
  input: NodeValueServerWritesInput,
): Record<ID, FieldValue> {
  const editable = new Set(input.editableFieldIds);
  const writes: Record<ID, FieldValue> = {};
  for (const field of Object.values(input.form.fields)) {
    if (
      field.status !== 'enabled' ||
      field.pendingDelete ||
      field.removedFromCanvas
    ) {
      continue;
    }
    if (!supportsNodeValueDefault(field)) {
      continue;
    }
    if (!isNodeValueDefaultForNode(field, input.nodeId)) {
      continue;
    }
    if (editable.has(field.id)) {
      continue;
    }
    const value = resolveNodeValueDefault(field, input.actor, input.time);
    if (value === undefined) {
      continue;
    }
    writes[field.id] = value;
  }
  return writes;
}

/**
 * 节点被删除后，把指向已不存在节点的节点取值置回「手动」。
 * 直接修改传入的 form，返回重置的字段数。
 */
export function resetNodeValueDefaultsForRemovedNodes(
  form: FormConfig,
  validNodeIds: ReadonlySet<ID>,
): number {
  let reset = 0;
  for (const field of Object.values(form.fields)) {
    if (field.type !== 'datetime' && field.type !== 'select') {
      continue;
    }
    const value = field.valueDefault;
    if (
      value.mode === 'node' &&
      value.nodeId !== null &&
      !validNodeIds.has(value.nodeId)
    ) {
      field.valueDefault = { mode: 'manual', nodeId: null };
      reset += 1;
    }
  }
  return reset;
}
