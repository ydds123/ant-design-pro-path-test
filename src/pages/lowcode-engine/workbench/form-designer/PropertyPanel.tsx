import { Card, Input, Tag, Typography } from 'antd';
import type { ReactNode } from 'react';
import { SYSTEM_FIELDS, type SystemFieldMeta } from '../../engine/constants';
import { GROUP_NAME_MAX } from '../../engine/rules/draftValidation.form';
import { FIELD_TYPE_LABELS } from '../../engine/rules/fieldFactory';
import type { ConfigSnapshot, FormConfig, ID } from '../../engine/types';
import FieldProperties, { type FieldMutator } from './properties';

export interface PropertyPanelProps {
  form: FormConfig;
  snapshot: ConfigSnapshot;
  selected: { kind: 'group' | 'field'; id: ID } | null;
  /** 保存校验命中当前选中对象时的错误文案（分组名称使用）。 */
  issueMessage?: string;
  onRenameGroup: (groupId: ID, name: string) => void;
  onUpdateField: (fieldId: ID, mutator: FieldMutator) => void;
}

const ERROR_STYLE = { color: '#ff4d4f', fontSize: 12, marginTop: 4 };
const LABEL_STYLE = {
  fontSize: 13,
  color: 'rgba(0,0,0,0.65)',
  marginBottom: 6,
};

/** 系统默认字段的类型描述（PRD 3.3「字段类型与组件」表）。 */
const SYSTEM_TYPE_LABELS: Record<SystemFieldMeta['widget'], string> = {
  text: '单行文本',
  datetime: '日期时间',
  dept: '部门选择器',
  user: '人员选择器',
  version: '版本标签',
};

interface PanelTitleProps {
  /** 分组用「分组」Tag 打头；字段用字段名打头、Tag 在后。 */
  tagFirst?: boolean;
  tag: string;
  name: string;
  id: ID;
}

/**
 * 属性面板标题：只有一行「名称 + 类型 Tag」和一行可复制的 ID，
 * 不再重复显示类型与 ID（R1-A 第 2 条）。
 */
function PanelTitle({ tagFirst = false, tag, name, id }: PanelTitleProps) {
  const tagNode = (
    <Tag color="blue" style={{ marginInlineEnd: 0, flex: '0 0 auto' }}>
      {tag}
    </Tag>
  );
  const nameNode = (
    <span
      title={name}
      style={{
        fontSize: 14,
        fontWeight: 600,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        minWidth: 0,
      }}
    >
      {name}
    </span>
  );
  return (
    <div style={{ marginBottom: 12 }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}
      >
        {tagFirst ? (
          <>
            {tagNode}
            {nameNode}
          </>
        ) : (
          <>
            {nameNode}
            {tagNode}
          </>
        )}
      </div>
      <Typography.Text
        copyable={{ text: id }}
        style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}
      >
        ID：{id}
      </Typography.Text>
    </div>
  );
}

/** 右栏属性面板外壳：分组名称编辑与字段属性（PRD 3.3）。 */
export default function PropertyPanel({
  form,
  snapshot,
  selected,
  issueMessage,
  onRenameGroup,
  onUpdateField,
}: PropertyPanelProps) {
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
          <PanelTitle tagFirst tag="分组" name={group.name} id={group.id} />
          <div style={LABEL_STYLE}>
            <span style={{ color: '#ff4d4f', marginInlineEnd: 4 }}>*</span>
            分组名称
          </div>
          <Input
            value={group.name}
            maxLength={GROUP_NAME_MAX + 10}
            placeholder="请输入分组名称"
            onChange={(event) => onRenameGroup(group.id, event.target.value)}
          />
          {localError ? <div style={ERROR_STYLE}>{localError}</div> : null}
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
      const typeLabel =
        field.type === 'system'
          ? `系统默认字段 · ${SYSTEM_TYPE_LABELS[systemField?.widget ?? 'text']}`
          : FIELD_TYPE_LABELS[field.type];
      content = (
        <div>
          <PanelTitle tag={typeLabel} name={field.name} id={field.id} />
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
          {field.pendingDelete ? (
            <div
              style={{
                marginTop: 12,
                color: 'rgba(0,0,0,0.45)',
                fontSize: 13,
                lineHeight: '20px',
              }}
            >
              该字段已标记删除，发布后清除。撤销删除后可继续编辑
            </div>
          ) : (
            <FieldProperties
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
        },
      }}
      style={{ height: '100%' }}
    >
      <div style={{ padding: '14px 14px 10px', fontSize: 15, fontWeight: 600 }}>
        字段属性
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '4px 14px 14px' }}>
        {content}
        {selected?.kind === 'group' && issueMessage ? (
          <div style={{ ...ERROR_STYLE, marginTop: 12 }}>{issueMessage}</div>
        ) : null}
      </div>
    </Card>
  );
}
