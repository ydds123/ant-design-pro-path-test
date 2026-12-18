import { SYSTEM_FIELDS } from '../constants';
import type {
  FieldConfig,
  FieldRef,
  FormConfig,
  ID,
  ListColumn,
  ListConfig,
} from '../types';

/** 列表列数上限（PRD 3.4「列数上限为 30 列」）。 */
export const LIST_COLUMN_MAX = 30;

/** 新列默认列宽（PRD 3.4：新加列默认 160 px）。 */
export const DEFAULT_COLUMN_WIDTH = 160;

/** 可加入列表的表单字段类型（PRD 3.4「添加字段」候选表，FX12 起含单据编号 serialNo）。 */
const CANDIDATE_TYPES: ReadonlySet<FieldConfig['type']> = new Set<
  FieldConfig['type']
>([
  'text',
  'textarea',
  'number',
  'datetime',
  'serialNo',
  'select',
  'categoryTree',
  'attachment',
]);

/** 可作为筛选项的表单字段类型，与 filterSpec.ts 的筛选控件规格一致。 */
const FILTERABLE_TYPES: ReadonlySet<FieldConfig['type']> = new Set<
  FieldConfig['type']
>(['text', 'textarea', 'number', 'datetime', 'select', 'categoryTree']);

/** 表单字段在「添加字段」弹窗类型列的展示名（组件类型名称）。 */
const FORM_TYPE_LABEL: Partial<Record<FieldConfig['type'], string>> = {
  text: '单行文本',
  textarea: '多行文本',
  number: '数值录入',
  datetime: '日期时间',
  serialNo: '单据编号',
  select: '选择器',
  categoryTree: '分类树',
  attachment: '附件上传',
};

/**
 * 字段引用的稳定 key，与契约 RecordQuery 注释一致：`sys:<key>` 或 `f:<fieldId>`。
 */
export function refKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

export interface ColumnCandidate {
  ref: FieldRef;
  name: string;
  typeLabel: string;
  group: { kind: 'system' } | { kind: 'form'; groupId: ID; groupName: string };
  /** 可选 / 已停用 / 未建列 */
  state: 'available' | 'disabled' | 'noColumn';
}

/** 画布上出现过的字段 id（分组内与独立放置的都算）。 */
function canvasFieldIds(form: FormConfig): Set<ID> {
  const ids = new Set<ID>();
  for (const node of form.canvas) {
    if (node.kind === 'group') {
      for (const fieldId of node.fieldIds) {
        ids.add(fieldId);
      }
    } else {
      ids.add(node.fieldId);
    }
  }
  return ids;
}

/** 字段在列表中展示的名称：系统字段取 SYSTEM_FIELDS 的 label。 */
export function fieldName(ref: FieldRef, form: FormConfig): string {
  if (ref.kind === 'system') {
    return SYSTEM_FIELDS.find((item) => item.key === ref.key)?.label ?? ref.key;
  }
  return form.fields[ref.fieldId]?.name ?? '—';
}

/**
 * 「添加字段」的候选（PRD 3.4 / 2.7）：
 * 系统组为 2.6 的 12 项（拖进画布的系统字段仍归系统组）；
 * 表单组按画布顺序、以分组为二级标题，只收可加入列表的字段类型。
 */
export function listCandidates(form: FormConfig): ColumnCandidate[] {
  const system: ColumnCandidate[] = SYSTEM_FIELDS.map((meta) => ({
    ref: { kind: 'system', key: meta.key },
    name: meta.label,
    typeLabel: '系统字段',
    group: { kind: 'system' },
    state: 'available',
  }));

  const formGroup: ColumnCandidate[] = [];
  for (const node of form.canvas) {
    if (node.kind !== 'group') {
      // 独立放置的是自带结构组件（如自定义表格），没有列表列。
      continue;
    }
    for (const fieldId of node.fieldIds) {
      const field = form.fields[fieldId];
      if (!field || field.pendingDelete || field.removedFromCanvas) {
        continue;
      }
      if (field.type === 'system' || !CANDIDATE_TYPES.has(field.type)) {
        continue;
      }
      formGroup.push({
        ref: { kind: 'field', fieldId },
        name: field.name,
        typeLabel: FORM_TYPE_LABEL[field.type] ?? '—',
        group: { kind: 'form', groupId: node.id, groupName: node.name },
        state:
          field.status === 'disabled'
            ? 'disabled'
            : field.type === 'serialNo' ||
                (field.binding.kind === 'column' &&
                  field.binding.columnStatus === 'ready')
              ? 'available'
              : 'noColumn',
      });
    }
  }

  return [...system, ...formGroup];
}

/**
 * 「筛选项」配置的候选（契约 v2.5）：所有可筛选类型的表单字段与系统字段，
 * 不要求是列；也不要求字段已建列（筛选只读记录值）。顺序同添加字段候选。
 */
export function filterCandidates(form: FormConfig): ColumnCandidate[] {
  const system: ColumnCandidate[] = SYSTEM_FIELDS.filter(
    (meta) => meta.filterable,
  ).map((meta) => ({
    ref: { kind: 'system', key: meta.key },
    name: meta.label,
    typeLabel: '系统字段',
    group: { kind: 'system' },
    state: 'available',
  }));
  const formGroup: ColumnCandidate[] = [];
  for (const node of form.canvas) {
    if (node.kind !== 'group') {
      continue;
    }
    for (const fieldId of node.fieldIds) {
      const field = form.fields[fieldId];
      if (!field || field.pendingDelete || field.removedFromCanvas) {
        continue;
      }
      if (field.type === 'system' || !FILTERABLE_TYPES.has(field.type)) {
        continue;
      }
      formGroup.push({
        ref: { kind: 'field', fieldId },
        name: field.name,
        typeLabel: FORM_TYPE_LABEL[field.type] ?? '—',
        group: { kind: 'form', groupId: node.id, groupName: node.name },
        state: field.status === 'disabled' ? 'disabled' : 'available',
      });
    }
  }
  return [...system, ...formGroup];
}

/** 添加筛选项：忽略已存在的引用，按传入顺序追加。 */
export function addFilterRefs(list: ListConfig, refs: FieldRef[]): ListConfig {
  const existing = new Set(list.filters.map((ref) => refKey(ref)));
  const next = [...list.filters];
  for (const ref of refs) {
    const key = refKey(ref);
    if (existing.has(key)) {
      continue;
    }
    existing.add(key);
    next.push(ref);
  }
  return { ...list, filters: next };
}

/** 删除一个筛选项。 */
export function removeFilterRef(list: ListConfig, key: string): ListConfig {
  return {
    ...list,
    filters: list.filters.filter((ref) => refKey(ref) !== key),
  };
}

/** 调整筛选项顺序（拖动或键盘上移/下移）。 */
export function moveFilterRef(
  list: ListConfig,
  from: number,
  to: number,
): ListConfig {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= list.filters.length ||
    to >= list.filters.length
  ) {
    return list;
  }
  const filters = [...list.filters];
  const [moved] = filters.splice(from, 1);
  filters.splice(to, 0, moved);
  return { ...list, filters };
}

/**
 * 按勾选结果增删列（PRD 3.4「添加字段」第 3 条）：
 * 保留仍被选中的原有列及其设置与顺序；新勾选的列按候选顺序追加到末尾；
 * 选中的列超过 30 个时抛错（弹窗层面已拦截，这里是兜底）。
 */
export function applyColumnSelection(
  list: ListConfig,
  selected: FieldRef[],
  form: FormConfig,
): ListConfig {
  const selectedKeys = new Set(selected.map((ref) => refKey(ref)));
  const kept = list.columns.filter((column) =>
    selectedKeys.has(refKey(column.ref)),
  );
  const usedKeys = new Set(kept.map((column) => refKey(column.ref)));

  const added: ListColumn[] = [];
  for (const ref of selected) {
    const key = refKey(ref);
    if (usedKeys.has(key)) {
      continue;
    }
    usedKeys.add(key);
    added.push({
      ref,
      width: DEFAULT_COLUMN_WIDTH,
      // 「版本」只可作副标题（PRD 3.4「APP 列表样式」）。
      appStyle:
        ref.kind === 'system' && ref.key === 'version' ? 'subtitle' : 'hidden',
    });
  }

  const columns = [...kept, ...added];
  if (columns.length > LIST_COLUMN_MAX) {
    throw new Error(`最多可添加 ${LIST_COLUMN_MAX} 列`);
  }
  return normalizeSort({ ...list, columns }, form).list;
}

/** 列来源是否仍然有效（PRD 3.4「已添加列的来源已失效」）。 */
export function isColumnSourceValid(ref: FieldRef, form: FormConfig): boolean {
  if (ref.kind === 'system') {
    return true;
  }
  const field = form.fields[ref.fieldId];
  if (!field) {
    return false;
  }
  if (
    field.pendingDelete ||
    field.status !== 'enabled' ||
    field.removedFromCanvas
  ) {
    return false;
  }
  if (!canvasFieldIds(form).has(ref.fieldId)) {
    return false;
  }
  if (field.type === 'serialNo') {
    return true;
  }
  return (
    field.binding.kind === 'column' && field.binding.columnStatus === 'ready'
  );
}

/** 画布上字段的出现顺序（分组内按分组顺序，独立字段按画布位置）。 */
function orderedCanvasFieldIds(form: FormConfig): ID[] {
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

/**
 * 默认排序字段的候选（PRD 3.4「分页与排序」）：
 * 先「最近更新时间」「创建时间」，再按草稿画布顺序列出已加入列表的表单日期时间字段。
 */
export function sortCandidates(list: ListConfig, form: FormConfig): FieldRef[] {
  const candidates: FieldRef[] = [
    { kind: 'system', key: 'updateTime' },
    { kind: 'system', key: 'createTime' },
  ];
  const seen = new Set(candidates.map((ref) => refKey(ref)));
  const listed = new Set(
    list.columns
      .filter((column) => column.ref.kind === 'field')
      .map((column) => (column.ref.kind === 'field' ? column.ref.fieldId : '')),
  );
  for (const fieldId of orderedCanvasFieldIds(form)) {
    if (!listed.has(fieldId)) {
      continue;
    }
    const field = form.fields[fieldId];
    if (!field || field.type !== 'datetime') {
      continue;
    }
    const ref: FieldRef = { kind: 'field', fieldId };
    const key = refKey(ref);
    if (seen.has(key) || !isColumnSourceValid(ref, form)) {
      continue;
    }
    seen.add(key);
    candidates.push(ref);
  }
  return candidates;
}

/**
 * 默认排序字段失效时改回「最近更新时间」降序（PRD 3.4）。
 * `changed` 为 true 时抽屉顶部显示提示。
 */
export function normalizeSort(
  list: ListConfig,
  form: FormConfig,
): { list: ListConfig; changed: boolean } {
  const key = refKey(list.defaultSort.ref);
  const usable =
    isColumnSourceValid(list.defaultSort.ref, form) &&
    sortCandidates(list, form).some((ref) => refKey(ref) === key);
  if (usable) {
    return { list, changed: false };
  }
  return {
    list: {
      ...list,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
    },
    changed: true,
  };
}
