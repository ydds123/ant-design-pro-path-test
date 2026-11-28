import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Select, Table } from 'antd';
import { options } from './data';
import {
  type ConfigField,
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
        scroll={{ x: 750 }}
        columns={[
          {
            title: '字段名称',
            width: 170,
            render: (_, f, i) => (
              <div>
                <Input
                  aria-label={`第${i + 1}行字段名称`}
                  placeholder="字段名称"
                  value={f.name}
                  disabled={disabled}
                  onChange={(e) => change(f.id, { name: e.target.value })}
                />
                {f.type !== signatureType && (
                  <Input
                    aria-label={`第${i + 1}行默认值`}
                    placeholder={f.type === textType ? '文本内容' : '默认值'}
                    value={f.value}
                    disabled={disabled}
                    style={{ marginTop: 4 }}
                    onChange={(e) => change(f.id, { value: e.target.value })}
                  />
                )}
              </div>
            ),
          },
          {
            title: '字段类型',
            width: 122,
            render: (_, f, i) => (
              <Select
                aria-label={`第${i + 1}行字段类型`}
                value={f.type}
                disabled={disabled}
                style={{ width: '100%' }}
                options={options(
                  batch
                    ? [signatureType, textType]
                    : [signatureType, textType, '单选器'],
                ).map((o) => ({
                  ...o,
                  disabled: lastSigner(f) && o.value !== signatureType,
                }))}
                onChange={(type) =>
                  change(f.id, {
                    type,
                    roles: [],
                    value: '',
                    required: type === signatureType,
                  })
                }
              />
            ),
          },
          {
            title: '是否编辑',
            align: 'center',
            width: 82,
            render: (_, f, i) => (
              <Checkbox
                aria-label={`第${i + 1}行是否编辑`}
                disabled={disabled}
                checked={f.editable}
                onChange={(e) => change(f.id, { editable: e.target.checked })}
              />
            ),
          },
          {
            title: '是否必填',
            align: 'center',
            width: 82,
            render: (_, f, i) => (
              <Checkbox
                aria-label={`第${i + 1}行是否必填`}
                checked={f.type === signatureType || f.required}
                disabled={disabled || f.type === signatureType}
                onChange={(e) => change(f.id, { required: e.target.checked })}
              />
            ),
          },
          {
            title: '关联角色',
            width: 230,
            render: (_, f, i) =>
              f.type === signatureType ? (
                <RoleSelect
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
