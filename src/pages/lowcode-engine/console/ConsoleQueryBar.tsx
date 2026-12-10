import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input, Select } from 'antd';
import type { ConsoleQuery } from '../engine/serviceContract';

/** 查询区控件的表单值；「全部」用 all 表示。 */
export interface ConsoleQueryFormValues {
  name: string;
  editable: NonNullable<ConsoleQuery['editable']>;
  terminals: NonNullable<ConsoleQuery['terminals']>;
}

export const DEFAULT_QUERY: ConsoleQueryFormValues = {
  name: '',
  editable: 'all',
  terminals: 'all',
};

const EDITABLE_OPTIONS: Array<{
  value: ConsoleQueryFormValues['editable'];
  label: string;
}> = [
  { value: 'all', label: '全部' },
  { value: 'editable', label: '可编辑' },
  { value: 'readonly', label: '不可编辑' },
];

const TERMINALS_OPTIONS: Array<{
  value: ConsoleQueryFormValues['terminals'];
  label: string;
}> = [
  { value: 'all', label: '全部' },
  { value: 'web', label: 'Web' },
  { value: 'web+app', label: 'Web＋APP' },
];

export interface ConsoleQueryBarProps {
  values: ConsoleQueryFormValues;
  onChange: (values: ConsoleQueryFormValues) => void;
  onSearch: () => void;
  onReset: () => void;
}

/** 控制台查询区（PRD 3.1「进入与查询」）：一行内联控件，点搜索才生效。 */
export default function ConsoleQueryBar({
  values,
  onChange,
  onSearch,
  onReset,
}: ConsoleQueryBarProps) {
  const update = (patch: Partial<ConsoleQueryFormValues>) => {
    onChange({ ...values, ...patch });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 16,
        marginBottom: 16,
      }}
    >
      <label
        htmlFor="console-menu-name"
        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
      >
        <span>菜单名称</span>
        <Input
          id="console-menu-name"
          style={{ width: 220 }}
          placeholder="请输入菜单名称"
          allowClear
          value={values.name}
          onChange={(event) => update({ name: event.target.value })}
        />
      </label>
      <label
        htmlFor="console-editable"
        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
      >
        <span>功能类型</span>
        <Select<ConsoleQueryFormValues['editable']>
          id="console-editable"
          style={{ width: 160 }}
          value={values.editable}
          options={EDITABLE_OPTIONS}
          onChange={(value) => update({ editable: value })}
        />
      </label>
      <label
        htmlFor="console-terminals"
        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
      >
        <span>支持端</span>
        <Select<ConsoleQueryFormValues['terminals']>
          id="console-terminals"
          style={{ width: 160 }}
          value={values.terminals}
          options={TERMINALS_OPTIONS}
          onChange={(value) => update({ terminals: value })}
        />
      </label>
      <div
        style={{
          marginInlineStart: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
          搜索
        </Button>
        <Button htmlType="button" icon={<ReloadOutlined />} onClick={onReset}>
          重置
        </Button>
      </div>
    </form>
  );
}
