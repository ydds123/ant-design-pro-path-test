import { CloseOutlined, DeleteOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Card, Input, Tag, Tooltip, Typography } from 'antd';
import { type ReactNode, useEffect, useRef } from 'react';
import { SYSTEM_FIELDS, type SystemFieldMeta } from '../../engine/constants';
import { GROUP_NAME_MAX } from '../../engine/rules/draftValidation.form';
import { FIELD_TYPE_LABELS } from '../../engine/rules/fieldFactory';
import type { ConfigSnapshot, FormConfig, ID } from '../../engine/types';
import FieldProperties, { type FieldMutator } from './properties';

export interface PropertyPanelProps {
  form: FormConfig;
  snapshot: ConfigSnapshot;
  selected: { kind: 'group' | 'field'; id: ID } | null;
  /** 当前选中对象的第一条校验原因（F-16）。 */
  issueMessage?: string;
  /** 以覆盖层形态展示时在头部提供关闭按钮。 */
  overlay?: boolean;
  onClose?: () => void;
  onRenameGroup: (groupId: ID, name: string) => void;
  onUpdateField: (fieldId: ID, mutator: FieldMutator) => void;
  onRemoveGroup: (groupId: ID) => void;
  onToggleDelete: (fieldId: ID) => void;
}

const ERROR_STYLE = { color: '#ff4d4f', fontSize: 12, marginTop: 4 };
const LABEL_STYLE = {
  fontSize: 13,
  color: 'rgba(0,0,0,0.65)',
  marginBottom: 6,
};

/** 系统默认字段的类型描述（PRD 3.3「字段类型与组件」表，R2 通用说明裁定）。 */
const WIDGET_TYPE_LABELS: Record<SystemFieldMeta['widget'], string> = {
  text: '单行文本',
  datetime: '日期时间',
  dept: '部门选择器',
  user: '人员选择器',
  version: '版本标签',
};

/** 按 systemKey 映射 PRD 3.3 表的文字（含系统字段元数据未覆盖的枚举选择器）。 */
const SYSTEM_KEY_TYPE_LABELS: Record<string, string> = {
  id: '单行文本',
  businessNo: '单行文本',
  taskNodeName: '单行文本',
  createDept: '部门选择器',
  updateDept: '部门选择器',
  createBy: '人员选择器',
  updateBy: '人员选择器',
  taskAssignee: '人员选择器',
  createTime: '日期时间',
  updateTime: '日期时间',
  status: '枚举选择器',
  version: '版本标签',
};

/**
 * 系统默认字段 → 界面层类型名称（PRD 3.3 表的文字）。
 * 标题里已经能看出是系统字段，不再重复「系统默认字段 ·」前缀。
 */
export function systemFieldTypeLabel(systemKey: string): string {
  const mapped = SYSTEM_KEY_TYPE_LABELS[systemKey];
  if (mapped) {
    return mapped;
  }
  const meta = SYSTEM_FIELDS.find((item) => item.key === systemKey);
  return WIDGET_TYPE_LABELS[meta?.widget ?? 'text'];
}

/** 右栏属性面板外壳：分组名称编辑与字段属性（PRD 3.3）。 */
export default function PropertyPanel({
  form,
  snapshot,
  selected,
  issueMessage,
  overlay = false,
  onClose,
  onRenameGroup,
  onUpdateField,
  onRemoveGroup,
  onToggleDelete,
}: PropertyPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectedId = selected?.id;
  const selectedField =
    selected?.kind === 'field' ? form.fields[selected.id] : undefined;
  const selectedGroup =
    selected?.kind === 'group'
      ? form.canvas.find(
          (node) => node.kind === 'group' && node.id === selected.id,
        )
      : undefined;
  const headerType =
    selected?.kind === 'group'
      ? '分组'
      : selectedField
        ? selectedField.type === 'system'
          ? systemFieldTypeLabel(selectedField.systemKey)
          : FIELD_TYPE_LABELS[selectedField.type]
        : '字段属性';
  const headerName =
    selectedGroup && selectedGroup.kind === 'group'
      ? selectedGroup.name
      : selectedField?.name;
  const headerTitle = headerName ? `${headerType} · ${headerName}` : headerType;

  const fieldColumn =
    selectedField && selectedField.binding.kind === 'column'
      ? selectedField.binding
      : undefined;
  const columnReady =
    !!fieldColumn?.column && fieldColumn.columnStatus === 'ready';

  let headerMeta: ReactNode = null;
  if (selected?.kind === 'group' && selectedId) {
    headerMeta = (
      <Typography.Text
        copyable={{ text: selectedId }}
        type="secondary"
        style={{ display: 'block', marginTop: 2, fontSize: 12 }}
      >
        ID：{selectedId}
      </Typography.Text>
    );
  } else if (selectedField) {
    const metaText = fieldColumn
      ? columnReady
        ? `列名：${fieldColumn.column}`
        : fieldColumn.columnStatus === 'failed'
          ? '列名：建列失败'
          : '列名：保存草稿后生成'
      : selectedField.binding.kind === 'none'
        ? '列名：不落主表列'
        : '列名：系统字段';
    headerMeta = (
      <Tooltip title={`字段 ID：${selectedField.id}`}>
        {columnReady && fieldColumn ? (
          <Typography.Text
            copyable={{ text: fieldColumn.column }}
            type="secondary"
            style={{ display: 'block', marginTop: 2, fontSize: 12 }}
          >
            {metaText}
          </Typography.Text>
        ) : (
          <Typography.Text
            type="secondary"
            style={{ display: 'block', marginTop: 2, fontSize: 12 }}
          >
            {metaText}
          </Typography.Text>
        )}
      </Tooltip>
    );
  }

  // 切换字段时回到面板顶部（F-14）。
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedId]);

  let content: ReactNode = (
    <div style={{ color: 'rgba(0,0,0,0.35)', fontSize: 13 }}>
      选中画布中的分组或字段后在此配置
    </div>
  );

  if (selected?.kind === 'group') {
    const group = form.canvas.find(
      (node) => node.kind === 'group' && node.id === selected.id,
    );
    if (group && group.kind === 'group') {
      const trimmed = group.name.trim();
      const localError =
        trimmed.length === 0
          ? '请输入分组名称'
          : trimmed.length > GROUP_NAME_MAX
            ? `分组名称最多 ${GROUP_NAME_MAX} 个字符`
            : undefined;
      content = (
        <div>
          {issueMessage ? (
            <div
              style={{
                ...ERROR_STYLE,
                marginTop: 0,
                marginBottom: 10,
                lineHeight: '18px',
              }}
            >
              校验未通过：{issueMessage}
            </div>
          ) : null}
          <label htmlFor="lc-group-name-input" style={LABEL_STYLE}>
            <span style={{ color: '#ff4d4f', marginInlineEnd: 4 }}>*</span>
            分组名称
          </label>
          <Input
            id="lc-group-name-input"
            value={group.name}
            maxLength={GROUP_NAME_MAX + 10}
            placeholder="请输入分组名称"
            onChange={(event) => onRenameGroup(group.id, event.target.value)}
          />
          {localError ? <div style={ERROR_STYLE}>{localError}</div> : null}
          <div
            style={{
              marginTop: 16,
              color: 'rgba(0,0,0,0.45)',
              fontSize: 12,
            }}
          >
            分组内字段：{group.fieldIds.length} 个
          </div>
          <Tooltip title="只有空分组可以移除">
            <Button
              danger
              type="text"
              size="small"
              icon={<DeleteOutlined />}
              aria-label="删除分组"
              style={{ marginTop: 4, paddingInline: 0 }}
              onClick={() => onRemoveGroup(group.id)}
            >
              删除分组
            </Button>
          </Tooltip>
        </div>
      );
    }
  } else if (selected?.kind === 'field') {
    const field = form.fields[selected.id];
    if (field) {
      const systemField =
        field.type === 'system'
          ? SYSTEM_FIELDS.find((item) => item.key === field.systemKey)
          : undefined;
      content = (
        <div>
          {field.type === 'system' ? (
            <div
              style={{
                marginBottom: 10,
                padding: 8,
                background: '#fafafa',
                borderRadius: 6,
                color: 'rgba(0,0,0,0.55)',
                fontSize: 12,
                lineHeight: '20px',
              }}
            >
              绑定 {systemField?.label ?? field.systemKey}
              ，原字段、类型及绑定只读
            </div>
          ) : null}
          {issueMessage ? (
            <div
              style={{
                marginBottom: 10,
                padding: '6px 8px',
                background: '#fff1f0',
                border: '1px solid #ffccc7',
                borderRadius: 6,
                color: '#cf1322',
                fontSize: 12,
                lineHeight: '18px',
              }}
            >
              校验未通过：{issueMessage}
            </div>
          ) : null}
          {field.pendingDelete ? (
            <div
              style={{
                marginTop: 12,
                padding: 8,
                background: '#fff1f0',
                border: '1px solid #ffccc7',
                borderRadius: 6,
                color: 'rgba(0,0,0,0.65)',
                fontSize: 13,
                lineHeight: '20px',
              }}
            >
              该字段已标记删除，发布后清除
              <Tooltip title="撤销删除，恢复该字段">
                <Button
                  type="link"
                  size="small"
                  icon={<UndoOutlined />}
                  aria-label={`撤销删除：${field.name}`}
                  onClick={() => onToggleDelete(field.id)}
                >
                  撤销删除
                </Button>
              </Tooltip>
            </div>
          ) : (
            <FieldProperties
              key={field.id}
              field={field}
              form={form}
              snapshot={snapshot}
              onUpdateField={onUpdateField}
            />
          )}
        </div>
      );
    }
  }

  return (
    <Card
      styles={{
        body: {
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        },
      }}
      style={{ height: '100%' }}
    >
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 3,
          padding: '14px 14px 10px',
          background: '#fff',
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            title={headerTitle}
            style={{
              fontSize: 15,
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            {headerTitle}
          </span>
          {overlay ? (
            <Tag style={{ marginInlineStart: 0 }} color="default">
              覆盖层
            </Tag>
          ) : null}
          {onClose ? (
            <Tooltip title="关闭属性面板">
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                aria-label="关闭属性面板"
                style={{ marginInlineStart: 'auto' }}
                onClick={onClose}
              />
            </Tooltip>
          ) : null}
        </div>
        {headerMeta}
      </div>
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          padding: '12px 14px 16px',
          background: '#f7f8fa',
        }}
      >
        {content}
      </div>
    </Card>
  );
}
