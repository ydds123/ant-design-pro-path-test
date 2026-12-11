import type { ValidationIssue } from '../serviceContract';
import type { ConfigSnapshot, FieldConfig, ID, SystemFieldKey } from '../types';
import { canvasFieldIds } from './canvasOps';
import { validateConditionalDefaultsForSave } from './conditionalDefaults';
import { validateFieldForSave } from './fieldProps';

/** PRD 3.3：分组名称 1–32 字符。 */
export const GROUP_NAME_MAX = 32;

/** 与 validateDraftForSave 相同的入参（本任务只用到 snapshot）。 */
export interface FormValidationInput {
  snapshot: ConfigSnapshot;
  ledgerId: ID | null;
  menus: unknown[];
  ledgers: unknown[];
  icons?: unknown[];
}

export function isGroupNameValid(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= GROUP_NAME_MAX;
}

/**
 * 表单部分的保存草稿校验（PRD 3.3「调整顺序、分组与移出」、5.1）。
 * 字段属性本身的校验由 T05 补充。
 */
export function validateFormForSave(
  input: FormValidationInput,
): ValidationIssue[] {
  const { form } = input.snapshot;
  const issues: ValidationIssue[] = [];
  const groupFieldIds = new Set<ID>();
  for (const node of form.canvas) {
    if (node.kind === 'group') {
      for (const fieldId of node.fieldIds) {
        groupFieldIds.add(fieldId);
      }
    }
  }
  const canvasFields = canvasFieldIds(form)
    .map((fieldId) => form.fields[fieldId])
    .filter((field): field is FieldConfig => Boolean(field));

  for (const node of form.canvas) {
    if (node.kind !== 'group') {
      continue;
    }
    const name = node.name.trim();
    if (name.length === 0) {
      issues.push({
        tab: 'form',
        target: node.id,
        message: '请输入分组名称',
      });
    } else if (name.length > GROUP_NAME_MAX) {
      issues.push({
        tab: 'form',
        target: node.id,
        message: `分组名称最多 ${GROUP_NAME_MAX} 个字符`,
      });
    }
  }

  // 同一系统字段在画布上只出现一次（PRD 3.3「保存时复核同一字段只绑定一次」）。
  const seenSystemKeys = new Set<SystemFieldKey>();
  for (const field of canvasFields) {
    if (field.type !== 'system') {
      continue;
    }
    if (seenSystemKeys.has(field.systemKey)) {
      issues.push({
        tab: 'form',
        target: field.id,
        message: '同一系统字段只能添加一次',
      });
    } else {
      seenSystemKeys.add(field.systemKey);
    }
  }

  // 单据编号与系统字段「业务编号」共用同一个绑定，画布只保留一个。
  const serialNoField = canvasFields.find(
    (field) => field.type === 'serialNo' && !field.pendingDelete,
  );
  const hasBusinessNoSystem = canvasFields.some(
    (field) => field.type === 'system' && field.systemKey === 'businessNo',
  );
  if (serialNoField && hasBusinessNoSystem) {
    issues.push({
      tab: 'form',
      target: serialNoField.id,
      message: '画布只保留一个业务编号绑定',
    });
  }

  // 每张表最多添加一个分类树（不含待删除）。
  const categoryTrees = Object.values(form.fields).filter(
    (field) => field.type === 'categoryTree' && !field.pendingDelete,
  );
  for (const field of categoryTrees.slice(1)) {
    issues.push({
      tab: 'form',
      target: field.id,
      message: '每张表最多添加一个分类树',
    });
  }

  // 普通字段须放入分组；系统字段被移出画布后不再校验。
  for (const field of Object.values(form.fields)) {
    if (field.type === 'customTable') {
      continue;
    }
    if (field.type === 'system' && field.removedFromCanvas) {
      continue;
    }
    if (!groupFieldIds.has(field.id)) {
      issues.push({
        tab: 'form',
        target: field.id,
        message: '字段须放入分组',
      });
    }
  }

  // 字段属性（PRD 3.3、5.2）：未标记删除、且未移出画布的系统字段逐个校验。
  for (const field of Object.values(form.fields)) {
    if (field.pendingDelete) {
      continue;
    }
    if (field.type === 'system' && field.removedFromCanvas) {
      continue;
    }
    const messages = validateFieldForSave(field);
    for (const message of Object.values(messages)) {
      if (message) {
        issues.push({ tab: 'form', target: field.id, message });
      }
    }
  }

  // 条件默认（PRD 5.4）：同一条件重复写同一目标、规则形成循环。
  issues.push(...validateConditionalDefaultsForSave(input.snapshot.form));

  return issues;
}
