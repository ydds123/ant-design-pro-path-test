/**
 * 深拷贝工具。
 *
 * store 的 updateState 与 service 的 run 都要把结果与内部状态隔开：
 * - 环境支持结构化克隆时优先用它；
 * - 部分 jsdom 版本没有 structuredClone，退回 JSON 往返。
 * 状态里的值全部是 JSON 安全类型（字符串、数字、数组、null、普通对象），两种方式结果一致。
 */
export function deepClone<T>(value: T): T {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // 含不可克隆的内容时退回 JSON 往返
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}
