/**
 * 流程画布（bpmn-js）React 封装：
 * - mode='edit'：Modeler + 自定义模块；commandStack 同步画布改动到 WorkflowConfig；
 *   右侧面板属性修改包装为 workflow.patch 自定义命令，与画布操作共用撤销 / 重做。
 * - mode='view'：NavigatedViewer，支持按节点状态加标记着色、连线高亮（供审批进度使用）。
 */
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import 'diagram-js-minimap/assets/diagram-js-minimap.css';
import { theme } from 'antd';
import Modeler from 'bpmn-js/lib/Modeler';
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { deepClone } from '../../../engine/clone';
import type { FormConfig, ID, WorkflowConfig } from '../../../engine/types';
import { workflowCssVars } from '../tokens';
import {
  BPMN_TYPE_BY_KIND,
  buildBpmnXml,
  diagramFromElements,
  diagramToWorkflow,
  isSupportedBpmnType,
  type NodeFactoryContext,
  nodeKindFromBpmnType,
} from './convert';
import {
  CONDITION_NAME_GAP,
  conditionLabelLayout,
  lookupNodeLabelRect,
  nodeExternalLabelRectOf,
  nodeLabelLayoutFor,
  workflowContentBounds,
} from './edgeLabels';
import { MINIMAP_CONFIG, shouldMountMinimap } from './minimap';
import { getWorkflowCanvasModules } from './modules';
import type WorkflowEdgeContext from './modules/edgeContext';
import { defaultNodeName } from './modules/names';
import { markerTargetsForNode, NODE_DIMMED_MARKER } from './stateMarkers';
import type {
  BpmnElementLike,
  CanvasNodeKind,
  CanvasSelection,
  DiagramConnection,
  FlowNodeState,
} from './types';
import './canvas.css';
import {
  type ContentBounds,
  computeWidthFitViewport,
  WIDTH_FIT_PADDING,
} from './viewportFit';

interface CommandStackService {
  register(
    command: string,
    handler: {
      preExecute?: (context: LayoutCommandContext) => void;
      execute: (context: WorkflowPatchContext | LayoutCommandContext) => null;
      revert: (context: WorkflowPatchContext | LayoutCommandContext) => null;
    },
  ): void;
  execute(
    command: string,
    context: WorkflowPatchContext | LayoutCommandContext,
  ): unknown;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}

interface LayoutMove {
  id: string;
  x: number;
  y: number;
}

interface LayoutEdge {
  id: string;
  waypoints: Array<{ x: number; y: number }>;
}

interface LayoutCommandContext {
  moves: LayoutMove[];
  edges: LayoutEdge[];
}

interface ElementRegistryService {
  getAll(): BpmnElementLike[];
  get(id: string): BpmnElementLike | undefined;
  getGraphics(id: string): SVGElement | null | undefined;
}

interface GraphicsFactoryService {
  update(
    type: 'connection' | 'shape',
    element: BpmnElementLike,
    gfx: SVGElement,
  ): void;
}

interface Viewbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CanvasService {
  zoom(
    scale?: number | 'fit-viewport',
    center?: { x: number; y: number },
  ): number;
  scroll(delta: { dx?: number; dy?: number }): { x: number; y: number };
  viewbox(box?: Viewbox): Viewbox;
  scrollToElement(element: BpmnElementLike, padding?: number): void;
  addMarker(element: BpmnElementLike | string, marker: string): void;
  removeMarker(element: BpmnElementLike | string, marker: string): void;
  resized(): void;
}

interface SelectionService {
  select(elements: BpmnElementLike[]): void;
}

interface ModelingService {
  updateProperties(
    element: BpmnElementLike,
    properties: Record<string, unknown>,
  ): void;
  moveElements(
    shapes: BpmnElementLike[],
    delta: { x: number; y: number },
    parent?: unknown,
  ): void;
  layoutConnection(
    connection: BpmnElementLike,
    hints?: { waypoints?: Array<{ x: number; y: number }> },
  ): void;
  updateWaypoints(
    connection: BpmnElementLike,
    waypoints: Array<{ x: number; y: number }>,
  ): void;
}

interface ElementFactoryService {
  createShape(attrs: { type: string }): BpmnElementLike & {
    businessObject?: { name?: string } | null;
  };
}

interface CreateService {
  start(
    event: Event,
    shape: unknown,
    context?: { source?: BpmnElementLike } | null,
  ): void;
}

interface RuntimeServices {
  commandStack: CommandStackService | null;
  elementRegistry: ElementRegistryService;
  canvas: CanvasService;
  selection: SelectionService;
  modeling: ModelingService | null;
  elementFactory: ElementFactoryService | null;
  create: CreateService | null;
  graphicsFactory: GraphicsFactoryService | null;
  edgeContext: WorkflowEdgeContext | null;
  lassoTool: { toggle(): void } | null;
}

interface WorkflowPatchContext {
  before: WorkflowConfig;
  after: WorkflowConfig;
}

export interface FlowCanvasProps {
  mode: 'edit' | 'view';
  workflow: WorkflowConfig;
  /** 条件摘要等连线标签解析字段名用（只读模式取审批记录版本的表单，取不到时用字段 id） */
  form?: FormConfig | null;
  selectedTarget?: CanvasSelection | null;
  nodeErrors?: ReadonlySet<ID>;
  edgeErrors?: ReadonlySet<ID>;
  /** 只读模式：节点状态标记（已完成 / 进行中 / 未完成 / 未经过） */
  nodeStates?: Record<ID, FlowNodeState>;
  /** 只读模式：本次实例走过的连线（高亮） */
  traversedEdgeIds?: ID[];
  /** 只读模式：未走到且从当前节点不可达的节点（整体淡化） */
  dimmedNodeIds?: ReadonlySet<ID>;
  /** 只读模式：未走过的连线（整体淡化） */
  dimmedEdgeIds?: ReadonlySet<ID>;
  /** 只读模式初始视角按画布宽度适配（APP 查看完整流程），默认整图适应 */
  fitWidth?: boolean;
  /** 只读模式点击节点 */
  onNodeClick?: (nodeId: ID) => void;
  /** 只读模式节点悬浮 / 离开（离开时为 null，供审批进度显示节点详情） */
  onNodeHover?: (nodeId: ID | null) => void;
  /** 为画布新增节点生成默认业务属性 */
  createNode: (context: NodeFactoryContext) => WorkflowConfig['nodes'][number];
  onChange?: (next: WorkflowConfig) => void;
  onSelectionChange?: (selection: CanvasSelection | null) => void;
  onHistoryChange?: (state: {
    canUndo: boolean;
    canRedo: boolean;
    zoom: number;
  }) => void;
}

export interface FlowCanvasHandle {
  fitViewport(): void;
  /** 按画布宽度适配（最小 0.5），APP 查看完整流程的「适应」按钮使用 */
  fitViewportWidth(): void;
  resetView(): void;
  zoomIn(): void;
  zoomOut(): void;
  undo(): void;
  redo(): void;
  startCreate(kind: CanvasNodeKind, event: Event): void;
  locate(target: CanvasSelection): void;
  renameNode(nodeId: ID, name: string): boolean;
  applyPatch(mutate: (draft: WorkflowConfig) => void): void;
  /** 一键整理：通过 modeling 一次性移动节点并更新连线拐点（可整体撤销/重做）。 */
  applyLayout(next: WorkflowConfig): void;
  /** 切换框选（lasso）工具：拖拽空白处框选多个节点。 */
  toggleLasso(): void;
}

const SCALE_MIN = 0.2;
const SCALE_MAX = 3;

function structuralSignature(workflow: WorkflowConfig): string {
  return JSON.stringify({
    nodes: workflow.nodes.map((node) => ({
      id: node.id,
      kind: node.kind,
      name: node.name,
      x: node.position.x,
      y: node.position.y,
    })),
    edges: workflow.edges.map((edge) => ({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      waypoints: edge.waypoints,
    })),
  });
}

function supportedTypeOf(element: BpmnElementLike): string {
  return element.businessObject?.$type ?? element.type;
}

function resolveSelection(
  element: BpmnElementLike | undefined,
): CanvasSelection | null {
  if (!element) {
    return null;
  }
  const target = element.labelTarget as BpmnElementLike | undefined;
  const candidate = target ?? element;
  const type = supportedTypeOf(candidate);
  if (type === 'bpmn:SequenceFlow') {
    return { kind: 'edge', id: candidate.id };
  }
  if (isSupportedBpmnType(type)) {
    return { kind: 'node', id: candidate.id };
  }
  return null;
}

function sameSelection(
  left: CanvasSelection | null,
  right: CanvasSelection | null,
): boolean {
  if (left === null || right === null) {
    return left === right;
  }
  return left.kind === right.kind && left.id === right.id;
}

function nodeKindOfElement(element: BpmnElementLike): CanvasNodeKind | null {
  return nodeKindFromBpmnType(supportedTypeOf(element));
}

function contentBoundsOf(services: RuntimeServices): ContentBounds | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const element of services.elementRegistry.getAll()) {
    if (
      element.labelTarget ||
      element.type === 'label' ||
      typeof element.x !== 'number' ||
      typeof element.y !== 'number' ||
      typeof element.width !== 'number' ||
      typeof element.height !== 'number'
    ) {
      continue;
    }
    minX = Math.min(minX, element.x);
    minY = Math.min(minY, element.y);
    maxX = Math.max(maxX, element.x + element.width);
    maxY = Math.max(maxY, element.y + element.height);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}

/** 把内容几何中心移到画布中心（现有 fitViewport / 进度图居中的做法）。 */
function centerContent(services: RuntimeServices): void {
  const bounds = contentBoundsOf(services);
  if (!bounds) {
    return;
  }
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midY = (bounds.minY + bounds.maxY) / 2;
  const box = services.canvas.viewbox();
  services.canvas.viewbox({
    x: midX - box.width / 2,
    y: midY - box.height / 2,
    width: box.width,
    height: box.height,
  });
}

/** 自适应后把内容几何中心移到画布中心。 */
function fitAndCenter(services: RuntimeServices): void {
  services.canvas.zoom('fit-viewport');
  centerContent(services);
}

/** 按画布宽度适配，高度超出时从顶部开始、上下滚动查看。 */
function fitContentWidth(
  services: RuntimeServices,
  configBounds?: ContentBounds | null,
): void {
  const rawBounds = configBounds ?? contentBoundsOf(services);
  if (!rawBounds) {
    return;
  }
  const bounds: ContentBounds = {
    minX: rawBounds.minX - WIDTH_FIT_PADDING,
    minY: rawBounds.minY - WIDTH_FIT_PADDING,
    maxX: rawBounds.maxX + WIDTH_FIT_PADDING,
    maxY: rawBounds.maxY + WIDTH_FIT_PADDING,
  };
  const currentZoom = services.canvas.zoom();
  const currentBox = services.canvas.viewbox();
  const fit = computeWidthFitViewport(
    bounds,
    {
      width: currentBox.width * currentZoom,
      height: currentBox.height * currentZoom,
    },
    SCALE_MAX,
  );
  if (!fit) {
    return;
  }
  services.canvas.zoom(fit.zoom);
  services.canvas.viewbox(fit.viewbox);
}

function markNodeElements(
  services: RuntimeServices,
  id: ID,
  marker: string,
): void {
  const element = services.elementRegistry.get(id);
  if (!element) {
    return;
  }
  const labels: BpmnElementLike[] = [];
  for (const candidate of services.elementRegistry.getAll()) {
    const labelTarget = candidate.labelTarget as { id?: string } | null;
    if (labelTarget && labelTarget.id === id) {
      labels.push(candidate);
    }
  }
  for (const target of markerTargetsForNode(element, labels, marker)) {
    services.canvas.addMarker(target, marker);
  }
}

/**
 * 节点外置名称定位：
 * - 窄屏排版登记了条件 / 开始 / 结束名称位置时，按登记位置摆放；
 * - 其余情况条件节点名称固定在菱形上方，避免 bpmn-js 自适应标签把它移到下方；
 * - 结束节点名称按 UX4 避让规则定位（下方优先，与连线冲突时换到上方）；
 * - 编辑器里开始节点保持 bpmn-js 默认标签，不改动。
 */
function positionNodeLabels(
  services: RuntimeServices,
  workflow: WorkflowConfig,
): void {
  const factory = services.graphicsFactory;
  for (const element of services.elementRegistry.getAll()) {
    const target = element.labelTarget as BpmnElementLike | undefined;
    if (
      !target ||
      typeof target.x !== 'number' ||
      typeof target.y !== 'number' ||
      typeof target.width !== 'number' ||
      typeof target.height !== 'number'
    ) {
      continue;
    }
    const targetType = target.businessObject?.$type ?? target.type;
    if (
      targetType !== 'bpmn:ExclusiveGateway' &&
      targetType !== 'bpmn:StartEvent' &&
      targetType !== 'bpmn:EndEvent'
    ) {
      continue;
    }
    const name = target.businessObject?.name ?? target.name ?? '';
    const registered = lookupNodeLabelRect(target.id, {
      position: { x: target.x, y: target.y },
      name,
    });
    let rect = registered;
    if (!rect && targetType === 'bpmn:ExclusiveGateway') {
      const layout = conditionLabelLayout(name);
      rect = {
        x: target.x + target.width / 2 - layout.width / 2,
        y: target.y - layout.height - CONDITION_NAME_GAP,
        width: layout.width,
        height: layout.height,
      };
    } else if (!rect && targetType === 'bpmn:EndEvent') {
      const workflowNode = workflow.nodes.find((node) => node.id === target.id);
      rect = workflowNode
        ? nodeExternalLabelRectOf(workflow, workflowNode.id)
        : null;
      if (!rect) {
        const layout = nodeLabelLayoutFor('end', name);
        if (layout) {
          rect = {
            x: target.x + target.width / 2 - layout.width / 2,
            y: target.y + target.height + CONDITION_NAME_GAP,
            width: layout.width,
            height: layout.height,
          };
        }
      }
    }
    if (!rect) {
      continue;
    }
    const nextX = Math.round(rect.x);
    const nextY = Math.round(rect.y);
    const nextWidth = Math.round(rect.width);
    const nextHeight = Math.round(rect.height);
    const gfx = factory
      ? services.elementRegistry.getGraphics(element.id)
      : null;
    const group = gfx?.parentElement ?? null;
    const layer = group?.parentElement ?? null;
    const alreadyOnTop = !layer || layer.lastElementChild === group;
    if (
      element.x === nextX &&
      element.y === nextY &&
      element.width === nextWidth &&
      element.height === nextHeight &&
      alreadyOnTop
    ) {
      continue;
    }
    if (
      element.x !== nextX ||
      element.y !== nextY ||
      element.width !== nextWidth ||
      element.height !== nextHeight
    ) {
      element.x = nextX;
      element.y = nextY;
      element.width = nextWidth;
      element.height = nextHeight;
      if (factory && gfx) {
        factory.update('shape', element, gfx);
        const hit = gfx.querySelector('.djs-hit');
        if (hit) {
          hit.setAttribute('width', String(nextWidth));
          hit.setAttribute('height', String(nextHeight));
        }
      }
    }
    // 名称标签的 djs-group 移到层末尾，避免连线 / 箭头盖住节点名称文字。
    if (layer && group) {
      layer.appendChild(group);
    }
  }
}

function redrawConnections(services: RuntimeServices): void {
  const factory = services.graphicsFactory;
  if (!factory) {
    return;
  }
  for (const element of services.elementRegistry.getAll()) {
    if (element.type !== 'bpmn:SequenceFlow') {
      continue;
    }
    const gfx = services.elementRegistry.getGraphics(element.id);
    if (gfx) {
      factory.update('connection', element, gfx);
    }
  }
}

const FlowCanvas = forwardRef<FlowCanvasHandle, FlowCanvasProps>(
  function FlowCanvas(props, ref) {
    const {
      mode,
      workflow,
      form,
      selectedTarget = null,
      nodeErrors,
      edgeErrors,
      nodeStates,
      traversedEdgeIds,
      dimmedNodeIds,
      dimmedEdgeIds,
      fitWidth = false,
    } = props;
    const containerRef = useRef<HTMLDivElement>(null);
    const modelerRef = useRef<Modeler | NavigatedViewer | null>(null);
    const servicesRef = useRef<RuntimeServices | null>(null);
    const readyRef = useRef(false);
    const mountedRef = useRef(true);
    const workflowRef = useRef(workflow);
    const syncedSignatureRef = useRef('');
    const selectionRef = useRef<CanvasSelection | null>(null);
    const importingRef = useRef(false);
    const applyingPatchRef = useRef(false);
    const applyingLayoutRef = useRef(false);
    const [importVersion, setImportVersion] = useState(0);
    const { token } = theme.useToken();

    workflowRef.current = workflow;

    const callbacksRef = useRef(props);
    callbacksRef.current = props;

    const emitStatus = useCallback(() => {
      const services = servicesRef.current;
      const callback = callbacksRef.current.onHistoryChange;
      if (!services || !callback) {
        return;
      }
      callback({
        canUndo: services.commandStack
          ? services.commandStack.canUndo()
          : false,
        canRedo: services.commandStack
          ? services.commandStack.canRedo()
          : false,
        zoom: services.canvas.zoom(),
      });
    }, []);

    const emitSelection = useCallback((next: CanvasSelection | null) => {
      if (sameSelection(selectionRef.current, next)) {
        return;
      }
      selectionRef.current = next;
      callbacksRef.current.onSelectionChange?.(next);
    }, []);

    const syncFromModeler = useCallback(() => {
      const services = servicesRef.current;
      if (!services) {
        return;
      }
      const snapshot = diagramFromElements(services.elementRegistry.getAll());
      const current = workflowRef.current;
      const next = diagramToWorkflow(current, snapshot, {
        createNode: (context) => callbacksRef.current.createNode(context),
      });
      if (JSON.stringify(next) === JSON.stringify(current)) {
        emitStatus();
        return;
      }
      workflowRef.current = next;
      syncedSignatureRef.current = structuralSignature(next);
      callbacksRef.current.onChange?.(next);
      emitStatus();
    }, [emitStatus]);

    const selectInCanvas = useCallback(
      (target: CanvasSelection | null) => {
        const services = servicesRef.current;
        if (!services || mode !== 'edit') {
          return;
        }
        if (target === null) {
          services.selection.select([]);
          emitSelection(null);
          return;
        }
        const element = services.elementRegistry.get(target.id);
        if (!element) {
          return;
        }
        services.selection.select([element]);
        emitSelection(target);
      },
      [emitSelection, mode],
    );

    const importWorkflow = useCallback(
      async (targetWorkflow: WorkflowConfig) => {
        const modeler = modelerRef.current;
        const services = servicesRef.current;
        if (!modeler || !services || !mountedRef.current) {
          return;
        }
        importingRef.current = true;
        try {
          services.edgeContext?.set(
            targetWorkflow,
            callbacksRef.current.form ?? null,
          );
          const xml = buildBpmnXml(targetWorkflow);
          await modeler.importXML(xml);
          if (!mountedRef.current || !servicesRef.current) {
            return;
          }
          readyRef.current = true;
          workflowRef.current = targetWorkflow;
          syncedSignatureRef.current = structuralSignature(targetWorkflow);
          selectionRef.current = null;
          positionNodeLabels(services, targetWorkflow);
          try {
            if (callbacksRef.current.fitWidth) {
              fitContentWidth(
                services,
                workflowContentBounds(
                  targetWorkflow,
                  callbacksRef.current.form ?? null,
                ),
              );
            } else {
              fitAndCenter(services);
            }
          } catch {
            // 空画布时 fit-viewport 可能抛错，忽略即可
          }
          setImportVersion((version) => version + 1);
          emitStatus();
        } catch (error) {
          // 导入失败时保留旧画布，避免页面崩溃
          console.error('[workflow-canvas] 导入流程失败', error);
        } finally {
          importingRef.current = false;
        }
      },
      [emitStatus],
    );

    // 初始化 bpmn-js 实例、注册自定义命令与事件监听
    useEffect(() => {
      mountedRef.current = true;
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const modules = getWorkflowCanvasModules(mode, {
        minimap: shouldMountMinimap({ fitWidth }),
      });
      const modeler =
        mode === 'edit'
          ? new Modeler({
              container,
              keyboard: { bindTo: window },
              additionalModules: modules,
              minimap: MINIMAP_CONFIG,
            })
          : new NavigatedViewer({
              container,
              additionalModules: modules,
              minimap: MINIMAP_CONFIG,
            });
      modelerRef.current = modeler;

      // 鸟瞰图开关按钮补全键盘与读屏语义（diagram-js-minimap 默认是纯 div）。
      const minimapToggle = container.querySelector<HTMLElement>(
        '.djs-minimap .toggle',
      );
      const handleMinimapKeydown = (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          minimapToggle?.click();
        }
      };
      if (minimapToggle) {
        minimapToggle.setAttribute('role', 'button');
        minimapToggle.setAttribute('tabindex', '0');
        minimapToggle.setAttribute('aria-label', '鸟瞰图');
        minimapToggle.setAttribute('aria-expanded', 'false');
        minimapToggle.addEventListener('keydown', handleMinimapKeydown);
        modeler.on('minimap.toggle', (event: { open?: boolean }) => {
          minimapToggle.setAttribute(
            'aria-expanded',
            String(Boolean(event.open)),
          );
        });
      }

      const elementRegistry =
        modeler.get<ElementRegistryService>('elementRegistry');
      const canvas = modeler.get<CanvasService>('canvas');
      const selection = modeler.get<SelectionService>('selection');
      // 只读 Viewer 没有创建 / 元素工厂服务，仅编辑模式获取
      const elementFactory =
        mode === 'edit'
          ? modeler.get<ElementFactoryService>('elementFactory')
          : null;
      const create =
        mode === 'edit' ? modeler.get<CreateService>('create') : null;
      const commandStack =
        mode === 'edit'
          ? modeler.get<CommandStackService>('commandStack')
          : null;
      const modeling =
        mode === 'edit' ? modeler.get<ModelingService>('modeling') : null;
      const graphicsFactory =
        modeler.get<GraphicsFactoryService>('graphicsFactory');
      const edgeContext = modeler.get<WorkflowEdgeContext>(
        'workflowEdgeContext',
      );
      const lassoTool =
        mode === 'edit'
          ? modeler.get<{ toggle(): void } | undefined>('lassoTool')
          : null;
      const services: RuntimeServices = {
        commandStack,
        elementRegistry,
        canvas,
        selection,
        modeling,
        elementFactory,
        create,
        graphicsFactory,
        edgeContext,
        lassoTool: lassoTool ?? null,
      };
      servicesRef.current = services;

      if (commandStack) {
        commandStack.register('workflow.patch', {
          execute: (context) => {
            const patch = context as WorkflowPatchContext;
            applyingPatchRef.current = true;
            workflowRef.current = patch.after;
            callbacksRef.current.onChange?.(patch.after);
            return null;
          },
          revert: (context) => {
            const patch = context as WorkflowPatchContext;
            applyingPatchRef.current = true;
            workflowRef.current = patch.before;
            callbacksRef.current.onChange?.(patch.before);
            return null;
          },
        });
        // 一键整理：在 preExecute 中批量移动节点并写回连线拐点；
        // 这些嵌套命令与当前命令同一 id，撤销/重做一次即可整体还原。
        commandStack.register('workflow.layout', {
          preExecute: (context) => {
            const currentModeling = servicesRef.current?.modeling;
            if (!currentModeling) {
              return;
            }
            const moves = (context as LayoutCommandContext).moves ?? [];
            for (const move of moves) {
              const element = elementRegistry.get(move.id);
              if (
                !element ||
                typeof element.x !== 'number' ||
                typeof element.y !== 'number' ||
                (move.x - element.x === 0 && move.y - element.y === 0)
              ) {
                continue;
              }
              const delta = {
                x: Math.round(move.x - element.x),
                y: Math.round(move.y - element.y),
              };
              if (delta.x === 0 && delta.y === 0) {
                continue;
              }
              // 不传 newParent：避免 bpmn-js 的 DropOnFlowBehavior 在逐节点移动的
              // 中间态把节点误插入到尚未移动的连线上（会拆线并生成新连线 id）。
              currentModeling.moveElements([element], delta);
            }
            const edges = (context as LayoutCommandContext).edges ?? [];
            for (const item of edges) {
              const connection = elementRegistry.get(item.id);
              if (!connection) {
                continue;
              }
              currentModeling.updateWaypoints(
                connection,
                item.waypoints.map((point) => ({
                  x: Math.round(point.x),
                  y: Math.round(point.y),
                })),
              );
            }
          },
          execute: () => null,
          revert: () => null,
        });
      }

      // 拖动 / 对齐 / 等距（底层都是 elements.move）后：连接在被移动节点上的连线
      // 丢掉旧拐点，按正交方式重新走线（bpmn-js 的 layoutConnection）。
      modeler.on(
        'commandStack.elements.move.postExecute',
        (event: { context?: { shapes?: Array<{ id: string }> } }) => {
          if (
            mode !== 'edit' ||
            applyingLayoutRef.current ||
            !readyRef.current ||
            importingRef.current
          ) {
            return;
          }
          const movedIds = new Set(
            (event.context?.shapes ?? []).map((shape) => shape.id),
          );
          if (movedIds.size === 0) {
            return;
          }
          const currentServices = servicesRef.current;
          const currentModeling = currentServices?.modeling;
          if (!currentServices || !currentModeling) {
            return;
          }
          const seen = new Set<string>();
          for (const element of currentServices.elementRegistry.getAll()) {
            if (element.type !== 'bpmn:SequenceFlow') {
              continue;
            }
            const sourceId = element.source?.id;
            const targetId = element.target?.id;
            if (!sourceId || !targetId) {
              continue;
            }
            if (!movedIds.has(sourceId) && !movedIds.has(targetId)) {
              continue;
            }
            if (seen.has(element.id)) {
              continue;
            }
            seen.add(element.id);
            currentModeling.layoutConnection(element, { waypoints: [] });
          }
        },
      );

      modeler.on('commandStack.changed', () => {
        if (!readyRef.current || importingRef.current) {
          return;
        }
        if (applyingPatchRef.current) {
          applyingPatchRef.current = false;
          emitStatus();
          return;
        }
        syncFromModeler();
        const currentServices = servicesRef.current;
        if (currentServices) {
          positionNodeLabels(currentServices, workflowRef.current);
        }
      });

      modeler.on(
        'selection.changed',
        (event: { newSelection?: BpmnElementLike[] }) => {
          if (mode !== 'edit' || !readyRef.current || importingRef.current) {
            return;
          }
          emitSelection(resolveSelection(event.newSelection?.[0]));
        },
      );

      modeler.on('element.hover', (event: { element?: BpmnElementLike }) => {
        if (mode !== 'view' || !event.element) {
          return;
        }
        if (nodeKindOfElement(event.element)) {
          callbacksRef.current.onNodeHover?.(event.element.id);
        }
      });

      modeler.on('element.out', () => {
        if (mode === 'view') {
          callbacksRef.current.onNodeHover?.(null);
        }
      });

      modeler.on('element.click', (event: { element?: BpmnElementLike }) => {
        const element = event.element;
        if (!element) {
          return;
        }
        if (mode === 'view') {
          const kind = nodeKindOfElement(element);
          if (kind) {
            callbacksRef.current.onNodeClick?.(element.id);
          }
          return;
        }
        if (supportedTypeOf(element) === 'bpmn:Process') {
          emitSelection(null);
        }
      });

      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          servicesRef.current?.canvas.resized();
        });
        observer.observe(container);
      }

      // 只读模式（尤其是 APP 手机外框内）：支持单指拖动与双指捏合缩放。
      let touchMode: 'none' | 'pan' | 'pinch' = 'none';
      let panPoint: { x: number; y: number } | null = null;
      let pinchStartDistance = 1;
      let pinchStartZoom = 1;
      let pinchLastMid: { x: number; y: number } | null = null;
      const handleTouchStart = (event: TouchEvent) => {
        if (mode !== 'view') {
          return;
        }
        if (event.touches.length === 1) {
          touchMode = 'pan';
          const touch = event.touches[0];
          panPoint = { x: touch.clientX, y: touch.clientY };
          event.preventDefault();
        } else if (event.touches.length === 2) {
          touchMode = 'pinch';
          const first = event.touches[0];
          const second = event.touches[1];
          pinchStartDistance =
            Math.hypot(
              first.clientX - second.clientX,
              first.clientY - second.clientY,
            ) || 1;
          pinchStartZoom = canvas.zoom();
          pinchLastMid = {
            x: (first.clientX + second.clientX) / 2,
            y: (first.clientY + second.clientY) / 2,
          };
          event.preventDefault();
        }
      };
      const handleTouchMove = (event: TouchEvent) => {
        if (mode !== 'view') {
          return;
        }
        if (touchMode === 'pan' && event.touches.length === 1 && panPoint) {
          const touch = event.touches[0];
          const dx = touch.clientX - panPoint.x;
          const dy = touch.clientY - panPoint.y;
          if (dx !== 0 || dy !== 0) {
            canvas.scroll({ dx, dy });
          }
          panPoint = { x: touch.clientX, y: touch.clientY };
          event.preventDefault();
          return;
        }
        if (touchMode === 'pinch' && event.touches.length === 2) {
          const first = event.touches[0];
          const second = event.touches[1];
          const distance =
            Math.hypot(
              first.clientX - second.clientX,
              first.clientY - second.clientY,
            ) || 1;
          const mid = {
            x: (first.clientX + second.clientX) / 2,
            y: (first.clientY + second.clientY) / 2,
          };
          const rect = container.getBoundingClientRect();
          const center = { x: mid.x - rect.left, y: mid.y - rect.top };
          const nextZoom = Math.min(
            SCALE_MAX,
            Math.max(
              SCALE_MIN,
              Math.round(
                pinchStartZoom * (distance / pinchStartDistance) * 100,
              ) / 100,
            ),
          );
          if (Math.abs(nextZoom - canvas.zoom()) > 0.005) {
            canvas.zoom(nextZoom, center);
          }
          if (pinchLastMid) {
            const dx = mid.x - pinchLastMid.x;
            const dy = mid.y - pinchLastMid.y;
            if (dx !== 0 || dy !== 0) {
              canvas.scroll({ dx, dy });
            }
          }
          pinchLastMid = mid;
          event.preventDefault();
        }
      };
      const handleTouchEnd = (event: TouchEvent) => {
        if (mode !== 'view') {
          return;
        }
        if (event.touches.length === 1) {
          touchMode = 'pan';
          const touch = event.touches[0];
          panPoint = { x: touch.clientX, y: touch.clientY };
          pinchLastMid = null;
          return;
        }
        if (event.touches.length === 0) {
          touchMode = 'none';
          panPoint = null;
          pinchLastMid = null;
        }
      };
      container.addEventListener('touchstart', handleTouchStart, {
        passive: false,
      });
      container.addEventListener('touchmove', handleTouchMove, {
        passive: false,
      });
      container.addEventListener('touchend', handleTouchEnd);
      container.addEventListener('touchcancel', handleTouchEnd);

      void importWorkflow(workflowRef.current);

      return () => {
        mountedRef.current = false;
        readyRef.current = false;
        observer?.disconnect();
        minimapToggle?.removeEventListener('keydown', handleMinimapKeydown);
        container.removeEventListener('touchstart', handleTouchStart);
        container.removeEventListener('touchmove', handleTouchMove);
        container.removeEventListener('touchend', handleTouchEnd);
        container.removeEventListener('touchcancel', handleTouchEnd);
        servicesRef.current = null;
        modelerRef.current = null;
        try {
          modeler.destroy();
        } catch {
          // 忽略销毁时的 DOM 异常
        }
      };
      // mode / 是否按宽度适配改变时重建画布
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, fitWidth]);

    // 外部配置结构性变化（重置、整理布局、切换台账）时重新导入画布；
    // 仅连线语义/标签或表单变化时只更新渲染上下文并重绘连线，保留撤销栈。
    useEffect(() => {
      const services = servicesRef.current;
      if (!services) {
        return;
      }
      services.edgeContext?.set(workflow, form ?? null);
      if (!readyRef.current) {
        return;
      }
      const signature = structuralSignature(workflow);
      if (signature === syncedSignatureRef.current) {
        redrawConnections(services);
        return;
      }
      syncedSignatureRef.current = signature;
      void importWorkflow(workflow);
    }, [workflow, form, importWorkflow]);

    // 选中目标与 bpmn-js 选中态同步
    useEffect(() => {
      if (mode !== 'edit' || !readyRef.current || !servicesRef.current) {
        return;
      }
      if (sameSelection(selectionRef.current, selectedTarget)) {
        return;
      }
      selectInCanvas(selectedTarget);
    }, [selectedTarget, importVersion, mode, selectInCanvas]);

    // 校验标红标记
    useEffect(() => {
      if (mode !== 'edit' || !readyRef.current || !servicesRef.current) {
        return;
      }
      const services = servicesRef.current;
      for (const element of services.elementRegistry.getAll()) {
        services.canvas.removeMarker(element, 'lc-node-error');
        services.canvas.removeMarker(element, 'lc-edge-error');
      }
      for (const id of nodeErrors ?? []) {
        const element = services.elementRegistry.get(id);
        if (element) {
          services.canvas.addMarker(element, 'lc-node-error');
        }
      }
      for (const id of edgeErrors ?? []) {
        const element = services.elementRegistry.get(id);
        if (element) {
          services.canvas.addMarker(element, 'lc-edge-error');
        }
      }
    }, [nodeErrors, edgeErrors, importVersion, mode]);

    // 只读模式：节点状态着色 / 连线高亮 / 未走到内容整体淡化
    useEffect(() => {
      if (mode !== 'view' || !readyRef.current || !servicesRef.current) {
        return;
      }
      const services = servicesRef.current;
      const stateMarkers = [
        'lc-state-done',
        'lc-state-active',
        'lc-state-pending',
        'lc-state-skipped',
        'lc-edge-traversed',
        'lc-node-dimmed',
        'lc-edge-dimmed',
      ];
      for (const element of services.elementRegistry.getAll()) {
        for (const marker of stateMarkers) {
          services.canvas.removeMarker(element, marker);
        }
      }
      if (nodeStates) {
        for (const [id, state] of Object.entries(nodeStates)) {
          markNodeElements(services, id, `lc-state-${state}`);
        }
      }
      for (const id of traversedEdgeIds ?? []) {
        const element = services.elementRegistry.get(id);
        if (element) {
          services.canvas.addMarker(element, 'lc-edge-traversed');
        }
      }
      for (const id of dimmedNodeIds ?? []) {
        markNodeElements(services, id, NODE_DIMMED_MARKER);
      }
      for (const id of dimmedEdgeIds ?? []) {
        const element = services.elementRegistry.get(id);
        if (element) {
          services.canvas.addMarker(element, 'lc-edge-dimmed');
        }
      }
    }, [
      mode,
      nodeStates,
      traversedEdgeIds,
      dimmedNodeIds,
      dimmedEdgeIds,
      importVersion,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        fitViewport: () => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          fitAndCenter(services);
          emitStatus();
        },
        fitViewportWidth: () => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          fitContentWidth(
            services,
            workflowContentBounds(
              workflowRef.current,
              callbacksRef.current.form ?? null,
            ),
          );
          emitStatus();
        },
        resetView: () => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          services.canvas.zoom(1);
          centerContent(services);
          emitStatus();
        },
        zoomIn: () => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          const next = Math.min(
            SCALE_MAX,
            Math.round((services.canvas.zoom() + 0.1) * 100) / 100,
          );
          services.canvas.zoom(next);
          emitStatus();
        },
        zoomOut: () => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          const next = Math.max(
            SCALE_MIN,
            Math.round((services.canvas.zoom() - 0.1) * 100) / 100,
          );
          services.canvas.zoom(next);
          emitStatus();
        },
        undo: () => {
          const services = servicesRef.current;
          if (!services?.commandStack) {
            return;
          }
          services.commandStack.undo();
        },
        redo: () => {
          const services = servicesRef.current;
          if (!services?.commandStack) {
            return;
          }
          services.commandStack.redo();
        },
        startCreate: (kind: CanvasNodeKind, event: Event) => {
          const services = servicesRef.current;
          if (
            !services ||
            mode !== 'edit' ||
            !services.elementFactory ||
            !services.create
          ) {
            return;
          }
          const pointerEvent = event as { clientX?: number; clientY?: number };
          if (
            typeof pointerEvent.clientX !== 'number' ||
            typeof pointerEvent.clientY !== 'number'
          ) {
            return;
          }
          if (
            kind === 'start' &&
            workflowRef.current.nodes.some((node) => node.kind === 'start')
          ) {
            return;
          }
          const shape = services.elementFactory.createShape({
            type: BPMN_TYPE_BY_KIND[kind],
          });
          const preview = callbacksRef.current.createNode({
            kind,
            id: 'pending',
            name: '',
            existingNodes: workflowRef.current.nodes,
          });
          const name = preview.name || defaultNodeName(kind, []);
          if (!shape.businessObject) {
            shape.businessObject = {};
          }
          shape.businessObject.name = name;
          shape.name = name;
          services.create.start(event, shape, null);
        },
        locate: (target: CanvasSelection) => {
          const services = servicesRef.current;
          if (!services) {
            return;
          }
          const element = services.elementRegistry.get(target.id);
          if (!element) {
            return;
          }
          if (mode === 'edit') {
            services.selection.select([element]);
          }
          services.canvas.scrollToElement(element, 80);
          emitSelection(target);
        },
        renameNode: (nodeId: ID, name: string) => {
          const services = servicesRef.current;
          if (!services?.modeling) {
            return false;
          }
          const element = services.elementRegistry.get(nodeId);
          if (!element) {
            return false;
          }
          services.modeling.updateProperties(element, { name });
          return true;
        },
        applyPatch: (mutate: (draft: WorkflowConfig) => void) => {
          const services = servicesRef.current;
          if (!services?.commandStack) {
            const next = deepClone(workflowRef.current);
            mutate(next);
            workflowRef.current = next;
            callbacksRef.current.onChange?.(next);
            return;
          }
          const before = deepClone(workflowRef.current);
          const after = deepClone(workflowRef.current);
          mutate(after);
          if (JSON.stringify(before) === JSON.stringify(after)) {
            return;
          }
          services.commandStack.execute('workflow.patch', { before, after });
        },
        applyLayout: (nextWorkflow: WorkflowConfig) => {
          const services = servicesRef.current;
          if (!services?.commandStack || !services.modeling) {
            const next = deepClone(nextWorkflow);
            workflowRef.current = next;
            callbacksRef.current.onChange?.(next);
            return;
          }
          const moves: LayoutMove[] = nextWorkflow.nodes
            .filter((node) => services.elementRegistry.get(node.id))
            .map((node) => ({
              id: node.id,
              x: node.position.x,
              y: node.position.y,
            }));
          const edges: LayoutEdge[] = nextWorkflow.edges
            .filter(
              (edge) =>
                edge.waypoints &&
                edge.waypoints.length >= 2 &&
                services.elementRegistry.get(edge.id),
            )
            .map((edge) => ({
              id: edge.id,
              waypoints: (edge.waypoints ?? []).map((point) => ({
                x: point.x,
                y: point.y,
              })),
            }));
          applyingLayoutRef.current = true;
          try {
            services.commandStack.execute('workflow.layout', { moves, edges });
          } finally {
            applyingLayoutRef.current = false;
          }
          const currentServices = servicesRef.current;
          if (currentServices) {
            positionNodeLabels(currentServices, nextWorkflow);
            try {
              fitAndCenter(currentServices);
            } catch {
              // 空画布时 fit-viewport 可能抛错，忽略即可
            }
          }
          emitStatus();
        },
        toggleLasso: () => {
          const services = servicesRef.current;
          if (!services?.lassoTool) {
            return;
          }
          services.lassoTool.toggle();
        },
      }),
      [emitSelection, emitStatus, mode],
    );

    return (
      <div
        ref={containerRef}
        className={`lc-wf-canvas${mode === 'view' ? ' lc-wf-canvas-view' : ''}`}
        data-flow-canvas={mode}
        style={workflowCssVars(token)}
      />
    );
  },
);

export default FlowCanvas;

export type { DiagramConnection };
