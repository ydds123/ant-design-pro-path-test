/**
 * 单据编号取号规则（PRD 5.2）：
 * - 只在新增时取号，编辑保留原编号；
 * - 按业务时区当天的日期变量组成周期片段，同台账同字段同周期共用计数；
 * - 遇已有编号占用则继续加 1，计数与编号通过返回值由 service 一次落库。
 */
import { checkFault } from '../../service/core';
import { ServiceError } from '../../serviceContract';
import type { DemoState, FormConfig, SerialNoField } from '../../types';
import { visibleFormLayout } from '../formValues';
import { formatSerialNo, serialCounterKey, serialPeriod } from '../serialNo';
import type { RuleOutcome, SaveRule } from './types';

/** 当前正式版表单中可见（已启用、未待删除、在画布上）的单据编号字段。 */
function visibleSerialNoField(form: FormConfig): SerialNoField | undefined {
  for (const item of visibleFormLayout(form)) {
    const fields = item.kind === 'group' ? item.fields : [item.field];
    for (const field of fields) {
      if (field.type === 'serialNo') {
        return field;
      }
    }
  }
  return undefined;
}

function parseDate(now: string): { year: number; month: number; day: number } {
  const [year = 0, month = 1, day = 1] = now
    .slice(0, 10)
    .split('-')
    .map((part) => Number(part));
  return { year, month, day };
}

/** 本台账是否已有记录使用同一编号（含手工录入与旧规则生成）。 */
function isBusinessNoTaken(
  state: Readonly<DemoState>,
  ledgerId: string,
  businessNo: string,
): boolean {
  return state.records.some(
    (record) =>
      record.ledgerId === ledgerId && record.sys.businessNo === businessNo,
  );
}

/** 取号失败的原因文案：去掉注入文案自带的句号，避免与 PRD 文案重复标点。 */
function failureReason(failure: unknown): string {
  const message = failure instanceof Error ? failure.message : String(failure);
  return message.replace(/。$/u, '');
}

/** 单据编号取号（PRD 5.2），由保存记录的规则流水线调用。 */
export const serialNoRule: SaveRule = (ctx): RuleOutcome => {
  if (ctx.mode !== 'create') {
    return {};
  }
  const field = visibleSerialNoField(ctx.form);
  if (!field) {
    return {};
  }

  try {
    // 演示面板可注入取号失败，模拟编号服务不可用。
    checkFault('assignSerialNo');
  } catch (failure) {
    if (field.required) {
      return {
        error: new ServiceError(
          'FAILED',
          `业务编号生成失败：${failureReason(failure)}。请稍后重试后再次点击『保存』。`,
        ),
      };
    }
    // 不必填：记录照常保存，编号留空，后续编辑不补号。
    return { sysPatch: { businessNo: null } };
  }

  const date = parseDate(ctx.now);
  const period = serialPeriod(field.vars, date);
  const counterKey = serialCounterKey(ctx.ledger.id, field.id, period);
  let counter = (ctx.state.serialCounters[counterKey] ?? 0) + 1;
  let businessNo = formatSerialNo(field, date, counter);
  // 已经手工或旧规则用掉的编号：继续加 1 直到不重复。
  while (isBusinessNoTaken(ctx.state, ctx.ledger.id, businessNo)) {
    counter += 1;
    businessNo = formatSerialNo(field, date, counter);
  }

  return {
    sysPatch: { businessNo },
    counterPatch: { [counterKey]: counter },
  };
};
