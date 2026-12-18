import type { FormConfig, SystemFieldKey } from '../types';

/** 历史默认名称 → 当前默认名称；用户自定义过的名称不覆盖。 */
const LEGACY_SYSTEM_FIELD_NAMES: Partial<
  Record<SystemFieldKey, { from: string; to: string }>
> = {
  updateTime: { from: '最近更新时间', to: '最近编辑时间' },
  version: { from: '版本', to: '数据版本' },
  status: { from: '状态', to: '流程状态' },
  taskNodeName: { from: '当前任务节点名称', to: '当前节点' },
  taskAssignee: { from: '当前任务节点办理人', to: '当前办理人' },
};

/**
 * 把历史快照里系统字段的旧默认显示名归一到当前命名（纯函数）。
 * 只在仍使用旧默认名时改名，不改字段 ID、绑定和用户自定义名称。
 */
export function normalizeSystemFieldNames(form: FormConfig): FormConfig {
  let fields: FormConfig['fields'] | null = null;
  for (const [fieldId, field] of Object.entries(form.fields)) {
    if (field.type !== 'system') {
      continue;
    }
    const rename = LEGACY_SYSTEM_FIELD_NAMES[field.systemKey];
    if (!rename || field.name !== rename.from) {
      continue;
    }
    fields ??= { ...form.fields };
    fields[fieldId] = { ...field, name: rename.to };
  }
  return fields ? { ...form, fields } : form;
}
