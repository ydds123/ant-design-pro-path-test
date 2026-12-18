import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import minimapModule from 'diagram-js-minimap';
import {
  canMoveCanvasElements,
  isCanvasLabelElement,
  resolveSelectableElement,
} from '../labelRules';
import { shouldMountMinimap } from '../minimap';
import WorkflowLabelBehavior from '../modules/labelBehavior';
import {
  markerTargetsForNode,
  NODE_DIMMED_MARKER,
  NODE_STATE_MARKERS,
} from '../stateMarkers';

interface TestElement {
  id: string;
  type?: string;
  labelTarget?: TestElement | null;
}

const NODE: TestElement = { id: 'node-1', type: 'bpmn:UserTask' };
const LABEL: TestElement = {
  id: 'node-1_label',
  type: 'label',
  labelTarget: NODE,
};

describe('UX8 节点名称标签：不可单独拖动、不单独选中', () => {
  it('标签元素不可移动到别处，节点本身仍可移动', () => {
    expect(isCanvasLabelElement(LABEL)).toBe(true);
    expect(
      isCanvasLabelElement({
        id: 'label-2',
        type: 'bpmn:ExclusiveGateway',
        labelTarget: NODE,
      }),
    ).toBe(true);
    expect(isCanvasLabelElement(NODE)).toBe(false);
    expect(isCanvasLabelElement(null)).toBe(false);
    expect(canMoveCanvasElements([LABEL])).toBe(false);
    expect(canMoveCanvasElements([LABEL, NODE])).toBe(false);
    expect(canMoveCanvasElements([NODE])).toBe(true);
  });

  it('点击 / 选中标签时改为选中宿主节点', () => {
    expect(resolveSelectableElement(LABEL)).toBe(NODE);
    expect(resolveSelectableElement(NODE)).toBe(NODE);
    expect(resolveSelectableElement(null)).toBeNull();

    const handlers = new Map<
      string,
      Array<(event: Record<string, unknown>) => void>
    >();
    const eventBus = {
      on: (
        type: string,
        priorityOrHandler: number | ((event: Record<string, unknown>) => void),
        maybeHandler?: (event: Record<string, unknown>) => void,
      ) => {
        const handler =
          typeof priorityOrHandler === 'function'
            ? priorityOrHandler
            : maybeHandler;
        if (!handler) {
          return;
        }
        const list = handlers.get(type) ?? [];
        list.push(handler);
        handlers.set(type, list);
      },
    };
    const select = jest.fn<void, [TestElement[]]>();
    new WorkflowLabelBehavior(
      eventBus as unknown as ConstructorParameters<
        typeof WorkflowLabelBehavior
      >[0],
      { select },
    );

    const clickEvent: { element?: TestElement } = { element: LABEL };
    handlers.get('element.click')?.[0](clickEvent as Record<string, unknown>);
    expect(clickEvent.element).toBe(NODE);

    handlers.get('selection.changed')?.[0]({
      newSelection: [LABEL],
    });
    expect(select).toHaveBeenCalledWith([NODE]);
  });
});

describe('UX8 鸟瞰图挂载', () => {
  it('编辑器 / 只读进度图都挂载，APP 窄屏（fitWidth）不挂载', () => {
    expect(shouldMountMinimap({ fitWidth: false })).toBe(true);
    expect(shouldMountMinimap({})).toBe(true);
    expect(shouldMountMinimap({ fitWidth: true })).toBe(false);
  });

  it('鸟瞰图模块默认收起，挂载后点一下展开、再点收起', () => {
    interface MinimapInstance {
      isOpen(): boolean;
      toggle(open?: boolean): void;
    }
    const declarations = minimapModule as unknown as {
      minimap: [string, new (...args: unknown[]) => MinimapInstance];
    };
    const MinimapClass = declarations.minimap[1];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const listeners = new Map<
      string,
      Array<(event: { open?: boolean }) => void>
    >();
    const eventBus = {
      on: (
        types: string | string[],
        handler: (event: { open?: boolean }) => void,
      ) => {
        for (const type of Array.isArray(types) ? types : [types]) {
          const list = listeners.get(type) ?? [];
          list.push(handler);
          listeners.set(type, list);
        }
      },
      fire: (type: string, event: { open?: boolean }) => {
        for (const handler of listeners.get(type) ?? []) {
          handler(event);
        }
      },
    };
    const canvas = {
      getContainer: () => container,
      findRoot: (element: unknown) => element,
      viewbox: () => ({
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        scale: 1,
        inner: { x: 0, y: 0, width: 100, height: 100 },
        outer: { width: 100, height: 100 },
      }),
    };
    const elementRegistry = { getGraphics: () => null };
    const injector = { get: () => undefined };
    const minimap = new MinimapClass(
      { open: false },
      injector,
      eventBus,
      canvas,
      elementRegistry,
    );
    const root = container.querySelector('.djs-minimap');
    expect(root).toBeTruthy();
    expect(root?.classList.contains('open')).toBe(false);
    expect(minimap.isOpen()).toBe(false);

    const toggle = container.querySelector('.toggle');
    expect(toggle).toBeTruthy();
    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(minimap.isOpen()).toBe(true);
    expect(root?.classList.contains('open')).toBe(true);

    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(minimap.isOpen()).toBe(false);
    expect(root?.classList.contains('open')).toBe(false);
    container.remove();
  });
});

describe('UX8 状态样式不命中 label 标签', () => {
  it('done / active / pending / skipped 只给节点形状加 marker，标签不挂状态 marker；dimmed 仅整体淡化', () => {
    for (const marker of NODE_STATE_MARKERS) {
      expect(markerTargetsForNode(NODE, [LABEL], marker)).toEqual([NODE]);
    }
    expect(markerTargetsForNode(NODE, [LABEL], NODE_DIMMED_MARKER)).toEqual([
      NODE,
      LABEL,
    ]);
  });

  it('canvas.css 中状态着色选择器只作用于节点形状，不命中 label 的 text / g', () => {
    const css = readFileSync(join(__dirname, '..', 'canvas.css'), 'utf-8');
    const blocks =
      css.match(
        /[^{}]*\.lc-state-(?:done|active|pending|skipped)[^{}]*\{[^}]*\}/g,
      ) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      const selectorPart = block.slice(0, block.indexOf('{'));
      expect(selectorPart).not.toContain('> :first-child');
      expect(selectorPart).not.toMatch(/(^|[\s,>])text([\s,{:.]|$)/);
      expect(selectorPart).not.toMatch(/(^|[\s,>])g([\s,{:.]|$)/);
      const declarations = block.slice(block.indexOf('{'));
      if (/(stroke|fill)\s*:/.test(declarations)) {
        const selectors = selectorPart
          .split(',')
          .map((selector) => selector.trim())
          .filter((selector) => selector.length > 0);
        expect(selectors.length).toBeGreaterThan(0);
        for (const selector of selectors) {
          expect(selector).toMatch(/(rect|circle|polygon|path)/);
        }
      }
    }
  });
});
