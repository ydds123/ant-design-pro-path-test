import {
  DeleteOutlined,
  HolderOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Button, Input, Select, Table } from 'antd';
import { useState } from 'react';
import {
  type ApplicabilityOption,
  applicabilityOptions,
  defaultSignerApplicability,
} from '../applicability';
import { options } from './data';
import styles from './editor.module.css';
import {
  type ConfigField,
  fieldApplicability,
  fieldTypes,
  newField,
  signatureType,
  textType,
} from './fieldRows';
import RoleSelect from './RoleSelect';

export default function FieldTable({
  value,
  onChange,
  disabled = false,
  batch = false,
  inactive = false,
}: {
  value: ConfigField[];
  onChange: (next: ConfigField[]) => void;
  disabled?: boolean;
  batch?: boolean;
  inactive?: boolean;
}) {
  const [dragged, setDragged] = useState<string>();
  const [over, setOver] = useState<string>();
  const canReorder = !disabled && value.length > 1;
  function moveField(from: number, to: number) {
    if (!canReorder || from < 0 || to < 0 || to >= value.length || to === from)
      return;
    const next = [...value];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  }
  function endDrag() {
    setDragged(undefined);
    setOver(undefined);
  }
  const signatureCount = value.filter((f) => f.type === signatureType).length;
  const lastSigner = (f: ConfigField) =>
    !batch && f.type === signatureType && signatureCount === 1;
  const change = (id: string, patch: Partial<ConfigField>) =>
    onChange(value.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  return (
    <>
      <Table<ConfigField>
        size="small"
        bordered
        rowKey="id"
        pagination={false}
        dataSource={value}
        scroll={{ x: 930 }}
        rowClassName={(f) =>
          over === f.id && dragged !== f.id ? styles.dropTarget : ''
        }
        onRow={(f, i) => ({
          onDragOver: (event) => {
            if (!dragged || !canReorder) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setOver(f.id);
          },
          onDrop: (event) => {
            if (!dragged || !canReorder || i === undefined) return;
            event.preventDefault();
            moveField(
              value.findIndex((field) => field.id === dragged),
              i,
            );
            endDrag();
          },
        })}
        columns={[
          {
            title: '字段名称',
            width: 170,
            render: (_, f, i) => (
              <div className={styles.fieldName}>
                <Button
                  type="text"
                  size="small"
                  className={styles.dragHandle}
                  icon={<HolderOutlined />}
                  disabled={!canReorder}
                  draggable={canReorder}
                  aria-label={`移动第${i + 1}行：${f.name || '未命名字段'}`}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  title="拖动排序，或使用上下方向键"
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', f.id);
                    setDragged(f.id);
                  }}
                  onDragEnd={endDrag}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
                      return;
                    event.preventDefault();
                    const handle = event.currentTarget;
                    moveField(i, event.key === 'ArrowUp' ? i - 1 : i + 1);
                    requestAnimationFrame(() => handle.focus());
                  }}
                />
                <Input
                  aria-label={`第${i + 1}行字段名称`}
                  placeholder="字段名称"
                  value={f.name}
                  disabled={disabled}
                  onChange={(e) => change(f.id, { name: e.target.value })}
                />
              </div>
            ),
          },
          {
            title: '字段类型',
            width: 122,
            render: (_, f, i) => (
              <Select
                aria-label={`第${i + 1}行字段类型`}
                value={fieldTypes.includes(f.type) ? f.type : undefined}
                placeholder="请选择字段类型"
                disabled={disabled}
                style={{ width: '100%' }}
                options={options(fieldTypes).map((o) => ({
                  ...o,
                  disabled: lastSigner(f) && o.value !== signatureType,
                }))}
                onChange={(type) =>
                  change(f.id, {
                    type,
                    roles: [],
                    editable:
                      type !== textType && (f.type === textType || f.editable),
                    required: type === signatureType,
                    applicabilityOptions:
                      type === signatureType
                        ? defaultSignerApplicability(f.name)
                        : undefined,
                  })
                }
              />
            ),
          },
          {
            title: '适用范围',
            width: 176,
            render: (_, f, i) =>
              f.type === signatureType ? (
                <Select<ApplicabilityOption[]>
                  aria-label={`第${i + 1}行适用范围`}
                  mode="multiple"
                  value={fieldApplicability(f)}
                  options={applicabilityOptions.map((option) => ({
                    label: option,
                    value: option,
                  }))}
                  placeholder="请选择适用范围"
                  status={fieldApplicability(f).length ? undefined : 'error'}
                  disabled={disabled}
                  style={{ width: '100%' }}
                  onChange={(selected) =>
                    change(f.id, { applicabilityOptions: selected })
                  }
                />
              ) : (
                '—'
              ),
          },
          {
            title: '关联角色',
            width: 230,
            render: (_, f, i) =>
              f.type === signatureType ? (
                <RoleSelect
                  showMemberCounts
                  value={f.roles}
                  disabled={disabled}
                  inactive={inactive}
                  label={`第${i + 1}行签字资格`}
                  onChange={(roles) => change(f.id, { roles })}
                />
              ) : (
                '—'
              ),
          },
          {
            title: '默认值',
            width: 170,
            render: (_, f, i) =>
              f.type === signatureType ? (
                '—'
              ) : (
                <Input
                  aria-label={`第${i + 1}行默认值`}
                  placeholder="请输入默认值"
                  disabled={disabled}
                  value={f.value}
                  onChange={(e) => change(f.id, { value: e.target.value })}
                />
              ),
          },
          {
            title: '操作',
            width: 60,
            render: (_, f, i) => (
              <Button
                type="text"
                aria-label={`删除第${i + 1}行`}
                title={lastSigner(f) ? '须保留一个人员签字字段' : '删除'}
                icon={<DeleteOutlined />}
                disabled={disabled || lastSigner(f)}
                onClick={() => onChange(value.filter((row) => row.id !== f.id))}
              />
            ),
          },
        ]}
      />
      <Button
        type="dashed"
        icon={<PlusOutlined />}
        disabled={disabled}
        style={{ marginTop: 8 }}
        onClick={() => onChange([...value, newField()])}
      >
        新增一行
      </Button>
    </>
  );
}
