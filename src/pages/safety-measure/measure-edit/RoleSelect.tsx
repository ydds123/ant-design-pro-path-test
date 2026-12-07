import { Button, Radio, Select, Space } from 'antd';
import { useState } from 'react';
import { roleMemberCount } from '../people';
import { availableRoles, stopped, unlimited } from './data';

export default function RoleSelect({
  value,
  onChange,
  disabled,
  label,
  inactive = false,
  showMemberCounts = false,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  label: string;
  inactive?: boolean;
  showMemberCounts?: boolean;
}) {
  const [explicitRoles, setExplicitRoles] = useState(false);
  const [search, setSearch] = useState('');
  const mode = value.includes(unlimited)
    ? unlimited
    : value.length || explicitRoles
      ? '指定角色'
      : undefined;
  const choices = availableRoles.map((role) => ({
    label: role,
    value: role,
    disabled: inactive && role === '制定人',
  }));
  if (value.includes(stopped)) {
    choices.push({ label: stopped, value: stopped, disabled: true });
  }
  return (
    <Space orientation="vertical" size={4} style={{ width: '100%' }}>
      <Radio.Group
        aria-label={label}
        options={['指定角色', unlimited]}
        value={mode}
        disabled={disabled}
        onChange={({ target }) => {
          const specified = target.value === '指定角色';
          setExplicitRoles(specified);
          setSearch('');
          onChange(specified ? [] : [unlimited]);
        }}
      />
      {mode === '指定角色' && (
        <Select
          aria-label={`${label}角色`}
          mode="multiple"
          allowClear
          value={value}
          disabled={disabled}
          onChange={(roles) => {
            setExplicitRoles(true);
            onChange(roles);
          }}
          placeholder="从角色管理选择"
          style={{ width: '100%' }}
          options={choices}
          labelRender={({ label: roleLabel, value: role }) => {
            if (!showMemberCounts) return roleLabel;
            const count = roleMemberCount(String(role));
            return (
              <span title={`角色成员 ${count} 人`}>
                {roleLabel} · {count} 人
              </span>
            );
          }}
          showSearch={{ optionFilterProp: 'label', onSearch: setSearch }}
          notFoundContent={search ? '没有符合搜索条件的选项。' : '暂无可选项。'}
        />
      )}
      {value.includes(stopped) && (
        <Button
          type="link"
          size="small"
          disabled={disabled}
          onClick={() => {
            setExplicitRoles(true);
            onChange(value.filter((role) => role !== stopped));
          }}
        >
          移除失效角色
        </Button>
      )}
    </Space>
  );
}
