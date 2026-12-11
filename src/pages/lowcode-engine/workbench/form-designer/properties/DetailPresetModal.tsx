import { DeleteOutlined } from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Modal,
  Select,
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
  onChange(value: unknown): void;
}

function CellEditor({
  column,
  value,
  optionSources,
  onChange,
}: CellEditorProps) {
  switch (column.type) {
    case 'textarea':
      return (
        <Input.TextArea
          autoSize={{ minRows: 1, maxRows: 4 }}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <InputNumber
          style={{ width: '100%' }}
          value={typeof value === 'number' ? value : null}
          onChange={(next) => onChange(next ?? null)}
        />
      );
    case 'date':
      return (
        <DatePicker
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

  const sourcesReq = useServiceRequest<OptionSource[]>(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );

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

  const tableColumns: TableProps<EditableRow>['columns'] = [
    ...columns.map((column) => ({
      title: column.name,
      key: column.id,
      width: 200,
      render: (_value: unknown, row: EditableRow) => (
        <CellEditor
          column={column}
          value={row.cells[column.id]}
          optionSources={sourcesReq.data ?? []}
          onChange={(value) => updateCell(row.key, column.id, value)}
        />
      ),
    })),
    {
      title: '操作',
      key: 'ops',
      width: 80,
      render: (_value: unknown, row: EditableRow) => (
        <Tooltip title="删除">
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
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
      width={900}
      title="内容配置"
      okText="确定"
      cancelText="取消"
      onOk={() => onConfirm(rows.map((row) => row.cells))}
      onCancel={onCancel}
    >
      <Table<EditableRow>
        size="small"
        rowKey="key"
        pagination={false}
        columns={tableColumns}
        dataSource={rows}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: ' ' }}
      />
      <Button
        type="dashed"
        block
        style={{ marginTop: 12 }}
        onClick={() => {
          setRows((previous) => [
            ...previous,
            { key: createRowKey(), cells: {} },
          ]);
        }}
      >
        新增行
      </Button>
    </Modal>
  );
}
