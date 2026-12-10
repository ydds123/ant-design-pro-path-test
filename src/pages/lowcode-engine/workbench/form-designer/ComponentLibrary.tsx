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
  NumberOutlined,
  PaperClipOutlined,
  TableOutlined,
} from '@ant-design/icons';
import { useDraggable } from '@dnd-kit/core';
import { Card, Input, Tag, Tooltip } from 'antd';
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

function LibraryCard({ item }: { item: LibraryItemDef }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `library:${item.key}`,
    data: { source: 'library', item: item.drag } satisfies LibraryDragData,
    disabled: item.disabled,
  });

  const card = (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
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
    </div>
  );

  return item.disabled && item.tooltip ? (
    <Tooltip title={item.tooltip}>{card}</Tooltip>
  ) : (
    card
  );
}

/** 左栏组件库：布局 / 字段 / 组件 / 系统默认字段（PRD 3.3）。 */
export default function ComponentLibrary({ form }: { form: FormConfig }) {
  const [keyword, setKeyword] = useState('');
  const onCanvas = new Set(canvasFieldIds(form));
  const fields = Object.values(form.fields);

  const hasCategoryTree = fields.some(
    (field) => field.type === 'categoryTree' && !field.pendingDelete,
  );
  const canvasFields = fields.filter((field) => onCanvas.has(field.id));
  const hasSerialNo = canvasFields.some(
    (field) => field.type === 'serialNo' && !field.pendingDelete,
  );
  const hasBusinessNo = canvasFields.some(
    (field) => field.type === 'system' && field.systemKey === 'businessNo',
  );
  const businessNoInUse = hasSerialNo || hasBusinessNo;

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
  ).map((meta) => ({
    key: `system:${meta.key}`,
    label: meta.label,
    drag: { itemType: 'system', systemKey: meta.key },
    disabled: meta.key === 'businessNo' && hasSerialNo,
    tooltip: '画布只保留一个业务编号绑定',
    added: canvasFields.some(
      (field) => field.type === 'system' && field.systemKey === meta.key,
    ),
  }));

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
          拖拽组件到中间画布
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 14 }}>
        <SectionTitle>布局</SectionTitle>
        <div style={GRID_STYLE}>
          {layoutItems.map((item) => (
            <LibraryCard key={item.key} item={item} />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>字段</SectionTitle>
        <div style={GRID_STYLE}>
          {fieldItems.map((item) => (
            <LibraryCard key={item.key} item={item} />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>组件</SectionTitle>
        <div style={GRID_STYLE}>
          {componentItems.map((item) => (
            <LibraryCard key={item.key} item={item} />
          ))}
        </div>

        <div style={{ height: 18 }} />
        <SectionTitle>系统默认字段</SectionTitle>
        <Input
          allowClear
          size="small"
          placeholder="搜索系统字段"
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
              <LibraryCard key={item.key} item={item} />
            ))
          )}
        </div>
      </div>
    </Card>
  );
}
