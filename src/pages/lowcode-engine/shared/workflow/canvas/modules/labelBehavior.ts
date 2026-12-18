/**
 * 节点名称标签交互（编辑模式）：
 * - 点击标签时改选宿主节点（SelectionBehavior 之前把事件元素替换为 labelTarget）；
 * - 框选 / 其它途径选中标签时，统一归并为其宿主节点，不单独选中标签。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import { isCanvasLabelElement, resolveSelectableElement } from '../labelRules';

interface LabelBehaviorElement {
  id: string;
  type?: string;
  labelTarget?: LabelBehaviorElement | null;
}

interface SelectionLike {
  select(elements: LabelBehaviorElement[]): void;
}

interface ClickEvent {
  element?: LabelBehaviorElement;
}

interface SelectionChangedEvent {
  newSelection?: LabelBehaviorElement[];
}

/** 高于 SelectionBehavior 默认优先级（1000），先于其处理点击。 */
const CLICK_REDIRECT_PRIORITY = 1500;

export default class WorkflowLabelBehavior {
  static $inject = ['eventBus', 'selection'];

  constructor(eventBus: EventBus, selection: SelectionLike) {
    let normalizing = false;
    eventBus.on(
      'element.click',
      CLICK_REDIRECT_PRIORITY,
      (event: ClickEvent) => {
        const target = resolveSelectableElement(event.element);
        if (target && event.element && target !== event.element) {
          event.element = target;
        }
      },
    );
    eventBus.on('selection.changed', (event: SelectionChangedEvent) => {
      if (normalizing) {
        return;
      }
      const selected = event.newSelection ?? [];
      if (!selected.some((element) => isCanvasLabelElement(element))) {
        return;
      }
      const next: LabelBehaviorElement[] = [];
      for (const element of selected) {
        const target = resolveSelectableElement(element);
        if (target && !next.includes(target)) {
          next.push(target);
        }
      }
      normalizing = true;
      try {
        selection.select(next);
      } finally {
        normalizing = false;
      }
    });
  }
}
