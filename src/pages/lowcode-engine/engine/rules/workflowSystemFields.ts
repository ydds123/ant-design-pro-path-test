/**
 * 系统字段记录常驻（契约 v2.1，Q1～Q3 评审 Q01-3、Q02-3）：
 * 每个表单都常驻「创建人」「创建部门」「最近编辑人」「最近编辑部门」「单据编号」
 * 五个系统字段记录；缺的补上（不在画布上，removedFromCanvas 为真），已有的不动。
 * 纯函数，不依赖 React 与 store。
 */
import type {
  FieldConfig,
  FormConfig,
  ID,
  SystemField,
  SystemFieldKey,
} from '../types';

export type ResidentSystemFieldKey =
  | 'createBy'
  | 'createDept'
  | 'updateBy'
  | 'updateDept'
  | 'businessNo';

export const RESIDENT_SYSTEM_FIELD_KEYS: readonly ResidentSystemFieldKey[] = [
  'createBy',
  'createDept',
  'updateBy',
  'updateDept',
  'businessNo',
];

const RESIDENT_SYSTEM_FIELD_LABELS: Record<ResidentSystemFieldKey, string> = {
  createBy: '创建人',
  createDept: '创建部门',
  updateBy: '最近编辑人',
  updateDept: '最近编辑部门',
  businessNo: '单据编号',
};

/** 补齐记录的创建时间：固定值保证同一份数据多次迁移结果一致。 */
const SYSTEM_RECORD_CREATED_AT = '2026-12-16 00:00:00';

function uniqueSystemFieldId(
  fields: Record<ID, FieldConfig>,
  key: SystemFieldKey,
): ID {
  const base = `fld-sys-${key}`;
  if (!fields[base]) {
    return base;
  }
  let suffix = 2;
  while (fields[`${base}-${suffix}`]) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function createResidentSystemField(
  key: ResidentSystemFieldKey,
  id: ID,
): SystemField {
  return {
    id,
    type: 'system',
    name: RESIDENT_SYSTEM_FIELD_LABELS[key],
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: true,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: SYSTEM_RECORD_CREATED_AT,
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
}

/**
 * 保证表单里有五个常驻系统字段记录。已有的记录（即使改名、上了画布或停用）
 * 保持原样；返回新的 FormConfig，不修改入参。
 */
export function ensureSystemFieldRecords(form: FormConfig): FormConfig {
  const existingKeys = new Set<SystemFieldKey>();
  for (const field of Object.values(form.fields)) {
    if (field.type === 'system') {
      existingKeys.add(field.systemKey);
    }
  }
  const missing = RESIDENT_SYSTEM_FIELD_KEYS.filter(
    (key) => !existingKeys.has(key),
  );
  if (missing.length === 0) {
    return form;
  }
  const fields: Record<ID, FieldConfig> = { ...form.fields };
  for (const key of missing) {
    const id = uniqueSystemFieldId(fields, key);
    fields[id] = createResidentSystemField(key, id);
  }
  return { ...form, fields };
}
