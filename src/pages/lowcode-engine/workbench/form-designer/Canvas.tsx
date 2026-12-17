import {
  DeleteOutlined,
  DownOutlined,
  HolderOutlined,
} from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Empty, Tooltip, Typography } from 'antd';
import {
  type CSSProperties,
  type KeyboardEventHandler,
  type PointerEventHandler,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { CanvasNode, FormConfig, ID } from '../../engine/types';
import { LAYOUT } from '../layout';
import CanvasField from './CanvasField';
import {
  CanvasRelationsContext,
  type RelationHover,
  type ShowRelationsOptions,
} from './relationsContext';

/** 组内字段 / 独立组件的拖拽数据。 */
export interface FieldDragData {
  source: 'field';
  fieldId: ID;
  groupId: ID;
  index: number;
}

export interface StandaloneDragData {
  source: 'standalone';
  fieldId: ID;
  canvasIndex: number;
}

export interface GroupDragData {
  source: 'group';
  groupId: ID;
  canvasIndex: number;
}

export interface GroupContainerDropData {
  source: 'group-container';
  groupId: ID;
  index: number;
}

export interface CanvasGapDropData {
  source: 'canvas-gap';
  canvasIndex: number;
}

/** 落点数据：画布内字段、分组容器、分组标题或画布间隙。 */
export type CanvasDropData =
  | FieldDragData
  | StandaloneDragData
  | GroupDragData
  | GroupContainerDropData
  | CanvasGapDropData;

export interface CanvasProps {
  form: FormConfig;
  selected: { kind: 'group' | 'field'; id: ID } | null;
  errorIds: Set<ID>;
  dragging: boolean;
  /** 正在拖的是自带结构的组件（自定义表格）：分组不显示「可放入」高亮。 */
  draggingComponent?: boolean;
  /** 正在从组件库拖入：画布卡片不做 sortable 位移，避免布局被挤出分组。 */
  libraryDrag?: boolean;
  /** 拖动中的指针位置（视口坐标），用于绘制跟随指针的插入线。 */
  dragPoint?: { x: number; y: number } | null;
  /** 右侧收起条覆盖画布时让出的宽度，避免字段卡被图标条压住。 */
  rightInset?: number;
  onSelectGroup: (groupId: ID) => void;
  onSelectField: (fieldId: ID) => void;
  onRemoveGroup: (groupId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
  onRemoveSystem: (fieldId: ID) => void;
  /** 键盘调序：Ctrl/⌘ + ↑/↓（布局方案 4.3）。 */
  onReorderField?: (fieldId: ID, offset: -1 | 1) => void;
}

/** 画布间隙：拖动时显示 2px 插入指示线。 */
function CanvasGap({ index, dragging }: { index: number; dragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `gap:${index}`,
    data: {
      source: 'canvas-gap',
      canvasIndex: index,
    } satisfies CanvasGapDropData,
  });
  const active = isOver && dragging;
  return (
    <div
      ref={setNodeRef}
      style={{ height: 8, display: 'flex', alignItems: 'center' }}
    >
      <div
        style={{
          height: active ? 2 : 0,
          width: '100%',
          borderRadius: 1,
          background: active ? '#1677ff' : 'transparent',
          transition: 'height 0.1s',
        }}
      />
    </div>
  );
}

/** 指针驱动的插入线：贴在最接近的字段边缘，代表松手后的插入位置。 */
function dropLineForPointer(
  node: Extract<CanvasNode, { kind: 'group' }>,
  point: { x: number; y: number },
): CSSProperties | null {
  const groupEl = document.querySelector<HTMLElement>(
    `[data-group-id="${node.id}"]`,
  );
  if (!groupEl) {
    return null;
  }
  const groupRect = groupEl.getBoundingClientRect();
  if (
    point.x < groupRect.left ||
    point.x > groupRect.right ||
    point.y < groupRect.top ||
    point.y > groupRect.bottom
  ) {
    return null;
  }
  let best: { dist: number; rect: DOMRect } | null = null;
  for (const fieldId of node.fieldIds) {
    const el = document.querySelector<HTMLElement>(
      `[data-field-id="${fieldId}"]`,
    );
    if (!el) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    const dist =
      (point.x - (rect.left + rect.width / 2)) ** 2 +
      (point.y - (rect.top + rect.height / 2)) ** 2;
    if (!best || dist < best.dist) {
      best = { dist, rect };
    }
  }
  if (!best) {
    return null;
  }
  const rect = best.rect;
  const vertical = rect.width < 560;
  const after = vertical
    ? point.x > rect.left + rect.width / 2
    : point.y > rect.top + rect.height / 2;
  const base: CSSProperties = {
    position: 'absolute',
    zIndex: 4,
    borderRadius: 2,
    background: '#1677ff',
    boxShadow: '0 0 0 1px rgba(22,119,255,0.15)',
    pointerEvents: 'none',
  };
  if (vertical) {
    const rightColumn = rect.left > groupRect.left + groupRect.width / 2;
    if (after && rightColumn) {
      // 右列字段之后 = 换到下一行：画整行横线，比贴右边缘更直观。
      return {
        ...base,
        left: 8,
        top: rect.bottom - groupRect.top - 1,
        width: groupRect.width - 16,
        height: 3,
      };
    }
    return {
      ...base,
      top: rect.top - groupRect.top,
      left: (after ? rect.right : rect.left) - groupRect.left - 1,
      width: 3,
      height: rect.height,
    };
  }
  return {
    ...base,
    left: rect.left - groupRect.left,
    top: (after ? rect.bottom : rect.top) - groupRect.top - 1,
    width: rect.width,
    height: 3,
  };
}

function GroupHeaderActions({ onRemove }: { onRemove: () => void }) {
  return (
    <span className="lc-hover-actions">
      <Tooltip title="删除分组">
        <Button
          type="text"
          size="small"
          danger
          icon={<DeleteOutlined />}
          aria-label="删除分组"
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        />
      </Tooltip>
    </span>
  );
}

interface CanvasGroupProps
  extends Omit<
    CanvasProps,
    | 'onRemoveGroup'
    | 'onSelectGroup'
    | 'onToggleDelete'
    | 'onRemoveSystem'
    | 'rightInset'
  > {
  node: Extract<CanvasNode, { kind: 'group' }>;
  index: number;
  dragging: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectGroup: (groupId: ID) => void;
  onRemoveGroup: (groupId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
  onRemoveSystem: (fieldId: ID) => void;
}

function CanvasGroup({
  node,
  index,
  form,
  selected,
  collapsed,
  onToggleCollapse,
  errorIds,
  dragging,
  draggingComponent = false,
  libraryDrag = false,
  dragPoint,
  onSelectGroup,
  onRemoveGroup,
  onSelectField,
  onToggleDelete,
  onRemoveSystem,
  onReorderField,
}: CanvasGroupProps) {
  const isSelected = selected?.kind === 'group' && selected.id === node.id;
  const hasError = errorIds.has(node.id);

  const groupSortable = useSortable({
    id: `group-head:${node.id}`,
    data: {
      source: 'group',
      groupId: node.id,
      canvasIndex: index,
    } satisfies GroupDragData,
  });
  const draggedRef = useRef(false);
  useEffect(() => {
    if (groupSortable.isDragging) {
      draggedRef.current = true;
      return;
    }
    if (draggedRef.current) {
      const timer = window.setTimeout(() => {
        draggedRef.current = false;
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [groupSortable.isDragging]);
  const drop = useDroppable({
    id: `group-drop:${node.id}`,
    data: {
      source: 'group-container',
      groupId: node.id,
      index: node.fieldIds.length,
    } satisfies GroupContainerDropData,
  });

  const sortableIds = node.fieldIds.map((fieldId) => `field:${fieldId}`);
  const dropLine =
    dragging && !draggingComponent && dragPoint
      ? dropLineForPointer(node, dragPoint)
      : null;

  return (
    <div
      data-group-id={node.id}
      className={`lc-group${isSelected ? ' lc-selected' : ''}`}
      style={{
        border: `1px solid ${
          hasError ? '#ff4d4f' : isSelected ? '#1677ff' : '#f0f0f0'
        }`,
        borderRadius: 8,
        background: '#fafafa',
        boxShadow: isSelected
          ? '0 0 0 2px rgba(22,119,255,0.2), 0 2px 8px rgba(0,0,0,0.08)'
          : undefined,
        overflow: 'hidden',
      }}
      onClick={() => onSelectGroup(node.id)}
    >
      <div
        ref={groupSortable.setNodeRef}
        className="lc-group-head"
        title="点击展开/折叠，拖动调整分组顺序"
        {...(groupSortable.listeners?.onPointerDown
          ? {
              onPointerDown: groupSortable.listeners
                .onPointerDown as PointerEventHandler<HTMLDivElement>,
            }
          : {})}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 12px',
          background: '#f5f5f5',
          cursor: 'pointer',
          userSelect: 'none',
          transform: CSS.Transform.toString(groupSortable.transform),
          transition: groupSortable.transition,
          opacity: groupSortable.isDragging ? 0.5 : 1,
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (draggedRef.current) {
            return;
          }
          onSelectGroup(node.id);
          onToggleCollapse();
        }}
      >
        <Tooltip title="拖动分组">
          <Button
            type="text"
            size="small"
            icon={<HolderOutlined />}
            className="lc-drag-handle"
            {...groupSortable.attributes}
            {...(groupSortable.listeners?.onKeyDown
              ? {
                  onKeyDown: groupSortable.listeners
                    .onKeyDown as KeyboardEventHandler<HTMLButtonElement>,
                }
              : {})}
            aria-label="拖动分组"
            style={{ flex: '0 0 auto', paddingInline: 2 }}
            onClick={(event) => event.stopPropagation()}
          />
        </Tooltip>
        <button
          type="button"
          aria-label={`分组：${node.name}`}
          aria-expanded={!collapsed}
          className="lc-focusable"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flex: 1,
            minWidth: 0,
            padding: 0,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            textAlign: 'left',
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (draggedRef.current) {
              return;
            }
            onSelectGroup(node.id);
            onToggleCollapse();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelectGroup(node.id);
              onToggleCollapse();
            }
          }}
        >
          <span
            style={{
              width: 3,
              height: 16,
              borderRadius: 2,
              background: '#1677ff',
              display: 'inline-block',
            }}
          />
          <span style={{ fontSize: 16, fontWeight: 600 }}>{node.name}</span>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12, fontWeight: 400 }}
          >
            {node.fieldIds.length} 个字段
          </Typography.Text>
        </button>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            flex: '0 0 auto',
          }}
        >
          <Tooltip title={collapsed ? '展开分组' : '折叠分组'}>
            <Button
              type="text"
              size="small"
              aria-label={`${collapsed ? '展开' : '折叠'}分组：${node.name}`}
              aria-expanded={!collapsed}
              icon={<DownOutlined />}
              style={{
                paddingInline: 2,
                transform: collapsed ? 'rotate(-90deg)' : undefined,
                transition: 'transform 0.15s',
              }}
              onClick={(event) => {
                event.stopPropagation();
                onToggleCollapse();
              }}
            />
          </Tooltip>
          <GroupHeaderActions onRemove={() => onRemoveGroup(node.id)} />
        </span>
      </div>
      <div
        ref={drop.setNodeRef}
        className="lc-field-grid"
        style={{
          display: collapsed ? 'none' : undefined,
          padding: LAYOUT.pad,
          minHeight: 72,
          background: drop.isOver && !draggingComponent ? '#e6f4ff' : undefined,
          boxShadow:
            drop.isOver && dragging && !draggingComponent
              ? 'inset 0 0 0 2px #91caff'
              : undefined,
          transition: 'background 0.15s',
        }}
      >
        <SortableContext items={sortableIds} strategy={rectSortingStrategy}>
          {node.fieldIds.map((fieldId, fieldIndex) => {
            const field = form.fields[fieldId];
            if (!field) {
              return null;
            }
            return (
              <CanvasField
                key={fieldId}
                field={field}
                fullWidth={field.widthRatio === 100}
                selected={selected?.kind === 'field' && selected.id === fieldId}
                hasError={errorIds.has(fieldId)}
                dragging={dragging}
                draggingFromLibrary={libraryDrag}
                sortableId={`field:${fieldId}`}
                sortableData={
                  {
                    source: 'field',
                    fieldId,
                    groupId: node.id,
                    index: fieldIndex,
                  } satisfies FieldDragData
                }
                onSelect={() => onSelectField(fieldId)}
                onToggleDelete={() => onToggleDelete(fieldId)}
                onRemove={() => onRemoveSystem(fieldId)}
                onReorder={(offset) => onReorderField?.(fieldId, offset)}
              />
            );
          })}
        </SortableContext>
        {node.fieldIds.length === 0 ? (
          <div
            style={{
              gridColumn: '1 / -1',
              border: `1px dashed ${dragging && drop.isOver ? '#1677ff' : '#d9d9d9'}`,
              borderRadius: 6,
              minHeight: 56,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(0,0,0,0.35)',
              fontSize: 13,
              background: dragging && drop.isOver ? '#e6f4ff' : undefined,
            }}
          >
            拖入字段，或点击左侧组件卡片添加
          </div>
        ) : null}
      </div>
      {dropLine ? <span className="lc-drop-line" style={dropLine} /> : null}
    </div>
  );
}

interface CanvasStandaloneProps {
  node: Extract<CanvasNode, { kind: 'standalone' }>;
  index: number;
  form: FormConfig;
  selected: CanvasProps['selected'];
  errorIds: Set<ID>;
  dragging: boolean;
  libraryDrag?: boolean;
  onSelectField: (fieldId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
  onRemoveSystem: (fieldId: ID) => void;
  onReorderField?: (fieldId: ID, offset: -1 | 1) => void;
}

function CanvasStandalone({
  node,
  index,
  form,
  selected,
  errorIds,
  dragging,
  libraryDrag = false,
  onSelectField,
  onToggleDelete,
  onRemoveSystem,
  onReorderField,
}: CanvasStandaloneProps) {
  const field = form.fields[node.fieldId];
  if (!field) {
    return null;
  }
  return (
    <CanvasField
      field={field}
      fullWidth
      selected={selected?.kind === 'field' && selected.id === node.fieldId}
      hasError={errorIds.has(node.fieldId)}
      dragging={dragging}
      draggingFromLibrary={libraryDrag}
      sortableId={`standalone:${node.fieldId}`}
      sortableData={
        {
          source: 'standalone',
          fieldId: node.fieldId,
          canvasIndex: index,
        } satisfies StandaloneDragData
      }
      onSelect={() => onSelectField(node.fieldId)}
      onToggleDelete={() => onToggleDelete(node.fieldId)}
      onRemove={() => onRemoveSystem(node.fieldId)}
      onReorder={(offset) => onReorderField?.(node.fieldId, offset)}
    />
  );
}

function EmptyCanvasDrop({ dragging }: { dragging: boolean }) {
  const { setNodeRef } = useDroppable({
    id: 'gap:0',
    data: { source: 'canvas-gap', canvasIndex: 0 } satisfies CanvasGapDropData,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        minHeight: 320,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: `1px dashed ${dragging ? '#1677ff' : '#d9d9d9'}`,
        borderRadius: 8,
        background: dragging ? '#e6f4ff' : undefined,
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="从左侧拖入，或点击组件卡片添加"
      />
    </div>
  );
}

/** 中栏画布：按 canvas 顺序渲染分组与独立组件（PRD 3.3）。 */
export default function Canvas({
  form,
  selected,
  errorIds,
  dragging,
  draggingComponent = false,
  libraryDrag = false,
  dragPoint = null,
  rightInset = 0,
  onSelectGroup,
  onSelectField,
  onRemoveGroup,
  onToggleDelete,
  onRemoveSystem,
  onReorderField,
}: CanvasProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<ID>>(new Set());
  const lastSelectedFieldRef = useRef<ID | null>(null);
  const canvasRef = useRef<HTMLElement>(null);
  const [relationHover, setRelationHover] = useState<RelationHover | null>(
    null,
  );

  const showRelations = ({
    ids,
    sourceId,
    sourceColor,
    targetColor,
    anchor,
  }: ShowRelationsOptions) => {
    const root = canvasRef.current;
    if (!root) {
      return;
    }
    const anchorRect = anchor.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    // 坐标统一换算到画布内容坐标系（叠加滚动的偏移），
    // 这样 SVG 随内容一起滚动，滚动后连线不会错位。
    const offsetX = root.scrollLeft;
    const offsetY = root.scrollTop;
    setRelationHover({
      ids: new Set(ids),
      sourceId,
      sourceColor,
      targetColor,
      tag: {
        left: anchorRect.left - rootRect.left + offsetX,
        top: anchorRect.top - rootRect.top + offsetY,
        right: anchorRect.right - rootRect.left + offsetX,
        bottom: anchorRect.bottom - rootRect.top + offsetY,
      },
      fromX: anchorRect.left + anchorRect.width / 2 - rootRect.left + offsetX,
      fromY: anchorRect.bottom - rootRect.top + offsetY,
    });
  };
  const hideRelations = () => setRelationHover(null);

  // 选中的字段「发生变化」且落在已折叠分组内时自动展开；
  // 折叠本身不会改变选中字段，因此不会把刚折叠的分组又弹开。
  useEffect(() => {
    const fieldId = selected?.kind === 'field' ? selected.id : null;
    const changed =
      fieldId !== null && fieldId !== lastSelectedFieldRef.current;
    lastSelectedFieldRef.current = fieldId;
    if (!changed) {
      return;
    }
    const owner = form.canvas.find(
      (node) => node.kind === 'group' && node.fieldIds.includes(fieldId),
    );
    if (!owner || owner.kind !== 'group' || !collapsedGroups.has(owner.id)) {
      return;
    }
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      next.delete(owner.id);
      return next;
    });
  }, [selected, form.canvas, collapsedGroups]);

  const toggleGroupCollapsed = (groupId: ID) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  // 目标字段所在分组已折叠时，卡片不参与布局（尺寸为 0），
  // 改为指向该分组头部；同一折叠分组内的多个目标只画一条线。
  const relationTargets: Array<{
    key: string;
    rect: { left: number; right: number; top: number; bottom: number };
  }> = [];
  if (relationHover && canvasRef.current) {
    const root = canvasRef.current;
    const rootRect = root.getBoundingClientRect();
    const seen = new Set<string>();
    for (const fieldId of relationHover.ids) {
      const owner = form.canvas.find(
        (node): node is Extract<CanvasNode, { kind: 'group' }> =>
          node.kind === 'group' && node.fieldIds.includes(fieldId),
      );
      const collapsedOwner =
        owner && collapsedGroups.has(owner.id) ? owner : undefined;
      const key = collapsedOwner
        ? `group:${collapsedOwner.id}`
        : `field:${fieldId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const selector = collapsedOwner
        ? `[data-group-id="${collapsedOwner.id}"] .lc-group-head`
        : `[data-field-id="${fieldId}"]`;
      const target = root.querySelector(selector);
      if (!target) {
        continue;
      }
      const targetRect = target.getBoundingClientRect();
      if (targetRect.width === 0 && targetRect.height === 0) {
        continue;
      }
      relationTargets.push({
        key,
        rect: {
          left: targetRect.left - rootRect.left + root.scrollLeft,
          right: targetRect.right - rootRect.left + root.scrollLeft,
          top: targetRect.top - rootRect.top + root.scrollTop,
          bottom: targetRect.bottom - rootRect.top + root.scrollTop,
        },
      });
    }
  }

  return (
    <CanvasRelationsContext.Provider
      value={{
        hover: relationHover,
        show: showRelations,
        hide: hideRelations,
      }}
    >
      <section
        ref={canvasRef}
        id="lc-canvas"
        tabIndex={-1}
        aria-label="表单画布"
        style={{
          position: 'relative',
          overflow: 'auto',
          flex: 1,
          minHeight: 0,
          padding: LAYOUT.pad,
          paddingInlineEnd: LAYOUT.pad + rightInset,
        }}
      >
        {relationHover ? (
          <svg
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: canvasRef.current?.scrollHeight ?? '100%',
              pointerEvents: 'none',
              zIndex: 6,
              overflow: 'visible',
            }}
          >
            {relationTargets.map(({ key, rect: tr }) => {
              const tcx = (tr.left + tr.right) / 2;
              const tcy = (tr.top + tr.bottom) / 2;
              const { tag, sourceColor } = relationHover;
              const tagCx = (tag.left + tag.right) / 2;
              const tagCy = (tag.top + tag.bottom) / 2;
              const dx = tcx - tagCx;
              const dy = tcy - tagCy;
              const horizontal = Math.abs(dx) >= Math.abs(dy);
              let sx: number;
              let sy: number;
              let tipX: number;
              let tipY: number;
              let cp1x: number;
              let cp1y: number;
              let cp2x: number;
              let cp2y: number;
              let arrow: string;
              if (horizontal) {
                const dir = dx >= 0 ? 1 : -1;
                sx = dir > 0 ? tag.right : tag.left;
                sy = Math.max(tag.top + 3, Math.min(tag.bottom - 3, tcy));
                tipX = dir > 0 ? tr.left : tr.right;
                tipY = Math.max(tr.top + 8, Math.min(tr.bottom - 8, tcy));
                cp1x = sx + dir * 26;
                cp1y = sy;
                cp2x = tipX - dir * 36;
                cp2y = tipY;
                arrow =
                  dir > 0
                    ? `${tipX},${tipY} ${tipX - 7},${tipY - 4} ${tipX - 7},${tipY + 4}`
                    : `${tipX},${tipY} ${tipX + 7},${tipY - 4} ${tipX + 7},${tipY + 4}`;
              } else {
                const dir = dy >= 0 ? 1 : -1;
                sy = dir > 0 ? tag.bottom : tag.top;
                sx = Math.max(tag.left + 3, Math.min(tag.right - 3, tcx));
                tipY = dir > 0 ? tr.top : tr.bottom;
                tipX = Math.max(tr.left + 8, Math.min(tr.right - 8, tcx));
                cp1x = sx;
                cp1y = sy + dir * 26;
                cp2x = tipX;
                cp2y = tipY - dir * 36;
                arrow =
                  dir > 0
                    ? `${tipX},${tipY} ${tipX - 4},${tipY - 7} ${tipX + 4},${tipY - 7}`
                    : `${tipX},${tipY} ${tipX - 4},${tipY + 7} ${tipX + 4},${tipY + 7}`;
              }
              const d = `M ${sx} ${sy} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${tipX} ${tipY}`;
              return (
                <g key={key}>
                  <path
                    d={d}
                    stroke={sourceColor}
                    strokeWidth={1.5}
                    fill="none"
                    strokeLinecap="round"
                    opacity={0.9}
                  />
                  <polygon points={arrow} fill={sourceColor} />
                </g>
              );
            })}
          </svg>
        ) : null}
        {form.canvas.length === 0 ? (
          <EmptyCanvasDrop dragging={dragging} />
        ) : (
          <>
            {form.canvas.map((node, index) =>
              node.kind === 'group' ? (
                <div key={node.id}>
                  <CanvasGap index={index} dragging={dragging} />
                  <CanvasGroup
                    node={node}
                    index={index}
                    form={form}
                    selected={selected}
                    collapsed={collapsedGroups.has(node.id)}
                    onToggleCollapse={() => toggleGroupCollapsed(node.id)}
                    errorIds={errorIds}
                    dragging={dragging}
                    draggingComponent={draggingComponent}
                    libraryDrag={libraryDrag}
                    dragPoint={dragPoint}
                    onSelectGroup={onSelectGroup}
                    onSelectField={onSelectField}
                    onRemoveGroup={onRemoveGroup}
                    onToggleDelete={onToggleDelete}
                    onRemoveSystem={onRemoveSystem}
                    onReorderField={onReorderField}
                  />
                </div>
              ) : (
                <div key={node.fieldId}>
                  <CanvasGap index={index} dragging={dragging} />
                  <CanvasStandalone
                    node={node}
                    index={index}
                    form={form}
                    selected={selected}
                    errorIds={errorIds}
                    dragging={dragging}
                    libraryDrag={libraryDrag}
                    onSelectField={onSelectField}
                    onToggleDelete={onToggleDelete}
                    onRemoveSystem={onRemoveSystem}
                    onReorderField={onReorderField}
                  />
                </div>
              ),
            )}
            <CanvasGap index={form.canvas.length} dragging={dragging} />
          </>
        )}
      </section>
    </CanvasRelationsContext.Provider>
  );
}
