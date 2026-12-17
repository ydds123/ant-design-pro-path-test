import { DeleteOutlined, HolderOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Input, Modal, Switch, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { deepClone } from '../../../engine/clone';
import { createCustomOptionId } from '../../../engine/rules/fieldFactory';
import {
  CUSTOM_OPTION_NAME_MAX,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import { isOptionRefArray } from '../../../engine/rules/formValues';
import { ledgerService } from '../../../engine/service';
import type {
  CustomOption,
  ID,
  OptionRef,
  SelectField,
} from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { ERROR_STYLE, HINT_STYLE } from './CommonProps';

export interface CustomOptionsModalProps {
  open: boolean;
  field: SelectField;
  ledgerId: ID | null;
  onCancel: () => void;
  onSave: (options: CustomOption[]) => void;
}

interface OptionRowProps {
  option: CustomOption;
  index: number;
  used: boolean;
  onChangeLabel: (label: string) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onRemove: () => void;
}

/** 单行选项：拖拽手柄 + 名称 + 启用开关 + 删除（已被记录使用时只能停用）。 */
function OptionRow({
  option,
  index,
  used,
  onChangeLabel,
  onToggleEnabled,
  onRemove,
}: OptionRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: option.id });
  const deleteButton = (
    <Tooltip title={used ? '已有记录使用该选项，只能停用' : '删除选项'}>
      <span style={{ display: 'inline-flex', justifySelf: 'center' }}>
        <Button
          type="text"
          size="small"
          danger
          disabled={used}
          icon={<DeleteOutlined />}
          aria-label={`删除选项：${option.label}`}
          onClick={onRemove}
        />
      </span>
    </Tooltip>
  );
  return (
    <div
      ref={setNodeRef}
      style={{
        display: 'grid',
        gridTemplateColumns: '28px 1fr 76px 64px',
        alignItems: 'center',
        gap: 8,
        padding: '6px 0',
        borderBottom: '1px solid #f0f0f0',
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        background: '#fff',
      }}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖动排序：${option.label}`}
        style={{ background: 'transparent', border: 'none', cursor: 'grab' }}
      >
        <HolderOutlined />
      </button>
      <Input
        value={option.label}
        maxLength={CUSTOM_OPTION_NAME_MAX}
        aria-label={`第 ${index + 1} 个选项名称`}
        placeholder="请输入选项名称"
        onChange={(event) => onChangeLabel(event.target.value)}
      />
      <Switch
        checked={option.enabled}
        aria-label={`启用选项：${option.label}`}
        style={{ justifySelf: 'center' }}
        onChange={onToggleEnabled}
      />
      {deleteButton}
    </div>
  );
}

/**
 * 自定义选项配置（契约 v1.2）：字段内新增、改名、启停与拖拽排序。
 * 被历史记录使用过的选项只能停用，不能删除。
 */
export default function CustomOptionsModal({
  open,
  field,
  ledgerId,
  onCancel,
  onSave,
}: CustomOptionsModalProps) {
  const [items, setItems] = useState<CustomOption[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const recordsRequest = useServiceRequest(
    () =>
      open && ledgerId
        ? ledgerService.queryRecords({
            ledgerId,
            terminal: 'web',
            category: 'all',
            filters: {},
            sort: { refKey: 'sys:createTime', order: 'desc' },
            page: 1,
            pageSize: 1000,
          })
        : Promise.resolve(null),
    [open, ledgerId],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setItems(
      deepClone(field.customOptions)
        .slice()
        .sort((left, right) => left.order - right.order),
    );
    setError(undefined);
  }, [open, field.customOptions]);

  const usedIds = useMemo(() => {
    const used = new Set<ID>();
    for (const record of recordsRequest.data?.rows ?? []) {
      const value = record.values[field.id];
      if (isOptionRefArray(value)) {
        for (const ref of value as OptionRef[]) {
          used.add(ref.id);
        }
      }
    }
    return used;
  }, [recordsRequest.data, field.id]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const patch = (id: ID, mutator: (option: CustomOption) => void) => {
    setItems((previous) =>
      previous.map((option) => {
        if (option.id !== id) {
          return option;
        }
        const next = { ...option };
        mutator(next);
        return next;
      }),
    );
    setError(undefined);
  };

  const addOption = () => {
    setItems((previous) => {
      const labels = new Set(previous.map((option) => option.label));
      let index = previous.length + 1;
      while (labels.has(`自定义${index}`)) {
        index += 1;
      }
      return [
        ...previous,
        {
          id: createCustomOptionId(previous.map((option) => option.id)),
          label: `自定义${index}`,
          order: (previous.length + 1) * 10,
          enabled: true,
        },
      ];
    });
    setError(undefined);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setItems((previous) => {
      const from = previous.findIndex((option) => option.id === active.id);
      const to = previous.findIndex((option) => option.id === over.id);
      if (from < 0 || to < 0) {
        return previous;
      }
      return arrayMove(previous, from, to).map((option, index) => ({
        ...option,
        order: (index + 1) * 10,
      }));
    });
  };

  const handleSave = () => {
    const ordered = items.map((option, index) => ({
      ...option,
      order: (index + 1) * 10,
    }));
    const messages = validateFieldForSave({
      ...field,
      customOptions: ordered,
    });
    if (messages.customOptions) {
      setError(messages.customOptions);
      return;
    }
    onSave(ordered);
  };

  return (
    <Modal
      open={open}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          配置选项
          <InfoTip
            label="配置选项"
            title={`选项名称 1–${CUSTOM_OPTION_NAME_MAX} 字，同一字段内不能重名；拖动左侧手柄可排序。`}
          />
        </span>
      }
      okText="确定"
      cancelText="取消"
      width={560}
      onCancel={onCancel}
      onOk={handleSave}
      destroyOnHidden
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '28px 1fr 76px 64px',
          gap: 8,
          paddingBottom: 6,
          borderBottom: '1px solid #d9d9d9',
          color: 'rgba(0,0,0,0.45)',
          fontSize: 12,
        }}
      >
        <span />
        <span>选项名称</span>
        <span style={{ textAlign: 'center' }}>启用</span>
        <span style={{ textAlign: 'center' }}>操作</span>
      </div>
      {items.length === 0 ? (
        <div style={{ ...HINT_STYLE, padding: '12px 0' }}>
          暂无可选项，请新增选项
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={items.map((option) => option.id)}
            strategy={verticalListSortingStrategy}
          >
            {items.map((option, index) => (
              <OptionRow
                key={option.id}
                option={option}
                index={index}
                used={usedIds.has(option.id)}
                onChangeLabel={(label) =>
                  patch(option.id, (target) => {
                    target.label = label;
                  })
                }
                onToggleEnabled={(enabled) =>
                  patch(option.id, (target) => {
                    target.enabled = enabled;
                  })
                }
                onRemove={() =>
                  setItems((previous) =>
                    previous.filter((item) => item.id !== option.id),
                  )
                }
              />
            ))}
          </SortableContext>
        </DndContext>
      )}
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
      <Button type="dashed" block style={{ marginTop: 12 }} onClick={addOption}>
        新增选项
      </Button>
    </Modal>
  );
}
