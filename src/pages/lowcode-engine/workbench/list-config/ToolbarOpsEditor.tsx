import { HolderOutlined } from '@ant-design/icons';
import { App, Button, Switch } from 'antd';
import { useRef } from 'react';
import type { LedgerOpKey, ListConfig, OpSwitch } from '../../engine/types';

const TOOLBAR_LABELS: Record<'add' | 'batchEdit', string> = {
  add: '新增',
  batchEdit: '表单批量操作',
};
const ROW_LABELS: Record<'view' | 'edit' | 'delete', string> = {
  view: '查看',
  edit: '编辑',
  delete: '删除',
};

interface OpItem {
  key: LedgerOpKey;
  label: string;
  enabled: boolean;
}

interface OpGroupProps {
  title: string;
  items: OpItem[];
  onChange(next: OpItem[]): void;
}

function OpGroup({ title, items, onChange }: OpGroupProps) {
  const { message } = App.useApp();
  const dragIndex = useRef<number | null>(null);

  const update = (index: number, enabled: boolean) => {
    onChange(
      items.map((item, current) =>
        current === index ? { ...item, enabled } : item,
      ),
    );
  };

  const move = (from: number, to: number) => {
    if (from === to) {
      return;
    }
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        {title}
      </div>
      <div style={{ background: '#fafafa', borderRadius: 6 }}>
        {items.map((item, index) => (
          <div
            key={item.key}
            draggable
            onDragStart={(event) => {
              dragIndex.current = index;
              event.dataTransfer.setData('text/plain', item.key);
            }}
            onDragOver={(event) => {
              event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              const from = dragIndex.current;
              dragIndex.current = null;
              if (from !== null) {
                move(from, index);
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
            }}
          >
            <HolderOutlined style={{ color: '#bfbfbf', cursor: 'move' }} />
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.key === 'batchEdit' && item.enabled ? (
              <Button
                type="link"
                size="small"
                style={{ padding: 0 }}
                onClick={() => message.info('批量字段配置由 T16 实现')}
              >
                配置
              </Button>
            ) : null}
            <Switch
              checked={item.enabled}
              onChange={(checked) => update(index, checked)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function toolbarItems(list: ListConfig): OpItem[] {
  const known = list.toolbarOps.map((op) => ({
    key: op.key,
    label: TOOLBAR_LABELS[op.key],
    enabled: op.enabled,
  }));
  const missing = (['add', 'batchEdit'] as const)
    .filter((key) => !known.some((item) => item.key === key))
    .map((key) => ({ key, label: TOOLBAR_LABELS[key], enabled: false }));
  return [...known, ...missing];
}

function rowItems(list: ListConfig): OpItem[] {
  const known = list.rowOps.map((op) => ({
    key: op.key,
    label: ROW_LABELS[op.key],
    enabled: op.enabled,
  }));
  const missing = (['view', 'edit', 'delete'] as const)
    .filter((key) => !known.some((item) => item.key === key))
    .map((key) => ({ key, label: ROW_LABELS[key], enabled: false }));
  return [...known, ...missing];
}

interface ToolbarOpsEditorProps {
  list: ListConfig;
  onChange(next: ListConfig): void;
}

/** 「工具栏与操作」页签（PRD 3.4）：两组开关，组内可拖动调序。 */
export default function ToolbarOpsEditor({
  list,
  onChange,
}: ToolbarOpsEditorProps) {
  const setToolbar = (next: OpItem[]) => {
    const ops: Array<OpSwitch<'add' | 'batchEdit'>> = [];
    for (const item of next) {
      if (item.key === 'add' || item.key === 'batchEdit') {
        ops.push({ key: item.key, enabled: item.enabled });
      }
    }
    onChange({ ...list, toolbarOps: ops });
  };

  const setRow = (next: OpItem[]) => {
    const ops: Array<OpSwitch<'view' | 'edit' | 'delete'>> = [];
    for (const item of next) {
      if (item.key === 'view' || item.key === 'edit' || item.key === 'delete') {
        ops.push({ key: item.key, enabled: item.enabled });
      }
    }
    onChange({ ...list, rowOps: ops });
  };

  return (
    <div>
      <OpGroup
        title="顶部工具栏"
        items={toolbarItems(list)}
        onChange={setToolbar}
      />
      <OpGroup title="行操作" items={rowItems(list)} onChange={setRow} />
    </div>
  );
}
