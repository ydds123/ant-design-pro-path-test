import {
  BoldOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  HolderOutlined,
  InfoCircleOutlined,
  ItalicOutlined,
  MinusCircleOutlined,
  OrderedListOutlined,
  PictureOutlined,
  UnderlineOutlined,
  UndoOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useSortable } from '@dnd-kit/sortable';
import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  TreeSelect,
} from 'antd';
import {
  type KeyboardEventHandler,
  type PointerEventHandler,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
} from 'react';
import { logicControllers } from '../../engine/rules/logicRules';
import { sanitizeRichTextValue } from '../../engine/rules/richText';
import type { FieldConfig } from '../../engine/types';
import { useWorkbench } from '../WorkbenchContext';
import { useCanvasRelations } from './relationsContext';

/** 提示气泡最大宽度（R1-A 第 4 条，自拟值）。 */
const TIP_BUBBLE_MAX_WIDTH = 360;

/** Tooltip 内的提示内容：内容已清洗（含本地图片），用 ref 写入以避开 JSX 的 innerHTML 注入告警。 */
function TipHtml({ html }: { html: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const container = ref.current;
    if (!container) {
      return;
    }
    container.innerHTML = html;
    // 图片按气泡宽度缩放（max-width: 100%）。
    for (const image of Array.from(container.querySelectorAll('img'))) {
      image.style.maxWidth = '100%';
      image.style.height = 'auto';
    }
  }, [html]);
  return (
    <span
      ref={ref}
      style={{
        display: 'block',
        maxWidth: TIP_BUBBLE_MAX_WIDTH,
        maxHeight: 240,
        overflow: 'auto',
      }}
    />
  );
}

export interface CanvasFieldProps {
  field: FieldConfig;
  selected: boolean;
  hasError: boolean;
  /** 画布是否处于拖动中：用于显示插入指示线。 */
  dragging?: boolean;
  /** 从组件库拖入时禁用 sortable 位移，避免把画布卡片挤出分组。 */
  draggingFromLibrary?: boolean;
  /** widthRatio=100 时占满整行。 */
  fullWidth?: boolean;
  /** @dnd-kit 的 sortable id 与 data，由画布决定（组内字段 / 独立组件）。 */
  sortableId: string;
  sortableData: Record<string, unknown>;
  onSelect: () => void;
  /** 自定义字段：删除或撤销删除（pendingDelete 时）。 */
  onToggleDelete: () => void;
  /** 系统默认字段：移出画布。 */
  onRemove: () => void;
  /** 键盘调序：Ctrl/⌘ + ↑/↓（布局方案 4.3）。 */
  onReorder?: (offset: -1 | 1) => void;
}

const CARD_STYLE = {
  position: 'relative' as const,
  padding: 8,
  borderRadius: 8,
  background: '#fff',
  minWidth: 0,
  cursor: 'pointer',
};

/** 画布上「富文本」组件的只读外观：与业务端同一套工具栏，图标置灰，示意支持插图。 */
const RICH_TEXT_TOOLS = [
  { key: 'bold', title: '加粗', icon: <BoldOutlined /> },
  { key: 'italic', title: '斜体', icon: <ItalicOutlined /> },
  { key: 'underline', title: '下划线', icon: <UnderlineOutlined /> },
  { key: 'ordered', title: '有序列表', icon: <OrderedListOutlined /> },
  { key: 'unordered', title: '无序列表', icon: <UnorderedListOutlined /> },
  { key: 'image', title: '插入图片', icon: <PictureOutlined /> },
];

function RichTextPreview() {
  return (
    <div
      style={{
        border: '1px solid #d9d9d9',
        borderRadius: 6,
        background: '#fff',
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: 2,
          padding: '2px 4px',
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        {RICH_TEXT_TOOLS.map((tool) => (
          <Tooltip key={tool.key} title={tool.title}>
            <Button
              type="text"
              size="small"
              disabled
              icon={tool.icon}
              aria-label={tool.title}
            />
          </Tooltip>
        ))}
      </div>
      <div
        style={{
          minHeight: 56,
          padding: '4px 11px',
          color: 'rgba(0,0,0,0.25)',
          fontSize: 14,
          lineHeight: '22px',
        }}
      >
        支持文字和图片
      </div>
    </div>
  );
}

/** 字段的只读外观：让配置人员看出业务端的控件样子（PRD 3.3）。 */
function FieldPreview({ field }: { field: FieldConfig }): ReactNode {
  switch (field.type) {
    case 'system':
      return <Input disabled placeholder="系统自动生成" />;
    case 'text':
      return (
        <Input
          disabled
          placeholder={`请输入${field.name}`}
          suffix={
            <span style={{ color: 'rgba(0,0,0,0.25)', fontSize: 12 }}>
              0/{field.maxLength}
            </span>
          }
        />
      );
    case 'textarea':
      return (
        <div>
          <Input.TextArea
            disabled
            rows={2}
            placeholder={`请输入${field.name}`}
          />
          <div
            style={{
              textAlign: 'right',
              color: 'rgba(0,0,0,0.25)',
              fontSize: 12,
              marginTop: 2,
            }}
          >
            0/{field.maxLength}
          </div>
        </div>
      );
    case 'number':
      return (
        <Space.Compact style={{ width: '100%' }}>
          <InputNumber disabled style={{ width: '100%' }} />
          {field.unit ? (
            <Input
              disabled
              value={field.unit}
              style={{ width: 56, textAlign: 'center' }}
            />
          ) : null}
        </Space.Compact>
      );
    case 'datetime':
      return (
        <DatePicker
          disabled
          style={{ width: '100%' }}
          format={
            field.format === 'datetime' ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'
          }
        />
      );
    case 'serialNo':
      return <Input disabled value="自动生成" />;
    case 'select':
      return (
        <Select
          disabled
          style={{ width: '100%' }}
          placeholder={`请选择${field.name}`}
          options={[]}
        />
      );
    case 'categoryTree':
      return (
        <TreeSelect
          disabled
          style={{ width: '100%' }}
          placeholder={`请选择${field.name}`}
        />
      );
    case 'attachment':
      return (
        <div
          style={{
            border: '1px dashed #d9d9d9',
            borderRadius: 6,
            padding: '18px 12px',
            textAlign: 'center',
            color: 'rgba(0,0,0,0.45)',
            fontSize: 13,
            background: '#fafafa',
          }}
        >
          点击上传 或 拖拽文件到此处
        </div>
      );
    case 'richText':
      return <RichTextPreview />;
    case 'customTable': {
      const columns = field.columns
        .filter((column) => !column.removed)
        .map((column) => ({
          title: column.name,
          dataIndex: column.id,
        }));
      return (
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={field.presetRows.map((row, index) => ({
            key: `preset-${index}`,
            ...row,
          }))}
          columns={columns}
          locale={{ emptyText: '暂无表头，请在属性面板配置' }}
        />
      );
    }
    case 'map':
      return (
        <div
          style={{
            height: 120,
            borderRadius: 6,
            background: '#fafafa',
            border: '1px solid #f0f0f0',
            color: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <EnvironmentOutlined style={{ fontSize: 20 }} />
          地图
        </div>
      );
    default:
      return null;
  }
}

/** 画布上的单个字段卡片：只读外观 + 选中/待删除/建列失败状态（PRD 3.3）。 */
export default function CanvasField({
  field,
  selected,
  hasError,
  fullWidth,
  sortableId,
  sortableData,
  onSelect,
  onToggleDelete,
  onRemove,
  onReorder,
}: CanvasFieldProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: sortableId,
    data: sortableData,
  });

  const { snapshot } = useWorkbench();
  const columnFailed =
    field.binding.kind === 'column' && field.binding.columnStatus === 'failed';
  const borderColor = hasError ? '#ff4d4f' : selected ? '#1677ff' : '#f0f0f0';
  const tipHtml = sanitizeRichTextValue(field.tipHtml);
  const dimmed = field.pendingDelete || field.status === 'disabled';
  // 被逻辑表单指向的字段：卡片上显示「条件显示」，悬浮说明由谁的第几条规则控制。
  const controllers = logicControllers(snapshot.form, field.id);
  const controllerTip = controllers
    .map((item) => `由「${item.ownerName}」第 ${item.ruleIndex} 条逻辑控制`)
    .join('；');

  // 本字段作为“控制方”：逻辑表单隐藏谁、条件默认给谁赋值，悬浮标签可看从属关系。
  const logicRules =
    field.type === 'select' || field.type === 'categoryTree'
      ? (field.logicRules ?? [])
      : [];
  const conditionalRules =
    field.type === 'select' || field.type === 'categoryTree'
      ? field.conditionalDefaults
      : [];
  const fieldName = (id: string) => snapshot.form.fields[id]?.name;
  const logicTargetIds = [
    ...new Set(logicRules.flatMap((rule) => rule.targetFieldIds)),
  ];
  const conditionalTargetIds = [
    ...new Set(
      conditionalRules.flatMap((rule) =>
        rule.assignments.map((assignment) => assignment.targetFieldId),
      ),
    ),
  ];
  const logicTargets = logicTargetIds
    .map(fieldName)
    .filter((name): name is string => Boolean(name));
  const conditionalTargets = conditionalTargetIds
    .map(fieldName)
    .filter((name): name is string => Boolean(name));
  const logicTip =
    logicTargets.length > 0
      ? `逻辑表单：控制「${logicTargets.join('、')}」的显示，共 ${logicRules.length} 条规则`
      : `逻辑表单：已启用，共 ${logicRules.length} 条规则`;
  const conditionalTip =
    conditionalTargets.length > 0
      ? `条件默认：为「${conditionalTargets.join('、')}」设置默认值，共 ${conditionalRules.length} 条规则`
      : `条件默认：已启用，共 ${conditionalRules.length} 条规则`;
  const relations = useCanvasRelations();
  const isRelationSource = relations.hover?.sourceId === field.id;
  const isRelationTarget =
    Boolean(relations.hover) &&
    relations.hover?.sourceId !== field.id &&
    (relations.hover?.ids.has(field.id) ?? false);
  const relationColor = isRelationSource
    ? relations.hover?.sourceColor
    : isRelationTarget
      ? relations.hover?.targetColor
      : null;

  const cardKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      (event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      onReorder?.(event.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      onToggleDelete();
    }
  };

  return (
    <div
      ref={setNodeRef}
      data-field-id={field.id}
      {...(listeners?.onPointerDown
        ? {
            onPointerDown:
              listeners.onPointerDown as PointerEventHandler<HTMLDivElement>,
          }
        : {})}
      className={`lc-field-card${selected ? ' lc-selected' : ''}`}
      style={{
        ...CARD_STYLE,
        gridColumn: fullWidth ? '1 / -1' : undefined,
        opacity: isDragging ? 0.4 : dimmed ? 0.55 : 1,
        border: `1px solid ${relationColor ?? borderColor}`,
        boxShadow: relationColor
          ? `0 0 0 2px ${relationColor}33`
          : selected
            ? 'inset 3px 0 0 #1677ff, 0 0 0 2px rgba(22,119,255,0.2), 0 2px 8px rgba(0,0,0,0.08)'
            : undefined,
      }}
      onClick={(event) => {
        // 分组容器也绑定了选中事件：点字段时阻止冒泡，否则会选成所在分组。
        event.stopPropagation();
        onSelect();
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          {...attributes}
          {...(listeners?.onKeyDown
            ? {
                onKeyDown:
                  listeners.onKeyDown as KeyboardEventHandler<HTMLButtonElement>,
              }
            : {})}
          className="lc-drag-handle"
          aria-label={`拖动字段：${field.name}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            background: 'transparent',
            border: 'none',
            padding: 0,
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <HolderOutlined />
        </button>
        <button
          type="button"
          className="lc-field-select lc-focusable"
          aria-label={`选中字段：${field.name}`}
          aria-pressed={selected}
          style={{
            textDecoration: field.pendingDelete ? 'line-through' : undefined,
          }}
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
          onKeyDown={cardKeyDown}
        >
          {field.required && field.type !== 'system' ? (
            <span style={{ color: '#ff4d4f', marginInlineEnd: 2 }}>*</span>
          ) : null}
          {field.name}
        </button>
        {tipHtml ? (
          <Tooltip title={<TipHtml html={tipHtml} />}>
            <InfoCircleOutlined
              style={{ color: 'rgba(0,0,0,0.45)', fontSize: 13 }}
            />
          </Tooltip>
        ) : null}
        {field.type === 'categoryTree' ? <Tag color="cyan">分类树</Tag> : null}
        {field.type === 'system' ? <Tag color="blue">系统</Tag> : null}
        {(field.type === 'text' || field.type === 'textarea') &&
        field.unique ? (
          <Tooltip title="已开启唯一性校验：保存记录时该字段不可重复">
            <Tag color="gold">唯一性校验</Tag>
          </Tooltip>
        ) : null}
        {logicRules.length > 0 ? (
          <Tooltip title={logicTip}>
            <Tag
              color="geekblue"
              tabIndex={0}
              style={{ cursor: 'help' }}
              onMouseEnter={(event) =>
                relations.show({
                  ids: logicTargetIds,
                  sourceId: field.id,
                  sourceColor: '#2f54eb',
                  targetColor: '#13c2c2',
                  anchor: event.currentTarget,
                })
              }
              onMouseLeave={relations.hide}
              onFocus={(event) =>
                relations.show({
                  ids: logicTargetIds,
                  sourceId: field.id,
                  sourceColor: '#2f54eb',
                  targetColor: '#13c2c2',
                  anchor: event.currentTarget,
                })
              }
              onBlur={relations.hide}
            >
              逻辑表单
            </Tag>
          </Tooltip>
        ) : null}
        {conditionalRules.length > 0 ? (
          <Tooltip title={conditionalTip}>
            <Tag
              color="purple"
              tabIndex={0}
              style={{ cursor: 'help' }}
              onMouseEnter={(event) =>
                relations.show({
                  ids: conditionalTargetIds,
                  sourceId: field.id,
                  sourceColor: '#722ed1',
                  targetColor: '#13c2c2',
                  anchor: event.currentTarget,
                })
              }
              onMouseLeave={relations.hide}
              onFocus={(event) =>
                relations.show({
                  ids: conditionalTargetIds,
                  sourceId: field.id,
                  sourceColor: '#722ed1',
                  targetColor: '#13c2c2',
                  anchor: event.currentTarget,
                })
              }
              onBlur={relations.hide}
            >
              条件默认
            </Tag>
          </Tooltip>
        ) : null}
        {controllers.length > 0 ? (
          <Tooltip title={controllerTip}>
            <Tag color="cyan">条件显示</Tag>
          </Tooltip>
        ) : null}
        {field.status === 'disabled' ? <Tag>已停用</Tag> : null}
        {field.pendingDelete ? <Tag color="red">待删除</Tag> : null}
        {columnFailed ? (
          <Tooltip title="字段尚未建列，请重新保存该字段">
            <Tag color="orange">建列失败</Tag>
          </Tooltip>
        ) : null}
        {hasError ? <Tag color="red">校验未通过</Tag> : null}
        <span
          className="lc-hover-actions"
          style={{ marginInlineStart: 'auto' }}
        >
          {field.type === 'system' ? (
            <Tooltip title="移出">
              <Button
                type="text"
                size="small"
                icon={<MinusCircleOutlined />}
                aria-label={`移出字段：${field.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onRemove();
                }}
              />
            </Tooltip>
          ) : field.pendingDelete ? (
            <Tooltip title="撤销删除">
              <Button
                type="text"
                size="small"
                icon={<UndoOutlined />}
                aria-label={`撤销删除：${field.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleDelete();
                }}
              />
            </Tooltip>
          ) : (
            <Tooltip title="删除">
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label={`删除字段：${field.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleDelete();
                }}
              />
            </Tooltip>
          )}
        </span>
      </div>
      <div style={{ marginTop: 8, pointerEvents: 'none' }}>
        <FieldPreview field={field} />
      </div>
    </div>
  );
}
