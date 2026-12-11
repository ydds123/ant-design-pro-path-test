import {
  AlignLeftOutlined,
  ApartmentOutlined,
  AppstoreAddOutlined,
  BarcodeOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  FontSizeOutlined,
  LeftOutlined,
  NumberOutlined,
  PaperClipOutlined,
  TableOutlined,
} from '@ant-design/icons';
import { useDraggable } from '@dnd-kit/core';
import { Button, Card, Input, Tag, Tooltip } from 'antd';
import { type ReactNode, useState } from 'react';
import { SYSTEM_FIELDS } from '../../engine/constants';
import { canvasFieldIds } from '../../engine/rules/canvasOps';
import type { FieldType, FormConfig, SystemFieldKey } from '../../engine/types';

export type LibraryFieldType = Exclude<FieldType, 'system'>;

/** 从组件库拖出的条目。 */
export interface LibraryDragItem {
  itemType: 'group' | 'field' | 'system';
  fieldType?: LibraryFieldType;
  systemKey?: SystemFieldKey;
}

export interface LibraryDragData {
  source: 'library';
  item: LibraryDragItem;
}

/** 组件库条目在拖拽浮层 / 读屏播报里的名称。 */
export function libraryItemLabel(item: LibraryDragItem): string {
  if (item.itemType === 'group') {
    return '模块分组';
  }
  if (item.itemType === 'system') {
    return (
      SYSTEM_FIELDS.find((meta) => meta.key === item.systemKey)?.label ??
      '系统默认字段'
    );
  }
  return FIELD_LABELS[item.fieldType ?? 'text'] ?? '字段';
}

const FIELD_LABELS: Record<LibraryFieldType, string> = {
  text: '单行文本',
  textarea: '多行文本',
  number: '数值录入',
  datetime: '日期时间',
  serialNo: '单据编号',
  select: '选择器',
  categoryTree: '分类树',
  attachment: '附件上传',
  richText: '富文本',
  customTable: '自定义表格',
  map: '地图标点',
};

interface LibraryItemDef {
  key: string;
  label: string;
  icon?: ReactNode;
  drag: LibraryDragItem;
  disabled?: boolean;
  tooltip?: string;
  added?: boolean;
}

const SECTION_TITLE_STYLE = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  fontWeight: 600,
  color: 'rgba(0,0,0,0.85)',
  margin: '4px 0 10px',
};

const BAR_STYLE = {
  width: 3,
  height: 14,
  borderRadius: 2,
  background: '#1677ff',
  display: 'inline-block',
};

const GRID_STYLE = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8,
};

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div style={SECTION_TITLE_STYLE}>
      <span style={BAR_STYLE} />
      {children}
    </div>
  );
}

function LibraryCard({
  item,
  onActivate,
}: {
  item: LibraryItemDef;
  onActivate: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `library:${item.key}`,
    data: { source: 'library', item: item.drag } satisfies LibraryDragData,
    disabled: item.disabled,
  });

  const card = (
    <button
      type="button"
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      tabIndex={item.disabled ? -1 : 0}
      aria-disabled={item.disabled ? true : undefined}
      aria-label={item.disabled ? `${item.label}（不可添加）` : item.label}
      className="lc-focusable"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        textAlign: 'left',
        padding: '8px 10px',
        border: '1px solid #f0f0f0',
        borderRadius: 6,
        background: item.disabled ? '#fafafa' : '#fff',
        color: item.disabled ? 'rgba(0,0,0,0.35)' : undefined,
        cursor: item.disabled ? 'not-allowed' : 'grab',
        opacity: isDragging ? 0.4 : 1,
        minWidth: 0,
        touchAction: 'none',
      }}
      onClick={() => {
        if (!item.disabled) {
          onActivate();
        }
      }}
      onKeyDown={(event) => {
        // 覆盖 dnd-kit 的键盘拖拽：组件库卡片用 Enter / Space 直接添加（R2-A 重点第 2 条）。
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          if (!item.disabled) {
            onActivate();
          }
        }
      }}
    >
      {item.icon ? (
        <span
          style={{
            color: item.disabled ? 'rgba(0,0,0,0.25)' : '#1677ff',
            display: 'inline-flex',
            fontSize: 14,
          }}
        >
          {item.icon}
        </span>
      ) : null}
      <span
        style={{
          fontSize: 13,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          flex: 1,
        }}
      >
        {item.label}
      </span>
      {item.added ? (
        <Tag
          style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '16px' }}
          color="default"
        >
          已添加
        </Tag>
      ) : null}
    </button>
  );

  return item.disabled && item.tooltip ? (
    <Tooltip title={item.tooltip}>{card}</Tooltip>
  ) : (
    card
  );
}

/** 左栏组件库：布局 / 字段 / 组件 / 系统默认字段（PRD 3.3）。 */
export default function ComponentLibrary({
  form,
  onAdd,
  onCollapse,
}: {
  form: FormConfig;
  onAdd: (item: LibraryDragItem) => void;
  onCollapse?: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const onCanvas = new Set(canvasFieldIds(form));
  const fields = Object.values(form.fields);

  const hasCategoryTree = fields.some(
    (field) => field.type === 'categoryTree' && !field.pendingDelete,
  );
  const canvasFields = fields.filter((field) => onCanvas.has(field.id));
  // 以画布上实际展示的系统字段判断「已添加」，与被移出的字段区分。
  const addedSystemKeys = new Set(
    canvasFields
      .filter((field) => field.type === 'system' && !field.pendingDelete)
      .map((field) => (field.type === 'system' ? field.systemKey : undefined)),
  );
  const hasSerialNo = canvasFields.some(
    (field) => field.type === 'serialNo' && !field.pendingDelete,
  );
  const businessNoInUse = hasSerialNo || addedSystemKeys.has('businessNo');

  const layoutItems: LibraryItemDef[] = [
    {
      key: 'group',
      label: '模块分组',
      icon: <AppstoreAddOutlined />,
      drag: { itemType: 'group' },
    },
  ];

  const fieldItems: LibraryItemDef[] = [
    {
      key: 'text',
      label: '单行文本',
      icon: <FontSizeOutlined />,
      drag: { itemType: 'field', fieldType: 'text' },
    },
    {
      key: 'textarea',
      label: '多行文本',
      icon: <AlignLeftOutlined />,
      drag: { itemType: 'field', fieldType: 'textarea' },
    },
    {
      key: 'number',
      label: '数值录入',
      icon: <NumberOutlined />,
      drag: { itemType: 'field', fieldType: 'number' },
    },
    {
      key: 'datetime',
      label: '日期时间',
      icon: <CalendarOutlined />,
      drag: { itemType: 'field', fieldType: 'datetime' },
    },
    {
      key: 'serialNo',
      label: '单据编号',
      icon: <BarcodeOutlined />,
      drag: { itemType: 'field', fieldType: 'serialNo' },
      disabled: businessNoInUse,
      tooltip: '画布只保留一个业务编号绑定',
    },
    {
      key: 'select',
      label: '选择器',
      icon: <CheckSquareOutlined />,
      drag: { itemType: 'field', fieldType: 'select' },
    },
    {
      key: 'categoryTree',
      label: '分类树',
      icon: <ApartmentOutlined />,
      drag: { itemType: 'field', fieldType: 'categoryTree' },
      disabled: hasCategoryTree,
      tooltip: '每张表最多添加一个分类树',
    },
  ];

  const componentItems: LibraryItemDef[] = [
    {
      key: 'attachment',
      label: '附件上传',
      icon: <PaperClipOutlined />,
      drag: { itemType: 'field', fieldType: 'attachment' },
    },
    {
      key: 'richText',
      label: '富文本',
      icon: <FileTextOutlined />,
      drag: { itemType: 'field', fieldType: 'richText' },
    },
    {
      key: 'customTable',
      label: '自定义表格',
      icon: <TableOutlined />,
      drag: { itemType: 'field', fieldType: 'customTable' },
    },
    {
      key: 'map',
      label: '地图标点',
      icon: <EnvironmentOutlined />,
      drag: { itemType: 'field', fieldType: 'map' },
    },
  ];

  const keywordTrimmed = keyword.trim();
  const systemItems: LibraryItemDef[] = SYSTEM_FIELDS.filter(
    (meta) => !keywordTrimmed || meta.label.includes(keywordTrimmed),
  ).map((meta) => {
    const added = addedSystemKeys.has(meta.key);
    const businessNoBlocked = meta.key === 'businessNo' && hasSerialNo;
    return {
      key: `system:${meta.key}`,
      label: meta.label,
      drag: { itemType: 'system', systemKey: meta.key },
      disabled: added || businessNoBlocked,
      tooltip: added
        ? '该字段已在画布上，无需重复添加'
        : businessNoBlocked
          ? '画布只保留一个业务编号绑定'
          : undefined,
      added,
    };
  });

  return (
    <Card
      styles={{
        body: {
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
        },
      }}
      style={{ height: '100%' }}
    >
      <div style={{ padding: '14px 14px 0' }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>字段组件库</div>
        <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, marginTop: 2 }}>
          拖拽到画布，或点击卡片添加
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 14 }}>
        <SectionTitle>布局</SectionTitle>
        <div style={GRID_STYLE}>
          {layoutItems.map((item) => (
            <LibraryCard
              key={item.key}
              item={item}
              onActivate={() => onAdd(item.drag)}
            />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>字段</SectionTitle>
        <div style={GRID_STYLE}>
          {fieldItems.map((item) => (
            <LibraryCard
              key={item.key}
              item={item}
              onActivate={() => onAdd(item.drag)}
            />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>组件</SectionTitle>
        <div style={GRID_STYLE}>
          {componentItems.map((item) => (
            <LibraryCard
              key={item.key}
              item={item}
              onActivate={() => onAdd(item.drag)}
            />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>系统默认字段</SectionTitle>
        <Input
          allowClear
          size="small"
          placeholder="按名称搜索系统默认字段"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          style={{ marginBottom: 10 }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {systemItems.length === 0 ? (
            <div
              style={{
                color: 'rgba(0,0,0,0.35)',
                fontSize: 12,
                padding: '8px 0',
              }}
            >
              没有匹配的系统字段
            </div>
          ) : (
            systemItems.map((item) => (
              <LibraryCard
                key={item.key}
                item={item}
                onActivate={() => onAdd(item.drag)}
              />
            ))
          )}
        </div>
      </div>
      {onCollapse ? (
        <div style={{ padding: '0 12px 10px' }}>
          <Tooltip title="收起组件库，给画布让出空间">
            <Button
              type="text"
              size="small"
              block
              icon={<LeftOutlined />}
              aria-label="收起组件库"
              onClick={onCollapse}
            >
              收起组件库
            </Button>
          </Tooltip>
        </div>
      ) : null}
    </Card>
  );
}
