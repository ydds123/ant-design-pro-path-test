import { deepClone } from '../engine/clone';
import { normalizeCanvas } from '../engine/rules/canvasOps';
import { normalizeCategoryDepth } from '../engine/rules/category';
import { normalizeSystemFieldNames } from '../engine/rules/systemFieldNames';
import { ensureSystemFieldRecords } from '../engine/rules/workflowSystemFields';
import type { ConfigSnapshot } from '../engine/types';

/**
 * 续编静默归一（R2 裁定）：把历史草稿中「分组内的自定义表格」等不合规结构
 * 规范成当前画布规则，并把历史分类深度「不限/5 层」收敛到 1–4 层限制，
 * 供载入时对 snapshot 与已保存快照同时应用，这样归一本身不会把页面标成未保存。
 *
 * 纯函数：不读 store，不依赖 React。
 */
export function normalizeSnapshot(snapshot: ConfigSnapshot): ConfigSnapshot {
  const next = deepClone(snapshot);
  next.form = ensureSystemFieldRecords(
    normalizeSystemFieldNames(normalizeCanvas(next.form)),
  );
  if (next.list.category) {
    next.list.category = {
      ...next.list.category,
      maxDepth: normalizeCategoryDepth(next.list.category.maxDepth),
    };
  }
  return next;
}
