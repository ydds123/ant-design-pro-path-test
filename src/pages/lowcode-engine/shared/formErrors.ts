import type { ID } from '../engine/types';

/** 校验失败后提示的错误数量文案（R2-C 自拟，PRD 未给原文）。 */
export function validationCountText(count: number): string {
  return `有 ${count} 项未通过校验，请检查标红的字段`;
}

/** 按表单顺序取第一个校验失败的字段；errors 为空时返回 undefined。 */
export function firstErrorFieldId(errors: Record<ID, string>): ID | undefined {
  for (const [fieldId, message] of Object.entries(errors)) {
    if (message) {
      return fieldId;
    }
  }
  return undefined;
}

/**
 * 把视口与键盘焦点带到指定字段（PRD 4.1「定位该字段」、R2-C R-16）。
 * container 传表单容器（通常是抽屉内容区），只在容器内查找，避免同页多个表单互相干扰。
 */
export function revealField(
  container: HTMLElement | null,
  fieldId: ID,
): boolean {
  if (!container) {
    return false;
  }
  const blocks = Array.from(
    container.querySelectorAll<HTMLElement>('[data-field-id]'),
  );
  const block = blocks.find((item) => item.dataset.fieldId === fieldId);
  if (!block) {
    return false;
  }
  if (typeof block.scrollIntoView === 'function') {
    block.scrollIntoView({ block: 'center' });
  }
  const focusable = block.querySelector<HTMLElement>(
    'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  focusable?.focus({ preventScroll: true });
  return true;
}
