/**
 * 节点名称标签（bpmn-js 外部 label）的交互规则（纯函数）：
 * - 标签不能单独拖动，始终跟随节点；
 * - 点击或框选标签时，选中它的宿主节点，不单独选中标签。
 */
export interface CanvasLabelCandidate {
  id?: string;
  type?: string;
  labelTarget?: unknown;
}

/** bpmn-js 的 label 元素（type='label' 或带 labelTarget 的外部标签）。 */
export function isCanvasLabelElement(
  element: CanvasLabelCandidate | null | undefined,
): boolean {
  if (!element) {
    return false;
  }
  return element.type === 'label' || Boolean(element.labelTarget);
}

/** 选中标签时改选宿主节点；普通元素原样返回。 */
export function resolveSelectableElement<T extends { labelTarget?: T | null }>(
  element: T | null | undefined,
): T | null {
  if (!element) {
    return null;
  }
  return element.labelTarget ?? element;
}

/** 是否允许移动这组元素：只要包含 label 元素就不允许（节点标签不可单独拖动）。 */
export function canMoveCanvasElements(
  elements: readonly CanvasLabelCandidate[],
): boolean {
  if (elements.length === 0) {
    return false;
  }
  return elements.every((element) => !isCanvasLabelElement(element));
}
