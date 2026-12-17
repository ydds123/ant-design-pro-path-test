/**
 * 节点快捷菜单（移植自现有系统 CustomContextPadProvider.ts）：
 * - 「追加节点」只列本 demo 五种节点：开始、审批、条件、结束、抄送；
 * - 保留「连接」与「删除」；开始节点不可删除、有开始节点时不再追加开始节点；
 * - 追加节点同样走 elementFactory + autoPlace / create.start。
 */

import { canCreateNode, canDeleteNode } from '../connectionRules';
import { nodeKindFromBpmnType } from '../convert';
import type { CanvasNodeKind } from '../types';
import { defaultNodeName } from './names';

export interface ContextPadElement {
  id: string;
  type: string;
  name?: string;
  businessObject?: {
    name?: string;
  } | null;
}

interface ContextPadEntryAction {
  click?: (event: Event, element: ContextPadElement) => void;
  dragstart?: (event: Event, element: ContextPadElement) => void;
}

export interface ContextPadEntry {
  group?: string;
  className?: string;
  title?: string;
  separator?: boolean;
  action?: ContextPadEntryAction;
}

interface ContextPadLike {
  registerProvider(provider: ContextPadProviderShape): void;
}

interface ContextPadProviderShape {
  getContextPadEntries(
    element: ContextPadElement,
  ): Record<string, ContextPadEntry>;
  getMultiElementContextPadEntries?(
    elements: ContextPadElement[],
  ): Record<string, ContextPadEntry>;
}

interface ElementFactoryLike {
  createShape(attrs: { type: string }): ContextPadElement;
}

interface CreateLike {
  start(
    event: Event,
    shape: ContextPadElement,
    context?: { source?: ContextPadElement } | null,
  ): void;
}

interface ConnectLike {
  start(event: Event, element: ContextPadElement): void;
}

interface ModelingLike {
  removeElements(elements: ContextPadElement[]): void;
}

interface AutoPlaceLike {
  append(source: ContextPadElement, shape: ContextPadElement): void;
}

interface InjectorLike {
  get<T>(name: string, strict?: boolean): T;
}

interface ElementRegistryLike {
  getAll(): ContextPadElement[];
}

const APPEND_ITEMS: Array<{
  key: string;
  kind: CanvasNodeKind;
  type: string;
  className: string;
  title: string;
}> = [
  {
    key: 'append.start',
    kind: 'start',
    type: 'bpmn:StartEvent',
    className: 'bpmn-icon-start-event-none',
    title: '开始节点',
  },
  {
    key: 'append.approval',
    kind: 'approval',
    type: 'bpmn:UserTask',
    className: 'bpmn-icon-user-task',
    title: '审批节点',
  },
  {
    key: 'append.condition',
    kind: 'condition',
    type: 'bpmn:ExclusiveGateway',
    className: 'bpmn-icon-gateway-xor',
    title: '条件节点',
  },
  {
    key: 'append.end',
    kind: 'end',
    type: 'bpmn:EndEvent',
    className: 'bpmn-icon-end-event-none',
    title: '结束节点',
  },
  {
    key: 'append.cc',
    kind: 'cc',
    type: 'bpmn:ServiceTask',
    className: 'bpmn-icon-service-task',
    title: '抄送节点',
  },
];

function existingNodeNames(registry: ElementRegistryLike): string[] {
  const names: string[] = [];
  for (const element of registry.getAll()) {
    if (element.type === 'label' || !nodeKindFromBpmnType(element.type)) {
      continue;
    }
    const name = element.businessObject?.name ?? element.name ?? '';
    if (name.trim().length > 0) {
      names.push(name);
    }
  }
  return names;
}

function existingKinds(registry: ElementRegistryLike): CanvasNodeKind[] {
  const kinds: CanvasNodeKind[] = [];
  for (const element of registry.getAll()) {
    const kind = nodeKindFromBpmnType(element.type);
    if (kind) {
      kinds.push(kind);
    }
  }
  return kinds;
}

export default class WorkflowContextPadProvider
  implements ContextPadProviderShape
{
  static $inject = [
    'contextPad',
    'injector',
    'modeling',
    'elementFactory',
    'connect',
    'create',
    'elementRegistry',
  ];

  private readonly modeling: ModelingLike;
  private readonly elementFactory: ElementFactoryLike;
  private readonly connect: ConnectLike;
  private readonly create: CreateLike;
  private readonly elementRegistry: ElementRegistryLike;
  private readonly autoPlace: AutoPlaceLike | null;

  constructor(
    contextPad: ContextPadLike,
    injector: InjectorLike,
    modeling: ModelingLike,
    elementFactory: ElementFactoryLike,
    connect: ConnectLike,
    create: CreateLike,
    elementRegistry: ElementRegistryLike,
  ) {
    this.modeling = modeling;
    this.elementFactory = elementFactory;
    this.connect = connect;
    this.create = create;
    this.elementRegistry = elementRegistry;
    const autoPlace = injector.get<AutoPlaceLike | false>('autoPlace', false);
    this.autoPlace = autoPlace || null;
    contextPad.registerProvider(this);
  }

  private createNamedShape(
    kind: CanvasNodeKind,
    type: string,
  ): ContextPadElement {
    const shape = this.elementFactory.createShape({ type });
    const name = defaultNodeName(kind, existingNodeNames(this.elementRegistry));
    if (!shape.businessObject) {
      shape.businessObject = {};
    }
    shape.businessObject.name = name;
    shape.name = name;
    return shape;
  }

  private appendActions(
    kind: CanvasNodeKind,
    type: string,
    source: ContextPadElement,
  ): ContextPadEntry['action'] {
    const startCreate = (event: Event) => {
      const shape = this.createNamedShape(kind, type);
      this.create.start(event, shape, { source });
    };
    return {
      dragstart: startCreate,
      click: (event: Event) => {
        if (this.autoPlace) {
          const shape = this.createNamedShape(kind, type);
          this.autoPlace.append(source, shape);
          return;
        }
        startCreate(event);
      },
    };
  }

  getContextPadEntries(
    element: ContextPadElement,
  ): Record<string, ContextPadEntry> {
    if (element.type === 'label') {
      return {};
    }
    const kind = nodeKindFromBpmnType(element.type);
    if (!kind) {
      return {};
    }
    const actions: Record<string, ContextPadEntry> = {};
    const kinds = existingKinds(this.elementRegistry);

    if (kind !== 'end') {
      for (const item of APPEND_ITEMS) {
        if (!canCreateNode(item.kind, kinds)) {
          // 已有开始节点时保留「开始节点」占位并置灰禁用
          actions[item.key] = {
            group: 'model',
            className: `${item.className} lc-context-pad-disabled`,
            title: `${item.title}（只能有一个开始节点）`,
            action: {
              click: () => undefined,
              dragstart: (event: Event) => {
                event.preventDefault();
              },
            },
          };
          continue;
        }
        actions[item.key] = {
          group: 'model',
          className: item.className,
          title: item.title,
          action: this.appendActions(item.kind, item.type, element),
        };
      }
    }

    if (kind !== 'end') {
      actions.connect = {
        group: 'connect',
        className: 'bpmn-icon-connection-multi',
        title: '连接',
        action: {
          click: (event: Event, source: ContextPadElement) => {
            this.connect.start(event, source);
          },
        },
      };
    }

    if (canDeleteNode(kind)) {
      actions.delete = {
        group: 'edit',
        className: 'bpmn-icon-trash',
        title: '删除',
        action: {
          click: (_event: Event, target: ContextPadElement) => {
            this.modeling.removeElements([target]);
          },
        },
      };
    }

    return actions;
  }

  getMultiElementContextPadEntries(
    elements: ContextPadElement[],
  ): Record<string, ContextPadEntry> {
    const kinds = elements
      .map((element) => nodeKindFromBpmnType(element.type))
      .filter((kind): kind is CanvasNodeKind => kind !== null);
    if (kinds.length === 0 || kinds.some((kind) => !canDeleteNode(kind))) {
      return {};
    }
    return {
      delete: {
        group: 'edit',
        className: 'bpmn-icon-trash',
        title: '删除',
        action: {
          click: () => {
            this.modeling.removeElements([...elements]);
          },
        },
      },
    };
  }
}
