import { HolderOutlined } from '@ant-design/icons';
import { Button, Switch } from 'antd';
import { useRef, useState } from 'react';
import type { LedgerOpKey, ListConfig, OpSwitch } from '../../engine/types';
import { useWorkbench } from '../WorkbenchContext';
import BatchFieldsModal from './BatchFieldsModal';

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
  /** 仅「表单批量操作」行提供：打开分端字段配置弹窗。 */
  onConfigure?(): void;
}

function OpGroup({ title, items, onChange, onConfigure }: OpGroupProps) {
  const dragIndex = useRef<number | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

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
              setDraggingKey(item.key);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', item.key);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              if (overKey !== item.key) {
                setOverKey(item.key);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              const from = dragIndex.current;
              dragIndex.current = null;
              setDraggingKey(null);
              setOverKey(null);
              if (from !== null) {
                move(from, index);
              }
            }}
            onDragEnd={() => {
              dragIndex.current = null;
              setDraggingKey(null);
              setOverKey(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
              opacity: draggingKey === item.key ? 0.55 : 1,
              background:
                overKey === item.key && draggingKey !== item.key
                  ? '#e6f4ff'
                  : undefined,
            }}
          >
            <button
              type="button"
              className="lc-focusable"
              aria-label={`拖动排序：${item.label}，按上下方向键调整顺序`}
              title="拖动排序，或聚焦后按上下方向键调整顺序"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                padding: 0,
                border: 'none',
                background: 'transparent',
                color: '#595959',
                cursor: 'move',
                borderRadius: 4,
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  move(index, Math.max(0, index - 1));
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  move(index, Math.min(items.length - 1, index + 1));
                }
              }}
            >
              <HolderOutlined aria-hidden />
            </button>
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.key === 'batchEdit' ? (
              <Button
                type="link"
                size="small"
                aria-label={`配置${item.label}字段`}
                style={{ padding: 0 }}
                disabled={!item.enabled}
                onClick={onConfigure}
              >
                配置
              </Button>
            ) : null}
            <Switch
              aria-label={`${item.label}开关`}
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
  const { snapshot } = useWorkbench();
  const [batchConfigOpen, setBatchConfigOpen] = useState(false);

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
        onConfigure={() => setBatchConfigOpen(true)}
      />
      <OpGroup title="行操作" items={rowItems(list)} onChange={setRow} />
      <BatchFieldsModal
        open={batchConfigOpen}
        form={snapshot.form}
        list={list}
        supportApp={snapshot.menu.supportApp}
        onCancel={() => setBatchConfigOpen(false)}
        onOk={(batchWhitelist) => {
          setBatchConfigOpen(false);
          onChange({ ...list, batchWhitelist });
        }}
      />
    </div>
  );
}
