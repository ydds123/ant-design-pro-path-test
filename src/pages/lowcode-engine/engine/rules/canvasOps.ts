import { deepClone } from '../clone';
import type {
  CanvasNode,
  DateTimeStr,
  FieldConfig,
  FormConfig,
  ID,
  SystemFieldKey,
} from '../types';
import { createGroupId, createSystemField } from './fieldFactory';

/** 画布插入位置：分组内第 index 个位置，或 canvas 数组的第 canvasIndex 个位置。 */
export type CanvasTarget =
  | { groupId: ID; index: number }
  | { canvasIndex: number };

/** 插入 / 移动字段的结果：附带「组件被改为独立放置」的标记供页面提示。 */
export interface FieldPlaceResult {
  form: FormConfig;
  /**
   * 目标是分组且字段是自带结构的组件（自定义表格）：不放进分组，
   * 改放在该分组之后的独立节点（PRD 3.3 第 2 条）。
   */
  componentStandalone: boolean;
}

type GroupNode = Extract<CanvasNode, { kind: 'group' }>;
type StandaloneNode = Extract<CanvasNode, { kind: 'standalone' }>;

export function isGroupNode(node: CanvasNode): node is GroupNode {
  return node.kind === 'group';
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return max;
  }
  return Math.max(min, Math.min(max, value));
}

function findGroup(form: FormConfig, groupId: ID): GroupNode | undefined {
  const node = form.canvas.find(
    (item): item is GroupNode => item.kind === 'group' && item.id === groupId,
  );
  return node;
}

/** 把字段挂到分组内指定位置；分组不存在时返回 false。 */
function insertIntoGroup(
  form: FormConfig,
  groupId: ID,
  fieldId: ID,
  index: number,
): boolean {
  const group = findGroup(form, groupId);
  if (!group) {
    return false;
  }
  const at = clamp(index, 0, group.fieldIds.length);
  group.fieldIds.splice(at, 0, fieldId);
  return true;
}

/** 分组存在（按名称）时复用，否则在最前面新建「基本信息」（PRD 3.3）。 */
function ensureBasicGroup(form: FormConfig): GroupNode {
  const existing = form.canvas.find(
    (node): node is GroupNode =>
      node.kind === 'group' && node.name === '基本信息',
  );
  if (existing) {
    return existing;
  }
  const group: GroupNode = {
    kind: 'group',
    id: createGroupId(form.canvas.filter(isGroupNode).map((node) => node.id)),
    name: '基本信息',
    fieldIds: [],
  };
  form.canvas.unshift(group);
  return group;
}

/** 从画布上摘掉字段（分组内或独立节点均可）。 */
function detachField(form: FormConfig, fieldId: ID): void {
  const canvas: CanvasNode[] = [];
  for (const node of form.canvas) {
    if (node.kind === 'group') {
      const at = node.fieldIds.indexOf(fieldId);
      if (at >= 0) {
        node.fieldIds.splice(at, 1);
      }
      canvas.push(node);
    } else if (node.fieldId !== fieldId) {
      canvas.push(node);
    }
  }
  form.canvas = canvas;
}

function nearestGroupAbove(
  form: FormConfig,
  canvasIndex: number,
): GroupNode | undefined {
  for (let index = canvasIndex - 1; index >= 0; index -= 1) {
    const node = form.canvas[index];
    if (node && node.kind === 'group') {
      return node;
    }
  }
  return undefined;
}

/** 自带结构、必须独立放置的组件类型（PRD 3.3：自定义表格等）。 */
function isStandaloneComponent(field: FieldConfig | undefined): boolean {
  return field?.type === 'customTable';
}

/**
 * 把字段落到画布位置：
 * - 自定义表格作为独立组件插入；
 * - 普通字段归入最近的上方分组末尾，没有分组时新建「基本信息」再放入。
 */
function placeOnCanvas(
  form: FormConfig,
  field: FieldConfig,
  canvasIndex: number,
): void {
  const index = clamp(canvasIndex, 0, form.canvas.length);
  if (field.type === 'customTable') {
    const node: StandaloneNode = { kind: 'standalone', fieldId: field.id };
    form.canvas.splice(index, 0, node);
    return;
  }
  const above = nearestGroupAbove(form, index);
  if (above) {
    above.fieldIds.push(field.id);
    return;
  }
  ensureBasicGroup(form).fieldIds.push(field.id);
}

/** 把独立组件插到指定分组之后；分组不存在时返回 false。 */
function insertStandaloneAfterGroup(
  form: FormConfig,
  groupId: ID,
  fieldId: ID,
): boolean {
  const at = form.canvas.findIndex(
    (node) => node.kind === 'group' && node.id === groupId,
  );
  if (at < 0) {
    return false;
  }
  form.canvas.splice(at + 1, 0, { kind: 'standalone', fieldId });
  return true;
}

/**
 * 把字段落到画布位置：
 * - 自定义表格作为独立组件插入；目标是分组时放到该分组之后；
 * - 普通字段归入最近的上方分组末尾，没有分组时新建「基本信息」再放入。
 * 返回 true 表示组件被改为独立放置（供页面提示）。
 */
function placeField(
  form: FormConfig,
  fieldId: ID,
  target: CanvasTarget,
): boolean {
  const field = form.fields[fieldId];
  if (!field) {
    return false;
  }
  if ('groupId' in target) {
    if (isStandaloneComponent(field)) {
      if (insertStandaloneAfterGroup(form, target.groupId, fieldId)) {
        return true;
      }
      placeOnCanvas(form, field, form.canvas.length);
      return false;
    }
    if (insertIntoGroup(form, target.groupId, fieldId, target.index)) {
      return false;
    }
    placeOnCanvas(form, field, form.canvas.length);
    return false;
  }
  placeOnCanvas(form, field, target.canvasIndex);
  return false;
}

/** 在 canvas 指定位置插入一个分组（PRD 3.3 第 2 条）。 */
export function insertGroup(
  form: FormConfig,
  index: number,
  group: { id: ID; name: string },
): FormConfig {
  const next = deepClone(form);
  const node: GroupNode = {
    kind: 'group',
    id: group.id,
    name: group.name,
    fieldIds: [],
  };
  next.canvas.splice(clamp(index, 0, next.canvas.length), 0, node);
  return next;
}

/** 插入字段：target 为组内位置或画布位置（PRD 3.3、4.3）。 */
export function insertField(
  form: FormConfig,
  field: FieldConfig,
  target: CanvasTarget,
): FieldPlaceResult {
  const next = deepClone(form);
  next.fields[field.id] = field;
  const componentStandalone = placeField(next, field.id, target);
  return { form: next, componentStandalone };
}

/** 添加系统默认字段：已有记录时复用（移出过的恢复原记录），已在画布时不变化。 */
export function addSystemField(
  form: FormConfig,
  key: SystemFieldKey,
  target: CanvasTarget,
  ctx: { id: ID; now: DateTimeStr },
): FormConfig {
  const next = deepClone(form);
  const existing = Object.values(next.fields).find(
    (field) => field.type === 'system' && field.systemKey === key,
  );
  if (existing) {
    if (isFieldOnCanvas(next, existing.id)) {
      return next;
    }
    existing.removedFromCanvas = false;
    placeField(next, existing.id, target);
    return next;
  }
  const field = createSystemField(key, ctx);
  next.fields[field.id] = field;
  placeField(next, field.id, target);
  return next;
}

/** 组内调序或跨组移动；同组向后移动时按移除后的下标修正。 */
export function moveField(
  form: FormConfig,
  fieldId: ID,
  target: CanvasTarget,
): FieldPlaceResult {
  const next = deepClone(form);
  const field = next.fields[fieldId];
  if (!field) {
    return { form: next, componentStandalone: false };
  }
  const source = locateField(next, fieldId);
  detachField(next, fieldId);
  if ('groupId' in target) {
    // 组件拖到分组上：不放进分组，改放到该分组之后的独立节点（PRD 3.3）。
    if (isStandaloneComponent(field)) {
      if (insertStandaloneAfterGroup(next, target.groupId, fieldId)) {
        return { form: next, componentStandalone: true };
      }
      placeOnCanvas(next, field, next.canvas.length);
      return { form: next, componentStandalone: false };
    }
    let index = target.index;
    if (
      source &&
      'groupId' in source &&
      source.groupId === target.groupId &&
      source.index < index
    ) {
      index -= 1;
    }
    if (!insertIntoGroup(next, target.groupId, fieldId, index)) {
      placeOnCanvas(next, field, next.canvas.length);
    }
    return { form: next, componentStandalone: false };
  }
  placeOnCanvas(next, field, target.canvasIndex);
  return { form: next, componentStandalone: false };
}

/** 整组调序。 */
export function moveGroup(
  form: FormConfig,
  groupId: ID,
  toIndex: number,
): FormConfig {
  const next = deepClone(form);
  const from = next.canvas.findIndex(
    (node) => node.kind === 'group' && node.id === groupId,
  );
  if (from < 0) {
    return next;
  }
  let destination = toIndex;
  if (from < destination) {
    destination -= 1;
  }
  const [node] = next.canvas.splice(from, 1);
  if (!node) {
    return next;
  }
  next.canvas.splice(clamp(destination, 0, next.canvas.length), 0, node);
  return next;
}

export type RemoveGroupResult =
  | { ok: true; form: FormConfig }
  | { ok: false; form: FormConfig; fieldNames: string[] };

/** 移除分组：只能移除空分组，组内有字段时列出字段名称（PRD 3.3）。 */
export function removeGroup(form: FormConfig, groupId: ID): RemoveGroupResult {
  const next = deepClone(form);
  const group = findGroup(next, groupId);
  if (!group) {
    return { ok: true, form: next };
  }
  if (group.fieldIds.length > 0) {
    return {
      ok: false,
      form: next,
      fieldNames: group.fieldIds.map(
        (fieldId) => next.fields[fieldId]?.name ?? fieldId,
      ),
    };
  }
  next.canvas = next.canvas.filter(
    (node) => !(node.kind === 'group' && node.id === groupId),
  );
  return { ok: true, form: next };
}

/** 移出系统默认字段：只从画布移除，字段记录保留并标记 removedFromCanvas（PRD 5.1）。 */
export function removeSystemField(form: FormConfig, fieldId: ID): FormConfig {
  const next = deepClone(form);
  detachField(next, fieldId);
  const field = next.fields[fieldId];
  if (field) {
    field.removedFromCanvas = true;
  }
  return next;
}

/**
 * 删除自定义字段（PRD 5.1）：
 * - 从未发布过的字段直接删除；
 * - 当前正式版里存在的字段置待删除，保留在画布等发布。
 */
export function deleteCustomField(
  form: FormConfig,
  fieldId: ID,
  publishedFieldIds: ID[],
): FormConfig {
  const next = deepClone(form);
  if (publishedFieldIds.includes(fieldId)) {
    const field = next.fields[fieldId];
    if (field) {
      field.pendingDelete = true;
    }
    return next;
  }
  detachField(next, fieldId);
  delete next.fields[fieldId];
  return next;
}

/** 撤销待删除标记。 */
export function undoDeleteCustomField(
  form: FormConfig,
  fieldId: ID,
): FormConfig {
  const next = deepClone(form);
  const field = next.fields[fieldId];
  if (field) {
    field.pendingDelete = false;
  }
  return next;
}

/**
 * 续编归一：
 * - 分组内混入的自定义表格移出，作为独立节点放在该分组之后；
 * - 画布上非自定义表格的独立节点归入「基本信息」组（不存在则在最前面新建）；
 * - 自定义表格保持独立（PRD 3.3）。
 */
export function normalizeCanvas(form: FormConfig): FormConfig {
  const next = deepClone(form);
  const orphans: ID[] = [];
  const rebuilt: CanvasNode[] = [];
  const standaloneIds = new Set<ID>();
  for (const node of next.canvas) {
    if (node.kind === 'group') {
      const relocated: ID[] = [];
      node.fieldIds = node.fieldIds.filter((fieldId) => {
        if (isStandaloneComponent(next.fields[fieldId])) {
          relocated.push(fieldId);
          return false;
        }
        return true;
      });
      rebuilt.push(node);
      for (const fieldId of relocated) {
        if (standaloneIds.has(fieldId)) {
          continue;
        }
        standaloneIds.add(fieldId);
        rebuilt.push({ kind: 'standalone', fieldId });
      }
      continue;
    }
    if (isStandaloneComponent(next.fields[node.fieldId])) {
      if (standaloneIds.has(node.fieldId)) {
        continue;
      }
      standaloneIds.add(node.fieldId);
      rebuilt.push(node);
      continue;
    }
    orphans.push(node.fieldId);
  }
  next.canvas = rebuilt;
  if (orphans.length === 0) {
    return next;
  }
  const group = ensureBasicGroup(next);
  for (const fieldId of orphans) {
    if (!group.fieldIds.includes(fieldId)) {
      group.fieldIds.push(fieldId);
    }
  }
  return next;
}

/** 字段当前是否在画布上。 */
export function isFieldOnCanvas(form: FormConfig, fieldId: ID): boolean {
  return locateField(form, fieldId) !== undefined;
}

/** 定位字段在画布上的位置：组内（含下标）或独立节点（含 canvas 下标）。 */
export function locateField(
  form: FormConfig,
  fieldId: ID,
):
  | { groupId: ID; index: number }
  | { standalone: true; canvasIndex: number }
  | undefined {
  for (
    let canvasIndex = 0;
    canvasIndex < form.canvas.length;
    canvasIndex += 1
  ) {
    const node = form.canvas[canvasIndex];
    if (node.kind === 'group') {
      const index = node.fieldIds.indexOf(fieldId);
      if (index >= 0) {
        return { groupId: node.id, index };
      }
    } else if (node.fieldId === fieldId) {
      return { standalone: true, canvasIndex };
    }
  }
  return undefined;
}

/** 画布上按 node 顺序展开的全部字段（供校验与属性面板使用）。 */
export function canvasFieldIds(form: FormConfig): ID[] {
  const ids: ID[] = [];
  for (const node of form.canvas) {
    if (node.kind === 'group') {
      ids.push(...node.fieldIds);
    } else {
      ids.push(node.fieldId);
    }
  }
  return ids;
}
