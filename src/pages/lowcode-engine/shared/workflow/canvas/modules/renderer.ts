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
        const currentFill = child.style.fill || child.getAttribute('fill');
        if (
          currentFill &&
          currentFill !== 'none' &&
          currentFill !== 'white' &&
          currentFill !== '#fff' &&
          currentFill !== '#ffffff'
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
    text.style.fill = 'rgba(0, 0, 0, 0.85)';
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
        stylePrimaryShape(shape, '#EEF9F0', '#2BAE66', '2px');
        const triangle = svgCreate(document, 'polygon', {
          points: [
            `${width / 2 - 4},${height / 2 - 6}`,
            `${width / 2 + 7},${height / 2}`,
            `${width / 2 - 4},${height / 2 + 6}`,
          ].join(' '),
          fill: '#2BAE66',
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
          terminated ? '#E5484D' : '#FFF5F5',
          '#E5484D',
          '2px',
        );
        const squareSize = terminated ? 10 : 12;
        const square = svgCreate(document, 'rect', {
          x: width / 2 - squareSize / 2,
          y: height / 2 - squareSize / 2,
          width: squareSize,
          height: squareSize,
          rx: 1,
          fill: terminated ? '#FFFFFF' : '#E5484D',
        });
        visuals.appendChild(square);
        return shape;
      }
      case 'bpmn:UserTask': {
        stylePrimaryShape(shape, '#EEF4FF', '#8FB4FF', '2px');
        recolorMarkers(visuals, shape, '#3B7BF6', '#3B7BF6');
        return shape;
      }
      case 'bpmn:ExclusiveGateway': {
        stylePrimaryShape(shape, '#FFF3E0', '#F59A23', '2px');
        recolorMarkers(visuals, shape, '#F59A23', '#F59A23');
        const cross = svgCreate(document, 'path', {
          d: `M ${width / 2 - 6} ${height / 2 - 6} L ${width / 2 + 6} ${height / 2 + 6} M ${width / 2 + 6} ${height / 2 - 6} L ${width / 2 - 6} ${height / 2 + 6}`,
          stroke: '#F59A23',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          fill: 'none',
        });
        visuals.appendChild(cross);
        return shape;
      }
      case 'bpmn:ServiceTask': {
        stylePrimaryShape(shape, '#F6EDFF', '#8B5CF6', '2px');
        recolorMarkers(visuals, shape, '#8B5CF6');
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
            fill: '#8B5CF6',
          }),
        );
        icon.appendChild(
          svgCreate(document, 'path', {
            d: 'M 1 2 L 11 9 L 21 2',
            stroke: '#FFFFFF',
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
