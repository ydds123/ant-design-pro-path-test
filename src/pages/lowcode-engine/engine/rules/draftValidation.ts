import type { ValidationIssue } from '../serviceContract';
import type {
  ConfigSnapshot,
  ID,
  LedgerFunction,
  PlatformMenu,
} from '../types';
import { validateFormForSave } from './draftValidation.form';
import { validateListForSave } from './draftValidation.list';
import { validateMenuForSave } from './draftValidation.menu';
import { validateWorkflowForSave } from './draftValidation.workflow';

export interface DraftValidationInput {
  snapshot: ConfigSnapshot;
  /** null 表示新增 */
  ledgerId: ID | null;
  menus: PlatformMenu[];
  ledgers: LedgerFunction[];
  /** 图标库；不传时跳过图标可用性检查 */
  icons?: Parameters<typeof validateMenuForSave>[0]['icons'];
}

/** 保存草稿的汇总校验入口：依次合并菜单、表单、列表、流程与审批四部分的问题。 */
export function validateDraftForSave(
  input: DraftValidationInput,
): ValidationIssue[] {
  return [
    ...validateMenuForSave(input),
    ...validateFormForSave(input),
    ...validateListForSave(input),
    ...validateWorkflowForSave(input.snapshot),
  ];
}
