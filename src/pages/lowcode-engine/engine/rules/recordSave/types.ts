/**
 * 保存记录的规则流水线接口（PRD 2.6、5.2～5.4）。
 * 规则是纯函数：只读状态，写入通过返回值交给 service 一次提交。
 */
import type { ServiceError } from '../../serviceContract';
import type {
  DateTimeStr,
  DemoState,
  FormConfig,
  ID,
  LedgerFunction,
  LedgerRecord,
  User,
} from '../../types';
import type { FormValues } from '../formValues';

export interface RecordSaveContext {
  /** 只读：规则不直接改状态，写入通过返回值 */
  state: Readonly<DemoState>;
  ledger: LedgerFunction;
  /** 当前正式版表单 */
  form: FormConfig;
  mode: 'create' | 'edit';
  /** 已规范化 */
  values: FormValues;
  /** 编辑时为原记录 */
  existing: LedgerRecord | null;
  user: User;
  now: DateTimeStr;
}

export interface RuleOutcome {
  /** fieldId → 错误文案；任一规则有错误则整体 VALIDATION */
  fieldErrors?: Record<ID, string>;
  /** 系统字段的写入，如 businessNo */
  sysPatch?: Partial<LedgerRecord['sys']>;
  /** 计数器写入（T12 的取号计数），key 同 DemoState.serialCounters */
  counterPatch?: Record<string, number>;
  /** 整体失败（如取号失败且必填），直接抛出 */
  error?: ServiceError;
}

export type SaveRule = (ctx: RecordSaveContext) => RuleOutcome;
