/**
 * 节点绘制样式（移植自现有系统 CustomRenderer.ts，配色按附图 web-02 调整）：
 * 开始（绿）、审批（浅蓝卡）、条件（橙菱形）、结束（红）、抄送（紫色 ServiceTask + 信封图标）。
 * bpmn-js 的默认绘制把 fill / stroke / font-size 写在元素的 inline style 上，
 * 因此这里直接改 inline style，避免被默认样式覆盖。
 */

import type BpmnRenderer from 'bpmn-js/lib/draw/BpmnRenderer';
import type {
  Connection as BpmnConnection,
  Shape as BpmnShape,
} from 'bpmn-js/lib/model/Types';
import type {
  ConnectionLike,
  ElementLike,
  ShapeLike,
} from 'diagram-js/lib/core/Types';
import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';
import {
  CONDITION_NAME_FONT_SIZE,
  CONDITION_NAME_LINE_HEIGHT,
  CONDITION_NAME_PADDING_Y,
  type ConditionLabelLayout,
  conditionLabelLayout,
  edgeLabelObstacleRects,
  type LabelRect,
  lookupElkEdgeLabelRect,
  lookupNodeLabelRect,
  nodeLabelLayoutFor,
  placeEdgeLabel,
} from '../edgeLabels';
import { edgeDisplayOf } from '../edgeSemantics';
import type WorkflowEdgeContext from './edgeContext';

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

interface Point {
  x: number;
  y: number;
}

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

function waypointsOf(connection: ConnectionLike): Point[] {
  const raw = (connection as { waypoints?: Point[] }).waypoints ?? [];
  return raw
    .filter(
      (point) => typeof point?.x === 'number' && typeof point?.y === 'number',
    )
    .map((point) => ({ x: point.x, y: point.y }));
}

function drawDefaultSlash(
  document: Document,
  visuals: SVGElement,
  points: Point[],
  stroke: string,
): void {
  if (points.length < 2) {
    return;
  }
  const start = points[0];
  const next = points[1];
  const length = Math.hypot(next.x - start.x, next.y - start.y);
  if (length < 1) {
    return;
  }
  const unitX = (next.x - start.x) / length;
  const unitY = (next.y - start.y) / length;
  const offset = Math.min(12, length / 2);
  const centerX = start.x + unitX * offset;
  const centerY = start.y + unitY * offset;
  const cos = Math.cos(-Math.PI / 4);
  const sin = Math.sin(-Math.PI / 4);
  const slashX = (unitX * cos - unitY * sin) * 5;
  const slashY = (unitX * sin + unitY * cos) * 5;
  const slash = svgCreate(document, 'line', {
    x1: Number((centerX - slashX).toFixed(2)),
    y1: Number((centerY - slashY).toFixed(2)),
    x2: Number((centerX + slashX).toFixed(2)),
    y2: Number((centerY + slashY).toFixed(2)),
  });
  slash.style.stroke = stroke;
  slash.style.strokeWidth = '1.6px';
  slash.style.fill = 'none';
  visuals.appendChild(slash);
}

function drawEdgeLabel(
  document: Document,
  visuals: SVGElement,
  box: LabelRect,
  label: string,
  fullLabel: string,
  textColor: string,
): void {
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const group = svgCreate(document, 'g', {
    'data-edge-label': fullLabel,
  });
  const title = document.createElementNS(SVG_NS, 'title');
  title.textContent = fullLabel;
  group.appendChild(title);
  const rect = svgCreate(document, 'rect', {
    x: Number(box.x.toFixed(2)),
    y: Number(box.y.toFixed(2)),
    width: Number(box.width.toFixed(2)),
    height: Number(box.height.toFixed(2)),
    rx: 4,
  });
  rect.style.fill = 'var(--lc-wf-color-bg-container)';
  group.appendChild(rect);
  const text = svgCreate(document, 'text', {
    x: Number(centerX.toFixed(2)),
    y: Number(centerY.toFixed(2)),
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
  });
  text.textContent = label;
  text.style.fontFamily = 'inherit';
  text.style.fontSize = '12px';
  text.style.fontWeight = '400';
  text.style.fill = textColor;
  group.appendChild(text);
  visuals.appendChild(group);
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

/**
 * 节点外置名称（条件 / 窄屏排版下的开始与结束）：白底、文字居中、最多两行。
 * 位置由 FlowCanvas 的 positionNodeLabels 同步到 label 元素的 x/y/width/height。
 * 外层包一层 <g>，避免节点状态样式把白底矩形染成状态色/描边。
 */
function drawExternalNodeLabel(
  document: Document,
  visuals: SVGElement,
  layout: ConditionLabelLayout,
): SVGElement {
  const wrapper = svgCreate(document, 'g', {});
  const background = svgCreate(document, 'rect', {
    x: 0,
    y: 0,
    width: Number(layout.width.toFixed(2)),
    height: Number(layout.height.toFixed(2)),
    rx: 4,
  });
  background.style.fill = 'var(--lc-wf-color-bg-container)';
  background.style.stroke = 'none';
  wrapper.appendChild(background);
  const text = svgCreate(document, 'text', {
    x: Number((layout.width / 2).toFixed(2)),
    y: Number(
      (CONDITION_NAME_PADDING_Y + CONDITION_NAME_LINE_HEIGHT / 2).toFixed(2),
    ),
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
  });
  layout.lines.forEach((line, index) => {
    const tspan = svgCreate(document, 'tspan', {
      x: Number((layout.width / 2).toFixed(2)),
      y: Number(
        (
          CONDITION_NAME_PADDING_Y +
          CONDITION_NAME_LINE_HEIGHT / 2 +
          index * CONDITION_NAME_LINE_HEIGHT
        ).toFixed(2),
      ),
    });
    tspan.textContent = line;
    text.appendChild(tspan);
  });
  text.style.fontFamily = 'inherit';
  text.style.fontSize = `${CONDITION_NAME_FONT_SIZE}px`;
  text.style.fontWeight = '500';
  text.style.fill = 'var(--lc-wf-canvas-text)';
  text.style.stroke = 'none';
  wrapper.appendChild(text);
  visuals.appendChild(wrapper);
  return wrapper;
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
  static $inject = ['eventBus', 'bpmnRenderer', 'workflowEdgeContext'];

  private readonly bpmnRenderer: BpmnRenderer;
  private readonly edgeContext: WorkflowEdgeContext;

  constructor(
    eventBus: ConstructorParameters<typeof BaseRenderer>[0],
    bpmnRenderer: BpmnRenderer,
    edgeContext: WorkflowEdgeContext,
  ) {
    super(eventBus, HIGH_PRIORITY);
    this.bpmnRenderer = bpmnRenderer;
    this.edgeContext = edgeContext;
  }

  canRender(_element: ElementLike): boolean {
    return true;
  }

  /** 连线语义：正常/条件/默认/审批后生效的线型、标签与起点斜杠。 */
  drawConnection(visuals: SVGElement, connection: ConnectionLike): SVGElement {
    const path = this.bpmnRenderer.drawConnection(
      visuals,
      connection as unknown as BpmnConnection,
    );
    const workflow = this.edgeContext.workflow;
    const edge = workflow?.edges.find((item) => item.id === connection.id);
    const display = edgeDisplayOf(
      edge ?? {
        id: connection.id,
        sourceId: '',
        targetId: '',
        condition: null,
        isDefault: false,
      },
      workflow,
      this.edgeContext.form,
    );
    const stroke = display.dashed
      ? 'var(--lc-wf-color-warning)'
      : 'var(--lc-wf-color-text-secondary)';
    for (const item of Array.from(visuals.querySelectorAll('path'))) {
      item.style.stroke = stroke;
      item.style.strokeWidth = '1.6px';
      if (display.dashed) {
        item.style.strokeDasharray = '6 4';
      } else {
        item.style.removeProperty('stroke-dasharray');
      }
    }
    const points = waypointsOf(connection);
    if (display.slash) {
      drawDefaultSlash(visuals.ownerDocument, visuals, points, stroke);
    }
    if (display.label && display.fullLabel) {
      const obstacles = workflow ? edgeLabelObstacleRects(workflow) : [];
      const placement = placeEdgeLabel({
        points,
        label: display.label,
        elkRect: lookupElkEdgeLabelRect(connection.id, points),
        obstacles,
      });
      drawEdgeLabel(
        visuals.ownerDocument,
        visuals,
        placement.rect,
        display.label,
        display.fullLabel,
        display.dashed
          ? 'var(--lc-wf-color-warning)'
          : 'var(--lc-wf-color-text-secondary)',
      );
    }
    return path;
  }

  getConnectionPath(connection: ConnectionLike): string {
    return this.bpmnRenderer.getConnectionPath(
      connection as unknown as BpmnConnection,
    );
  }

  drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    const bpmnElement = element as BpmnShape;
    const type: string = element.type;
    const labelTarget = (element as ShapeLike & { labelTarget?: BpmnShape })
      .labelTarget;
    if (type === 'label' && labelTarget) {
      const targetType = labelTarget.businessObject?.$type ?? labelTarget.type;
      const name = labelTarget.businessObject?.name ?? labelTarget.name ?? '';
      if (targetType === 'bpmn:ExclusiveGateway') {
        return drawExternalNodeLabel(
          visuals.ownerDocument,
          visuals,
          conditionLabelLayout(name),
        );
      }
      if (targetType === 'bpmn:EndEvent') {
        const layout = nodeLabelLayoutFor('end', name);
        if (layout) {
          return drawExternalNodeLabel(visuals.ownerDocument, visuals, layout);
        }
      }
      if (
        targetType === 'bpmn:StartEvent' &&
        typeof labelTarget.x === 'number' &&
        typeof labelTarget.y === 'number'
      ) {
        const registered = lookupNodeLabelRect(labelTarget.id, {
          position: { x: labelTarget.x, y: labelTarget.y },
          name,
        });
        if (registered) {
          const layout = nodeLabelLayoutFor('start', name);
          if (layout) {
            return drawExternalNodeLabel(
              visuals.ownerDocument,
              visuals,
              layout,
            );
          }
        }
      }
    }
    const shape = this.bpmnRenderer.drawShape(visuals, bpmnElement);
    styleTexts(visuals);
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
