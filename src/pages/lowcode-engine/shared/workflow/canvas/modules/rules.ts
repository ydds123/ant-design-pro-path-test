/**
 * 连线规则模块：把 connectionRules.ts 的纯函数接到 bpmn-js Rules 上，
 * 非法连接 / 多余开始节点 / 删除开始节点 / 调整节点尺寸均按 bpmn-js 规则禁止。
 * 规则优先级高于内置 BpmnRules（否则内置规则会先放行自环等操作）。
 */

import type EventBus from 'diagram-js/lib/core/EventBus';
import RuleProvider from 'diagram-js/lib/features/rules/RuleProvider';
import {
  canCreateNode,
  canDeleteNode,
  validateConnection,
} from '../connectionRules';
import { isSupportedBpmnType, nodeKindFromBpmnType } from '../convert';
import { canMoveCanvasElements, isCanvasLabelElement } from '../labelRules';
import type { CanvasNodeKind } from '../types';

interface RuleElement {
  id: string;
  type: string;
  labelTarget?: RuleElement | null;
  source?: RuleElement | null;
  target?: RuleElement | null;
  outgoing?: Array<{ id: string; target?: RuleElement | null }>;
}

interface MoveContext {
  shapes?: RuleElement[];
}

interface ElementRegistryLike {
  getAll(): RuleElement[];
}

interface ConnectionCreateContext {
  source?: RuleElement | null;
  target?: RuleElement | null;
}

interface ConnectionReconnectContext {
  connection?: {
    id: string;
    source?: RuleElement | null;
    target?: RuleElement | null;
  };
  source?: RuleElement | null;
  target?: RuleElement | null;
}

interface ShapeCreateContext {
  shape?: RuleElement;
}

interface ElementsDeleteContext {
  elements?: RuleElement[];
}

function kindOf(
  element: RuleElement | null | undefined,
): CanvasNodeKind | null {
  if (!element) {
    return null;
  }
  return nodeKindFromBpmnType(element.type);
}

/** 当前画布上已有的连线（用于重复连线判断）。 */
function existingConnections(registry: ElementRegistryLike): Array<{
  id: string;
  sourceId: string;
  targetId: string;
}> {
  const result: Array<{ id: string; sourceId: string; targetId: string }> = [];
  for (const element of registry.getAll()) {
    if (element.type !== 'bpmn:SequenceFlow') {
      continue;
    }
    const sourceId = element.source?.id;
    const targetId = element.target?.id;
    if (sourceId && targetId) {
      result.push({ id: element.id, sourceId, targetId });
    }
  }
  return result;
}

function checkConnection(
  registry: ElementRegistryLike,
  source: RuleElement | null | undefined,
  target: RuleElement | null | undefined,
  ignoreEdgeId?: string,
): boolean | undefined {
  if (!source || !target) {
    return false;
  }
  if (!isSupportedBpmnType(source.type) || !isSupportedBpmnType(target.type)) {
    return false;
  }
  const result = validateConnection({
    sourceId: source.id,
    sourceKind: kindOf(source),
    targetId: target.id,
    targetKind: kindOf(target),
    existingEdges: existingConnections(registry),
    ignoreEdgeId,
  });
  return result.allowed ? undefined : false;
}

export default class WorkflowRulesProvider extends RuleProvider {
  static $inject = ['eventBus', 'elementRegistry'];

  private readonly elementRegistry: ElementRegistryLike;

  constructor(eventBus: EventBus, elementRegistry: ElementRegistryLike) {
    super(eventBus);
    this.elementRegistry = elementRegistry;
  }

  init(): void {
    // bpmn-js 内置 BpmnRules 默认优先级 1000，且对 sequenceFlow 允许自环、
    // 对通用 FlowNode 允许创建；本 demo 的规则必须先于内置规则求值。
    const CUSTOM_RULE_PRIORITY = 1500;

    this.addRule(
      'connection.create',
      CUSTOM_RULE_PRIORITY,
      (context: ConnectionCreateContext) =>
        checkConnection(this.elementRegistry, context.source, context.target),
    );

    this.addRule(
      'connection.reconnect',
      CUSTOM_RULE_PRIORITY,
      (context: ConnectionReconnectContext) => {
        const source =
          context.source !== undefined
            ? context.source
            : context.connection?.source;
        const target =
          context.target !== undefined
            ? context.target
            : context.connection?.target;
        return checkConnection(
          this.elementRegistry,
          source,
          target,
          context.connection?.id,
        );
      },
    );

    this.addRule(
      'shape.create',
      CUSTOM_RULE_PRIORITY,
      (context: ShapeCreateContext) => {
        const shape = context.shape;
        if (!shape) {
          return undefined;
        }
        if (!isSupportedBpmnType(shape.type)) {
          return false;
        }
        const kind = kindOf(shape);
        if (!kind) {
          return false;
        }
        if (kind === 'start') {
          const existingKinds: CanvasNodeKind[] = [];
          for (const element of this.elementRegistry.getAll()) {
            const elementKind = kindOf(element);
            if (elementKind) {
              existingKinds.push(elementKind);
            }
          }
          return canCreateNode(kind, existingKinds) ? undefined : false;
        }
        return undefined;
      },
    );

    this.addRule(
      'elements.delete',
      CUSTOM_RULE_PRIORITY,
      (context: ElementsDeleteContext) => {
        const elements = context.elements ?? [];
        for (const element of elements) {
          const kind = kindOf(element);
          if (kind && !canDeleteNode(kind)) {
            return false;
          }
        }
        return undefined;
      },
    );

    // 节点名称标签不能单独拖动，始终跟随节点位置。
    this.addRule(
      'elements.move',
      CUSTOM_RULE_PRIORITY,
      (context: MoveContext) => {
        const shapes = context.shapes ?? [];
        if (shapes.some((shape) => isCanvasLabelElement(shape))) {
          return false;
        }
        return canMoveCanvasElements(shapes) ? undefined : false;
      },
    );

    // 契约只存节点左上角坐标，不存宽高，禁止缩放以免尺寸丢失。
    this.addRule('shape.resize', CUSTOM_RULE_PRIORITY, () => false);
  }
}
