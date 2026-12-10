/**
 * 保存记录的规则流水线（PRD 2.6、5.2～5.4）。
 * 调用顺序固定：先校验类规则（dateCompare、uniqueness），再写值类规则（serialNo）。
 * W7 的 T12／T13／T14 只改各自的规则文件，不改本文件的调用顺序。
 */

import type { ServiceError } from '../../serviceContract';
import type { ID, LedgerRecord } from '../../types';
import { dateCompareRule } from './dateCompare';
import { serialNoRule } from './serialNo';
import type { RecordSaveContext, RuleOutcome, SaveRule } from './types';
import { uniquenessRule } from './uniqueness';

/** 校验类规则：汇总字段错误，有错误时不跑写值类规则。 */
const VALIDATION_RULES = [dateCompareRule, uniquenessRule];
/** 写值类规则：合并系统字段与计数器写入，遇 error 立即返回。 */
const WRITE_RULES = [serialNoRule];

export interface RunSaveRulesResult {
  fieldErrors: Record<ID, string>;
  sysPatch: Partial<LedgerRecord['sys']>;
  counterPatch: Record<string, number>;
  error?: ServiceError;
}

export function runSaveRules(ctx: RecordSaveContext): RunSaveRulesResult {
  return runRulePipeline(ctx, VALIDATION_RULES, WRITE_RULES);
}

/**
 * 通用流水线：先校验类规则并汇总字段错误，有错误时不跑写值类规则；
 * 再跑写值类规则，遇 error 立即返回。测试用临时规则验证顺序与短路。
 */
export function runRulePipeline(
  ctx: RecordSaveContext,
  validationRules: SaveRule[],
  writeRules: SaveRule[],
): RunSaveRulesResult {
  const result: RunSaveRulesResult = {
    fieldErrors: {},
    sysPatch: {},
    counterPatch: {},
  };

  for (const rule of validationRules) {
    const outcome: RuleOutcome = rule(ctx);
    if (outcome.fieldErrors) {
      Object.assign(result.fieldErrors, outcome.fieldErrors);
    }
    if (outcome.error) {
      return { ...result, error: outcome.error };
    }
  }
  if (Object.keys(result.fieldErrors).length > 0) {
    return result;
  }

  for (const rule of writeRules) {
    const outcome: RuleOutcome = rule(ctx);
    if (outcome.fieldErrors) {
      Object.assign(result.fieldErrors, outcome.fieldErrors);
    }
    if (outcome.sysPatch) {
      Object.assign(result.sysPatch, outcome.sysPatch);
    }
    if (outcome.counterPatch) {
      Object.assign(result.counterPatch, outcome.counterPatch);
    }
    if (outcome.error) {
      return { ...result, error: outcome.error };
    }
    if (Object.keys(result.fieldErrors).length > 0) {
      return result;
    }
  }

  return result;
}
