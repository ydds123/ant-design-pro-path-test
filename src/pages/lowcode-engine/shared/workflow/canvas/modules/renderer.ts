/**
 * 节点绘制样式（移植自现有系统 CustomRenderer.ts，配色按附图 web-02 调整）：
 * 开始（绿）、审批（浅蓝卡）、条件（橙菱形）、结束（红）、抄送（紫色 ServiceTask + 信封图标）。
 * bpmn-js 的默认绘制把 fill / stroke / font-size 写在元素的 inline style 上，
 * 因此这里直接改 inline style，避免被默认样式覆盖。
 */

import type BpmnRenderer from 'bpmn-js/lib/draw/BpmnRenderer';
import type { Shape as BpmnShape } from 'bpmn-js/lib/model/Types';
import type { ElementLike, ShapeLike } from 'diagram-js/lib/core/Types';
import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';

const HIGH_PRIORITY = 1500;
const SVG_NS = 'http://www.w3.org/2000/svg';

type EventDefinitionLike = { $type?: string };

type ElementWithExtras = {
  type: string;
  labelTarget?: unknown;
  businessObject?: {
    implementation?: string;
    eventDefinitions?: EventDefinitionLike[];
  } | null;
};

function svgCreate<K extends keyof SVGElementTagNameMap>(
  document: Document,
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function stylePrimaryShape(
  shape: SVGElement,
  fill: string,
  stroke: string,
  strokeWidth: string,
): void {
  shape.style.fill = fill;
  shape.style.stroke = stroke;
  shape.style.strokeWidth = strokeWidth;
}

function recolorMarkers(
  visuals: SVGElement,
  primary: SVGElement,
  stroke: string,
  fill?: string,
): void {
  for (const child of Array.from(visuals.children)) {
    if (child === primary) {
      continue;
    }
    if (!(child instanceof SVGElement)) {
      continue;
    }
    const tag = child.tagName.toLowerCase();
    if (
      tag === 'path' ||
      tag === 'circle' ||
      tag === 'polygon' ||
      tag === 'rect'
    ) {
      child.style.stroke = stroke;
      if (fill) {
        const currentFill = (
          child.style.fill ||
          child.getAttribute('fill') ||
          ''
        ).toLowerCase();
        if (
          currentFill.length > 0 &&
          currentFill !== 'none' &&
          currentFill !== 'white' &&
          currentFill !== 'transparent' &&
          currentFill !== 'var(--lc-wf-color-text-light)'
        ) {
          child.style.fill = fill;
        }
      }
    }
  }
}

function styleTexts(visuals: SVGElement): void {
  for (const text of Array.from(visuals.querySelectorAll('text'))) {
    text.style.fontFamily = 'inherit';
    text.style.fontSize = '15px';
    text.style.fontWeight = '500';
    text.style.fill = 'var(--lc-wf-canvas-text)';
  }
}

export default class CustomRenderer extends BaseRenderer {
  static $inject = ['eventBus', 'bpmnRenderer'];

  private readonly bpmnRenderer: BpmnRenderer;

  constructor(
    eventBus: ConstructorParameters<typeof BaseRenderer>[0],
    bpmnRenderer: BpmnRenderer,
  ) {
    super(eventBus, HIGH_PRIORITY);
    this.bpmnRenderer = bpmnRenderer;
  }

  canRender(_element: ElementLike): boolean {
    return true;
  }

  drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    const bpmnElement = element as BpmnShape;
    const shape = this.bpmnRenderer.drawShape(visuals, bpmnElement);
    styleTexts(visuals);
    const type: string = element.type;
    const businessObject: ElementWithExtras['businessObject'] =
      element.businessObject;
    const width = bpmnElement.width;
    const height = bpmnElement.height;
    const document = visuals.ownerDocument;

    switch (type) {
      case 'bpmn:StartEvent': {
        stylePrimaryShape(
          shape,
          'var(--lc-wf-node-start-bg)',
          'var(--lc-wf-node-start-stroke)',
          '2px',
        );
        const triangle = svgCreate(document, 'polygon', {
          points: [
            `${width / 2 - 4},${height / 2 - 6}`,
            `${width / 2 + 7},${height / 2}`,
            `${width / 2 - 4},${height / 2 + 6}`,
          ].join(' '),
          fill: 'var(--lc-wf-node-start-stroke)',
        });
        visuals.appendChild(triangle);
        return shape;
      }
      case 'bpmn:EndEvent': {
        const definitions = businessObject?.eventDefinitions ?? [];
        const terminated = definitions.some(
          (definition) => definition.$type === 'bpmn:TerminateEventDefinition',
        );
        stylePrimaryShape(
          shape,
          terminated
            ? 'var(--lc-wf-node-end-stroke)'
            : 'var(--lc-wf-node-end-bg)',
          'var(--lc-wf-node-end-stroke)',
          '2px',
        );
        const squareSize = terminated ? 10 : 12;
        const square = svgCreate(document, 'rect', {
          x: width / 2 - squareSize / 2,
          y: height / 2 - squareSize / 2,
          width: squareSize,
          height: squareSize,
          rx: 1,
          fill: terminated
            ? 'var(--lc-wf-color-text-light)'
            : 'var(--lc-wf-node-end-stroke)',
        });
        visuals.appendChild(square);
        return shape;
      }
      case 'bpmn:UserTask': {
        stylePrimaryShape(
          shape,
          'var(--lc-wf-node-approval-bg)',
          'var(--lc-wf-node-approval-stroke)',
          '2px',
        );
        recolorMarkers(
          visuals,
          shape,
          'var(--lc-wf-node-approval-icon)',
          'var(--lc-wf-node-approval-icon)',
        );
        return shape;
      }
      case 'bpmn:ExclusiveGateway': {
        stylePrimaryShape(
          shape,
          'var(--lc-wf-node-condition-bg)',
          'var(--lc-wf-node-condition-stroke)',
          '2px',
        );
        recolorMarkers(
          visuals,
          shape,
          'var(--lc-wf-node-condition-stroke)',
          'var(--lc-wf-node-condition-stroke)',
        );
        const cross = svgCreate(document, 'path', {
          d: `M ${width / 2 - 6} ${height / 2 - 6} L ${width / 2 + 6} ${height / 2 + 6} M ${width / 2 + 6} ${height / 2 - 6} L ${width / 2 - 6} ${height / 2 + 6}`,
          stroke: 'var(--lc-wf-node-condition-stroke)',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          fill: 'none',
        });
        visuals.appendChild(cross);
        return shape;
      }
      case 'bpmn:ServiceTask': {
        stylePrimaryShape(
          shape,
          'var(--lc-wf-node-cc-bg)',
          'var(--lc-wf-node-cc-stroke)',
          '2px',
        );
        recolorMarkers(visuals, shape, 'var(--lc-wf-node-cc-stroke)');
        // 紫色抄送图标（信封）
        const icon = svgCreate(document, 'g', {
          transform: `translate(${width / 2 - 11}, ${height / 2 - 18})`,
        });
        icon.appendChild(
          svgCreate(document, 'rect', {
            x: 0,
            y: 0,
            width: 22,
            height: 15,
            rx: 2,
            fill: 'var(--lc-wf-node-cc-stroke)',
          }),
        );
        icon.appendChild(
          svgCreate(document, 'path', {
            d: 'M 1 2 L 11 9 L 21 2',
            stroke: 'var(--lc-wf-color-text-light)',
            'stroke-width': 1.8,
            fill: 'none',
            'stroke-linejoin': 'round',
          }),
        );
        visuals.appendChild(icon);
        return shape;
      }
      default:
        return shape;
    }
  }

  getShapePath(shape: ShapeLike): string {
    return this.bpmnRenderer.getShapePath(shape as BpmnShape);
  }
}
