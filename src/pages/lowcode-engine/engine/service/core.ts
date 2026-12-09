import { deepClone } from '../clone';
import { ServiceError, type ServiceErrorCode } from '../serviceContract';
import { getState, updateState } from '../store';
import type { FaultRule } from '../types';

/** 失败注入的 mode → ServiceError.code */
const FAULT_CODE: Record<FaultRule['mode'], ServiceErrorCode> = {
  fail: 'FAILED',
  timeout: 'TIMEOUT',
  conflict: 'CONFLICT',
  forbidden: 'FORBIDDEN',
};

function sleep(): Promise<void> {
  if (process.env.NODE_ENV === 'test') {
    return Promise.resolve();
  }
  const [min, max] = getState().demo.latencyMs;
  const wait = min + Math.random() * Math.max(0, max - min);
  return new Promise((resolve) => {
    setTimeout(resolve, wait);
  });
}

/**
 * 检查失败注入：命中 op 的第一条规则就按 mode 抛错；
 * once=true 的规则在抛出前从状态中移除。
 */
export function checkFault(op: string): void {
  const rule = getState().demo.faults.find((item) => item.op === op);
  if (!rule) {
    return;
  }
  if (rule.once) {
    updateState((draft) => {
      draft.demo.faults = draft.demo.faults.filter(
        (item) => item.id !== rule.id,
      );
    });
  }
  throw new ServiceError(FAULT_CODE[rule.mode], rule.message);
}

/**
 * 假后端的统一包装器：
 * ① 随机等待 demo.latencyMs；② 检查失败注入；③ 执行并返回结果的深拷贝。
 */
export async function run<T>(op: string, fn: () => T): Promise<T> {
  await sleep();
  checkFault(op);
  return deepClone(fn());
}

/**
 * 演示控制专用：不等待延迟、不检查失败注入，只做深拷贝返回。
 * 演示面板的操作必须永远可用，否则注入一条规则就可能把面板本身锁死。
 */
export async function runDemo<T>(fn: () => T): Promise<T> {
  return deepClone(fn());
}

/** 自增通用序列，返回 `${prefix}-${n}`。 */
export function nextId(prefix: string): string {
  let value = 0;
  updateState((draft) => {
    draft.sequences.generic += 1;
    value = draft.sequences.generic;
  });
  return `${prefix}-${value}`;
}

/** 记录 ID：从 10001 起。 */
export function nextRecordId(): string {
  let value = 0;
  updateState((draft) => {
    draft.sequences.recordId += 1;
    value = draft.sequences.recordId;
  });
  return String(value);
}

/** 功能编码：LDG0001 格式。 */
export function nextLedgerCode(): string {
  let value = 0;
  updateState((draft) => {
    draft.sequences.ledgerCode += 1;
    value = draft.sequences.ledgerCode;
  });
  return `LDG${String(value).padStart(4, '0')}`;
}
