import { DeleteOutlined, HolderOutlined } from '@ant-design/icons';
import { useDroppable } from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Empty, Tooltip } from 'antd';
import { useState } from 'react';
import type { CanvasNode, FormConfig, ID } from '../../engine/types';
import CanvasField from './CanvasField';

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
  onSelectGroup: (groupId: ID) => void;
  onSelectField: (fieldId: ID) => void;
  onRemoveGroup: (groupId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
  onRemoveSystem: (fieldId: ID) => void;
}

/** 画布间隙：拖入时用一个可命中的小落点表示「插到这里」。 */
function CanvasGap({ index, dragging }: { index: number; dragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `gap:${index}`,
    data: {
      source: 'canvas-gap',
      canvasIndex: index,
    } satisfies CanvasGapDropData,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        height: dragging ? 18 : 8,
        margin: '0 2px',
        borderRadius: 4,
        background: isOver ? '#bae0ff' : 'transparent',
        transition: 'height 0.15s, background 0.15s',
      }}
    />
  );
}

function GroupHeaderActions({
  visible,
  onRemove,
}: {
  visible: boolean;
  onRemove: () => void;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.15s',
      }}
    >
      <Tooltip title="删除分组">
        <Button
          type="text"
          size="small"
          icon={<DeleteOutlined />}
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
    | 'dragging'
    | 'onRemoveGroup'
    | 'onSelectGroup'
    | 'onToggleDelete'
    | 'onRemoveSystem'
  > {
  node: Extract<CanvasNode, { kind: 'group' }>;
  index: number;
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
  errorIds,
  draggingComponent = false,
  onSelectGroup,
  onRemoveGroup,
  onSelectField,
  onToggleDelete,
  onRemoveSystem,
}: CanvasGroupProps) {
  const [hovered, setHovered] = useState(false);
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
  const drop = useDroppable({
    id: `group-drop:${node.id}`,
    data: {
      source: 'group-container',
      groupId: node.id,
      index: node.fieldIds.length,
    } satisfies GroupContainerDropData,
  });

  const sortableIds = node.fieldIds.map((fieldId) => `field:${fieldId}`);

  return (
    <div
      style={{
        border: `1px solid ${hasError ? '#ff4d4f' : isSelected ? '#1677ff' : '#f0f0f0'}`,
        boxShadow: isSelected ? '0 0 0 2px #bae0ff' : undefined,
        borderRadius: 8,
        background: '#fafafa',
        overflow: 'hidden',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onSelectGroup(node.id)}
    >
      <div
        ref={groupSortable.setNodeRef}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 12px',
          background: '#f5f5f5',
          cursor: 'pointer',
          transform: CSS.Transform.toString(groupSortable.transform),
          transition: groupSortable.transition,
          opacity: groupSortable.isDragging ? 0.5 : 1,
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
        <span
          style={{
            marginInlineStart: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Tooltip title="拖动分组">
            <Button
              type="text"
              size="small"
              icon={<HolderOutlined />}
              style={{ opacity: hovered || isSelected ? 1 : 0, cursor: 'grab' }}
              {...groupSortable.attributes}
              {...groupSortable.listeners}
              onClick={(event) => event.stopPropagation()}
            />
          </Tooltip>
          <GroupHeaderActions
            visible={hovered || isSelected}
            onRemove={() => onRemoveGroup(node.id)}
          />
        </span>
      </div>
      <div
        ref={drop.setNodeRef}
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          padding: 12,
          minHeight: 72,
          background: drop.isOver && !draggingComponent ? '#e6f4ff' : undefined,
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
              />
            );
          })}
        </SortableContext>
        {node.fieldIds.length === 0 ? (
          <div
            style={{
              gridColumn: '1 / -1',
              border: '1px dashed #d9d9d9',
              borderRadius: 6,
              minHeight: 56,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(0,0,0,0.35)',
              fontSize: 13,
            }}
          >
            将字段拖到这里
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface CanvasStandaloneProps {
  node: Extract<CanvasNode, { kind: 'standalone' }>;
  index: number;
  form: FormConfig;
  selected: CanvasProps['selected'];
  errorIds: Set<ID>;
  onSelectField: (fieldId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
  onRemoveSystem: (fieldId: ID) => void;
}

function CanvasStandalone({
  node,
  index,
  form,
  selected,
  errorIds,
  onSelectField,
  onToggleDelete,
  onRemoveSystem,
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
        border: dragging ? '1px dashed #1677ff' : '1px dashed transparent',
        borderRadius: 8,
      }}
    >
      <Empty description="从左侧拖入组件开始设计表单" />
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
  onSelectGroup,
  onSelectField,
  onRemoveGroup,
  onToggleDelete,
  onRemoveSystem,
}: CanvasProps) {
  return (
    <div style={{ overflow: 'auto', flex: 1, padding: 12 }}>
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
                  errorIds={errorIds}
                  draggingComponent={draggingComponent}
                  onSelectGroup={onSelectGroup}
                  onSelectField={onSelectField}
                  onRemoveGroup={onRemoveGroup}
                  onToggleDelete={onToggleDelete}
                  onRemoveSystem={onRemoveSystem}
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
                  onSelectField={onSelectField}
                  onToggleDelete={onToggleDelete}
                  onRemoveSystem={onRemoveSystem}
                />
              </div>
            ),
          )}
          <CanvasGap index={form.canvas.length} dragging={dragging} />
        </>
      )}
    </div>
  );
}
