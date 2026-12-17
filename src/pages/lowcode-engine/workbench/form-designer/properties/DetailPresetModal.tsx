import { DeleteOutlined } from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  type TableProps,
  Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { validOptionItems } from '../../../engine/rules/formValues';
import { ledgerService } from '../../../engine/service';
import type {
  DetailColumn,
  ID,
  OptionRef,
  OptionSource,
} from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';

export interface DetailPresetModalProps {
  open: boolean;
  /** 未移除的表头列，按列序。 */
  columns: DetailColumn[];
  presetRows: Array<Record<ID, unknown>>;
  onCancel(): void;
  onConfirm(rows: Array<Record<ID, unknown>>): void;
}

interface EditableRow {
  key: string;
  cells: Record<ID, unknown>;
}

let rowSequence = 0;

function createRowKey(): string {
  rowSequence += 1;
  return `preset-row-${rowSequence}`;
}

interface CellEditorProps {
  column: DetailColumn;
  value: unknown;
  optionSources: OptionSource[];
  /** 列多于 6 列时用 small 尺寸，避免横向滚动（R1-A 第 5 条）。 */
  dense: boolean;
  /** 新增行后聚焦第一格（F-27）。 */
  autoFocus?: boolean;
  onChange(value: unknown): void;
}

function CellEditor({
  column,
  value,
  optionSources,
  dense,
  autoFocus = false,
  onChange,
}: CellEditorProps) {
  const size = dense ? 'small' : undefined;
  switch (column.type) {
    case 'textarea':
      return (
        <Input.TextArea
          size={size}
          autoFocus={autoFocus}
          autoSize={{ minRows: 1, maxRows: 4 }}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <InputNumber
          size={size}
          autoFocus={autoFocus}
          style={{ width: '100%' }}
          value={typeof value === 'number' ? value : null}
          onChange={(next) => onChange(next ?? null)}
        />
      );
    case 'date':
      return (
        <DatePicker
          size={size}
          autoFocus={autoFocus}
          style={{ width: '100%' }}
          value={typeof value === 'string' && value ? dayjs(value) : null}
          onChange={(next) => onChange(next ? next.format('YYYY-MM-DD') : null)}
        />
      );
    case 'select': {
      const source = optionSources.find((item) => item.id === column.sourceId);
      const items = source ? validOptionItems(source) : [];
      if (items.length === 0) {
        return (
          <Select
            size={size}
            autoFocus={autoFocus}
            style={{ width: '100%' }}
            disabled
            placeholder="暂无可选项"
            options={[]}
          />
        );
      }
      const selected =
        typeof value === 'object' &&
        value !== null &&
        'id' in value &&
        typeof value.id === 'string'
          ? value.id
          : undefined;
      return (
        <Select
          size={size}
          autoFocus={autoFocus}
          style={{ width: '100%' }}
          allowClear
          placeholder="请选择"
          value={selected}
          options={items.map((item) => ({
            label: item.label,
            value: item.id,
          }))}
          onChange={(next: ID | undefined) => {
            if (!next) {
              onChange(null);
              return;
            }
            const item = items.find((option) => option.id === next);
            if (!item) {
              return;
            }
            const ref: OptionRef = {
              sourceId: source?.id ?? '',
              id: item.id,
              label: item.label,
            };
            onChange(ref);
          }}
        />
      );
    }
    default:
      return (
        <Input
          size={size}
          autoFocus={autoFocus}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

/** 内容配置弹窗（PRD 5.6，原型 rId233）：按表头逐格维护预置行。 */
export default function DetailPresetModal({
  open,
  columns,
  presetRows,
  onCancel,
  onConfirm,
}: DetailPresetModalProps) {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [focusRowKey, setFocusRowKey] = useState<string | null>(null);

  const sourcesReq = useServiceRequest<OptionSource[]>(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );

  // 新增行后把该行滚到可视区域，并聚焦第一格（F-27）。
  useEffect(() => {
    if (!focusRowKey) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document
        .querySelector(`[data-row-key="${focusRowKey}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusRowKey]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setRows(
      presetRows.map((cells, index) => ({
        key: `preset-${index}`,
        cells: { ...cells },
      })),
    );
  }, [open, presetRows]);

  const updateCell = (rowKey: string, columnId: ID, value: unknown) => {
    setRows((previous) =>
      previous.map((row) =>
        row.key === rowKey
          ? { ...row, cells: { ...row.cells, [columnId]: value } }
          : row,
      ),
    );
  };

  const dense = columns.length > 6;
  const tableColumns: TableProps<EditableRow>['columns'] = [
    ...columns.map((column, columnIndex) => ({
      title: column.name,
      key: column.id,
      width: `${(94 / Math.max(columns.length, 1)).toFixed(2)}%`,
      render: (_value: unknown, row: EditableRow) => (
        <CellEditor
          column={column}
          value={row.cells[column.id]}
          optionSources={sourcesReq.data ?? []}
          dense={dense}
          autoFocus={row.key === focusRowKey && columnIndex === 0}
          onChange={(value) => updateCell(row.key, column.id, value)}
        />
      ),
    })),
    {
      title: '操作',
      key: 'ops',
      width: '6%',
      align: 'center',
      render: (_value: unknown, row: EditableRow) => (
        <Tooltip title="删除">
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            aria-label="删除预置行"
            onClick={() => {
              setRows((previous) =>
                previous.filter((item) => item.key !== row.key),
              );
            }}
          />
        </Tooltip>
      ),
    },
  ];

  return (
    <Modal
      open={open}
      width="min(1080px, 92vw)"
      styles={{ body: { maxHeight: '60vh', overflow: 'auto' } }}
      title="内容配置"
      okText="确定"
      cancelText="取消"
      onOk={() => onConfirm(rows.map((row) => row.cells))}
      onCancel={onCancel}
      footer={(_, { OkBtn, CancelBtn }) => (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Button
            type="dashed"
            disabled={columns.length === 0}
            onClick={() => {
              const row: EditableRow = { key: createRowKey(), cells: {} };
              setRows((previous) => [...previous, row]);
              setFocusRowKey(row.key);
            }}
          >
            新增行
          </Button>
          <Space>
            <CancelBtn />
            <OkBtn />
          </Space>
        </div>
      )}
    >
      <div
        style={{
          maxHeight: '70vh',
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        {columns.length === 0 ? (
          // 表头为空时没有可填的列，直接显示居中的空态。
          <div
            style={{
              padding: '48px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            暂无表头，请先在表头配置中添加列
          </div>
        ) : (
          <Table<EditableRow>
            size="small"
            rowKey="key"
            pagination={false}
            tableLayout="fixed"
            scroll={{ x: 'max-content', y: 360 }}
            columns={tableColumns}
            dataSource={rows}
            locale={{
              emptyText: (
                <div
                  style={{
                    padding: '24px 0',
                    textAlign: 'center',
                    color: 'rgba(0,0,0,0.45)',
                  }}
                >
                  暂无预置内容
                </div>
              ),
            }}
          />
        )}
      </div>
    </Modal>
  );
}
