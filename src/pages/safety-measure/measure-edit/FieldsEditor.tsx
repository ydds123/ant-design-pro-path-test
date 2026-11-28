import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Input, Select, Typography } from 'antd';
import { useRef } from 'react';
import { options } from './data';
import styles from './editor.module.css';
import { textType } from './fieldRows';

type Field = { name: string; type: string; value: string };

export default function FieldsEditor({
  value,
  onChange,
  disabled,
}: {
  value: Field[];
  onChange: (next: Field[]) => void;
  disabled?: boolean;
}) {
  const keys = useRef<string[]>([]);
  while (keys.current.length < value.length)
    keys.current.push(crypto.randomUUID());
  const update = (index: number, changed: Partial<Field>) =>
    onChange(
      value.map((field, position) =>
        index === position ? { ...field, ...changed } : field,
      ),
    );
  return (
    <div>
      {value.length ? (
        value.map((field, index) => (
          <div className={styles.field} key={keys.current[index]}>
            <Input
              aria-label={`字段 ${index + 1} 名称`}
              placeholder="字段名称"
              value={field.name}
              disabled={disabled}
              onChange={(event) => update(index, { name: event.target.value })}
            />
            <Select
              aria-label={`字段 ${index + 1} 类型`}
              value={field.type === textType ? textType : undefined}
              placeholder="请选择字段类型"
              options={options([textType])}
              disabled={disabled}
              onChange={(type) => update(index, { type })}
            />
            <Input
              aria-label={`字段 ${index + 1} 默认值`}
              placeholder="默认值"
              value={field.value}
              disabled={disabled}
              onChange={(event) => update(index, { value: event.target.value })}
            />
            <Button
              aria-label={`删除字段 ${index + 1}`}
              type="text"
              icon={<DeleteOutlined />}
              disabled={disabled}
              onClick={() => {
                keys.current.splice(index, 1);
                onChange(value.filter((_, i) => i !== index));
              }}
            />
          </div>
        ))
      ) : (
        <div className={styles.quiet}>
          <Typography.Text type="secondary">暂无数据</Typography.Text>
        </div>
      )}
      <Button
        size="small"
        type="link"
        disabled={disabled}
        icon={<PlusOutlined />}
        onClick={() =>
          onChange([...value, { name: '', type: textType, value: '' }])
        }
      >
        添加字段
      </Button>
    </div>
  );
}
