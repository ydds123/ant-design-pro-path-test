import { Button, Select } from 'antd';
import { useState } from 'react';
import { availableRoles, stopped, unlimited } from './data';

export default function RoleSelect({
  value,
  onChange,
  disabled,
  label,
  inactive = false,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  label: string;
  inactive?: boolean;
}) {
  const [search, setSearch] = useState('');
  const choices = [unlimited, ...availableRoles].map((role) => ({
    label: role,
    value: role,
    disabled:
      (role === unlimited
        ? value.some((r) => r !== unlimited)
        : value.includes(unlimited)) ||
      (role === '制定人' && inactive),
  }));
  if (value.includes(stopped))
    choices.push({ label: stopped, value: stopped, disabled: true });
  return (
    <div>
      <Select
        aria-label={label}
        mode="multiple"
        allowClear
        value={value}
        disabled={disabled}
        onChange={onChange}
        placeholder="请选择"
        style={{ width: '100%' }}
        options={choices}
        showSearch={{ optionFilterProp: 'label', onSearch: setSearch }}
        notFoundContent={search ? '没有符合搜索条件的选项。' : '暂无可选项。'}
      />
      {value.includes(stopped) && (
        <Button
          type="link"
          size="small"
          disabled={disabled}
          onClick={() => onChange(value.filter((role) => role !== stopped))}
        >
          移除失效角色
        </Button>
      )}
    </div>
  );
}
