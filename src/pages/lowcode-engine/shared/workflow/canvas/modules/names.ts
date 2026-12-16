import type { CanvasNodeKind } from '../types';

const BASE_NAMES: Record<CanvasNodeKind, string> = {
  start: '开始',
  approval: '审批节点',
  condition: '条件分支',
  cc: '抄送节点',
  end: '结束节点',
};

/** 名称去重：重名时在末尾追加 2、3…（与 workbench/workflow/ops.ts 的 uniqueNodeName 一致）。 */
export function uniqueNodeName(base: string, names: string[]): string {
  const taken = new Set(names.map((name) => name.trim()));
  if (!taken.has(base)) {
    return base;
  }
  let index = 2;
  while (taken.has(`${base}${index}`)) {
    index += 1;
  }
  return `${base}${index}`;
}

export function defaultNodeName(
  kind: CanvasNodeKind,
  existingNames: string[],
): string {
  return uniqueNodeName(BASE_NAMES[kind], existingNames);
}
