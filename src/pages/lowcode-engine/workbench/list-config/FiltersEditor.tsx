import {
  DeleteOutlined,
  HolderOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import { Button, Table, Tooltip, theme } from 'antd';
import { useRef, useState } from 'react';
import {
  fieldName,
  moveFilterRef,
  refKey,
  removeFilterRef,
} from '../../engine/rules/listColumns';
import type { FieldRef, FormConfig, ListConfig } from '../../engine/types';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import FilterCandidatesModal from './FilterCandidatesModal';

interface FilterRow {
  key: string;
  index: number;
  ref: FieldRef;
}

interface FiltersEditorProps {
  list: ListConfig;
  form: FormConfig;
  onChange(next: ListConfig): void;
}

/** 「数据与列表」页签：筛选项（契约 v2.5，独立于列）。 */
export default function FiltersEditor({
  list,
  form,
  onChange,
}: FiltersEditorProps) {
  const { token } = theme.useToken();
  const [addOpen, setAddOpen] = useState(false);
  const dragIndex = useRef<number | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

  const rows: FilterRow[] = list.filters.map((ref, index) => ({
    key: refKey(ref),
    index,
    ref,
  }));

  const move = (from: number, to: number) => {
    if (from === to) {
      return;
    }
    const next = moveFilterRef(list, from, to);
    if (next !== list) {
      onChange(next);
    }
  };

  const tableColumns: TableColumnsType<FilterRow> = [
    {
      key: 'handle',
      width: 44,
      title: '',
      render: (_, row) => {
        const name = fieldName(row.ref, form);
        return (
          <button
            type="button"
            className="lc-focusable"
            aria-label={`拖动排序：${name}，按上下方向键调整顺序`}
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
              color: token.colorTextSecondary,
              cursor: 'move',
              borderRadius: 4,
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                move(row.index, Math.max(0, row.index - 1));
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                move(
                  row.index,
                  Math.min(list.filters.length - 1, row.index + 1),
                );
              }
            }}
          >
            <HolderOutlined aria-hidden />
          </button>
        );
      },
    },
    {
      key: 'field',
      title: '筛选项',
      render: (_, row) => {
        const spec = filterSpecOf(row.ref, form);
        return (
          <div>
            <div>{spec.label}</div>
            {spec.kind === 'none' ? (
              <div style={{ color: token.colorError, fontSize: 12 }}>
                该字段类型不支持筛选
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'ops',
      title: '操作',
      width: 80,
      render: (_, row) => {
        const name = fieldName(row.ref, form);
        return (
          <Tooltip title="删除">
            <Button
              type="text"
              size="small"
              danger
              aria-label={`删除筛选项：${name}`}
              icon={<DeleteOutlined />}
              onClick={() => {
                onChange(removeFilterRef(list, row.key));
              }}
            />
          </Tooltip>
        );
      },
    },
  ];

  return (
    <div style={{ marginTop: 24 }}>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        筛选项
      </div>
      <Table<FilterRow>
        rowKey="key"
        size="small"
        pagination={false}
        dataSource={rows}
        columns={tableColumns}
        locale={{ emptyText: '暂无筛选项，请点击下方「新增筛选项」' }}
        onRow={(row, index) => ({
          draggable: true,
          style: {
            opacity: draggingKey === row.key ? 0.55 : 1,
            background:
              overKey === row.key && draggingKey !== row.key
                ? token.colorPrimaryBg
                : undefined,
          },
          onDragStart: (event) => {
            dragIndex.current = index ?? null;
            setDraggingKey(row.key);
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', row.key);
          },
          onDragOver: (event) => {
            event.preventDefault();
            if (overKey !== row.key) {
              setOverKey(row.key);
            }
          },
          onDrop: (event) => {
            event.preventDefault();
            const from = dragIndex.current;
            dragIndex.current = null;
            setDraggingKey(null);
            setOverKey(null);
            if (from !== null && index !== undefined) {
              move(from, index);
            }
          },
          onDragEnd: () => {
            dragIndex.current = null;
            setDraggingKey(null);
            setOverKey(null);
          },
        })}
      />
      <div style={{ marginTop: 8 }}>
        <Button
          type="dashed"
          block
          icon={<PlusOutlined />}
          onClick={() => setAddOpen(true)}
        >
          新增筛选项
        </Button>
      </div>
      <FilterCandidatesModal
        open={addOpen}
        form={form}
        selected={list.filters}
        onCancel={() => setAddOpen(false)}
        onOk={(selected) => {
          setAddOpen(false);
          onChange({
            ...list,
            filters: [
              ...list.filters,
              ...selected.filter(
                (ref) =>
                  !list.filters.some(
                    (existing) => refKey(existing) === refKey(ref),
                  ),
              ),
            ],
          });
        }}
      />
    </div>
  );
}
