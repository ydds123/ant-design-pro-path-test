/**
 * 文本唯一性规则（PRD 5.3）：比较键、重复分组与清理页的展示列。
 * 纯函数，不依赖 React，保存规则与 service、页面共用。
 */
import type {
  ConfigSnapshot,
  FieldConfig,
  FieldRef,
  FieldValue,
  ID,
  LedgerRecord,
  ListColumn,
  SystemFieldKey,
} from '../types';
import { DEFAULT_COLUMN_WIDTH } from './listColumns';

/**
 * 比较键：去首尾空白，\r\n 与 \r 统一为 \n，保留内部空格与换行，区分大小写。
 * 空值、纯空白返回 null（不查重）。比较全文，不做大小写折叠（PRD 5.3）。
 */
export function uniqueKey(value: FieldValue | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  return normalized.length > 0 ? normalized : null;
}

export interface DuplicateGroup {
  /** 比较键，即组内记录该字段的相同取值 */
  key: string;
  records: LedgerRecord[];
}

/** 按比较键分组，只返回 ≥2 条的组；空值不参与分组（PRD 5.3）。 */
export function groupDuplicates(
  records: LedgerRecord[],
  fieldId: ID,
): DuplicateGroup[] {
  const buckets = new Map<string, LedgerRecord[]>();
  for (const record of records) {
    const key = uniqueKey(record.values[fieldId]);
    if (!key) {
      continue;
    }
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(record);
    } else {
      buckets.set(key, [record]);
    }
  }
  return [...buckets.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, list]) => ({ key, records: list }));
}

/** 清理页展示列里必须收尾的系统列，依次显示一次（PRD 5.3）。 */
const TAIL_SYSTEM_KEYS: SystemFieldKey[] = ['id', 'updateTime'];

function isTailColumn(column: ListColumn): boolean {
  return (
    column.ref.kind === 'system' && TAIL_SYSTEM_KEYS.includes(column.ref.key)
  );
}

function isDedupeColumn(column: ListColumn, fieldId: ID): boolean {
  return column.ref.kind === 'field' && column.ref.fieldId === fieldId;
}

/** 列来源字段是否仍可用：与 Web 正式列表一致，停用或待删除的字段不展示（PRD 4.1、5.1）。 */
function isColumnFieldVisible(field: FieldConfig | undefined): boolean {
  return !!field && field.status === 'enabled' && !field.pendingDelete;
}

function defaultColumn(ref: FieldRef): ListColumn {
  return {
    ref,
    width: DEFAULT_COLUMN_WIDTH,
    filterable: false,
    appStyle: 'hidden',
  };
}

/**
 * 重复清理页的表格列（PRD 5.3）：
 * 沿用 Web 正式列表的全部展示列与列序，缺查重字段时补在首列，
 * 「记录 ID」「最近更新时间」依次放最后、各显示一次。
 */
export function dedupeColumns(
  snapshot: ConfigSnapshot,
  fieldId: ID,
): ListColumn[] {
  const visible = snapshot.list.columns.filter(
    (column) =>
      column.ref.kind === 'system' ||
      isColumnFieldVisible(snapshot.form.fields[column.ref.fieldId]),
  );

  const columns = visible.filter((column) => !isTailColumn(column));
  const dedupeRef: FieldRef = { kind: 'field', fieldId };
  if (!columns.some((column) => isDedupeColumn(column, fieldId))) {
    columns.unshift(defaultColumn(dedupeRef));
  }

  for (const key of TAIL_SYSTEM_KEYS) {
    const existing = visible.find(
      (column) => column.ref.kind === 'system' && column.ref.key === key,
    );
    columns.push(existing ?? defaultColumn({ kind: 'system', key }));
  }
  return columns;
}
