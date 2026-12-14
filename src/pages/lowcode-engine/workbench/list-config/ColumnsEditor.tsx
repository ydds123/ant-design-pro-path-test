import { HolderOutlined, PlusOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import {
  Alert,
  App,
  Button,
  Checkbox,
  InputNumber,
  Select,
  Table,
  Tooltip,
} from 'antd';
import { useRef, useState } from 'react';
import {
  applyColumnSelection,
  fieldName,
  isColumnSourceValid,
  LIST_COLUMN_MAX,
  refKey,
} from '../../engine/rules/listColumns';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { FormConfig, ListColumn, ListConfig } from '../../engine/types';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import AddFieldModal from './AddFieldModal';

const WIDTH_MESSAGE = '请输入 80 至 600 之间的整数列宽';
const SOURCE_INVALID_MESSAGE = '该字段已不可用，请删除或更换展示列';
const APP_TITLE_MESSAGE = '请选择一个可展示的字段作为 APP 主标题';
const FILTER_UNSUPPORTED = '该字段类型不支持筛选';
const APP_TITLE_OCCUPIED = '已有主标题，请先把原主标题改为副标题或不展示';

interface ColumnRow {
  key: string;
  index: number;
  column: ListColumn;
}

interface ColumnsEditorProps {
  list: ListConfig;
  form: FormConfig;
  supportApp: boolean;
  issues: ValidationIssue[];
  onChange(next: ListConfig): void;
}

function toWidth(value: number | string | null): number {
  if (typeof value === 'number') {
    return value;
  }
  if (value === null || value === '') {
    return Number.NaN;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? Number.NaN : parsed;
}

function hasAppTitle(list: ListConfig, form: FormConfig): boolean {
  return list.columns.some(
    (column) =>
      column.appStyle === 'title' &&
      !(column.ref.kind === 'system' && column.ref.key === 'version') &&
      isColumnSourceValid(column.ref, form),
  );
}

/** 「数据与列表」页签上半部分：列与显示（PRD 3.4）。 */
export default function ColumnsEditor({
  list,
  form,
  supportApp,
  issues,
  onChange,
}: ColumnsEditorProps) {
  const { message } = App.useApp();
  const [addOpen, setAddOpen] = useState(false);
  const dragIndex = useRef<number | null>(null);

  const updateColumn = (index: number, patch: Partial<ListColumn>) => {
    onChange({
      ...list,
      columns: list.columns.map((column, current) =>
        current === index ? { ...column, ...patch } : column,
      ),
    });
  };

  const removeColumn = (index: number) => {
    onChange({
      ...list,
      columns: list.columns.filter((_, current) => current !== index),
    });
  };

  const moveColumn = (from: number, to: number) => {
    if (from === to) {
      return;
    }
    const columns = [...list.columns];
    const [moved] = columns.splice(from, 1);
    columns.splice(to, 0, moved);
    onChange({ ...list, columns });
  };

  const rows: ColumnRow[] = list.columns.map((column, index) => ({
    key: refKey(column.ref),
    index,
    column,
  }));

  const appTitleMissing = supportApp && !hasAppTitle(list, form);

  const tableColumns: TableColumnsType<ColumnRow> = [
    {
      key: 'handle',
      width: 44,
      title: '',
      render: () => (
        <HolderOutlined style={{ color: '#bfbfbf', cursor: 'move' }} />
      ),
    },
    {
      key: 'field',
      title: '显示字段',
      render: (_, row) => {
        const valid = isColumnSourceValid(row.column.ref, form);
        return (
          <div>
            <div style={valid ? undefined : { color: '#ff4d4f' }}>
              {fieldName(row.column.ref, form)}
            </div>
            {valid ? null : (
              <div style={{ color: '#ff4d4f', fontSize: 12 }}>
                {SOURCE_INVALID_MESSAGE}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'width',
      title: '列宽（px）',
      width: 160,
      render: (_, row) => {
        const { width } = row.column;
        const widthInvalid =
          !Number.isInteger(width) || width < 80 || width > 600;
        const widthIssue = issues.some(
          (issue) =>
            issue.target === `column:${row.key}` &&
            issue.message === WIDTH_MESSAGE,
        );
        return (
          <div>
            <InputNumber
              style={{ width: 96 }}
              step={1}
              value={Number.isFinite(width) ? width : undefined}
              onChange={(value) => {
                updateColumn(row.index, { width: toWidth(value) });
              }}
            />
            {widthInvalid || widthIssue ? (
              <div style={{ color: '#ff4d4f', fontSize: 12 }}>
                {WIDTH_MESSAGE}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'filterable',
      title: '是否筛选',
      width: 96,
      render: (_, row) => {
        const unsupported = filterSpecOf(row.column.ref, form).kind === 'none';
        const checkbox = (
          <Checkbox
            checked={row.column.filterable}
            disabled={unsupported}
            onChange={(event) => {
              updateColumn(row.index, { filterable: event.target.checked });
            }}
          />
        );
        return (
          <Tooltip title={unsupported ? FILTER_UNSUPPORTED : undefined}>
            <span>{checkbox}</span>
          </Tooltip>
        );
      },
    },
  ];

  if (supportApp) {
    tableColumns.push({
      key: 'appStyle',
      width: 170,
      title: (
        <div>
          <div>APP 列表样式</div>
          {appTitleMissing ? (
            <div style={{ color: '#faad14', fontSize: 12, fontWeight: 400 }}>
              {APP_TITLE_MESSAGE}
            </div>
          ) : null}
        </div>
      ),
      render: (_, row) => {
        const isVersion =
          row.column.ref.kind === 'system' && row.column.ref.key === 'version';
        const hasOtherTitle = list.columns.some(
          (column) =>
            refKey(column.ref) !== row.key &&
            column.appStyle === 'title' &&
            !(column.ref.kind === 'system' && column.ref.key === 'version') &&
            isColumnSourceValid(column.ref, form),
        );
        const select = (
          <Select
            style={{ width: 120 }}
            value={row.column.appStyle}
            options={[
              {
                value: 'title',
                label: '主标题',
                disabled: isVersion || hasOtherTitle,
              },
              { value: 'subtitle', label: '副标题' },
              { value: 'hidden', label: '不展示', disabled: isVersion },
            ]}
            onChange={(value: 'title' | 'subtitle' | 'hidden') => {
              updateColumn(row.index, { appStyle: value });
            }}
          />
        );
        if (!hasOtherTitle) {
          return select;
        }
        return <Tooltip title={APP_TITLE_OCCUPIED}>{select}</Tooltip>;
      },
    });
  }

  tableColumns.push({
    key: 'ops',
    title: '操作',
    width: 80,
    render: (_, row) => (
      <Button
        type="link"
        size="small"
        danger
        style={{ padding: 0 }}
        onClick={() => removeColumn(row.index)}
      >
        删除
      </Button>
    ),
  });

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600 }}>列与显示</span>
        <span style={{ color: '#8c8c8c' }}>
          已勾选 {list.columns.length}/{LIST_COLUMN_MAX}
        </span>
      </div>
      {list.columns.length > LIST_COLUMN_MAX ? (
        <Alert
          type="warning"
          showIcon
          title={`当前已有 ${list.columns.length} 列，超过 30 列上限，请删减后再发布`}
          style={{ marginBottom: 8 }}
        />
      ) : null}
      <Table<ColumnRow>
        rowKey="key"
        size="small"
        pagination={false}
        dataSource={rows}
        columns={tableColumns}
        onRow={(row, index) => ({
          draggable: true,
          onDragStart: (event) => {
            dragIndex.current = index ?? null;
            event.dataTransfer.setData('text/plain', row.key);
          },
          onDragOver: (event) => {
            event.preventDefault();
          },
          onDrop: (event) => {
            event.preventDefault();
            const from = dragIndex.current;
            dragIndex.current = null;
            if (from !== null && index !== undefined) {
              moveColumn(from, index);
            }
          },
        })}
      />
      <div style={{ marginTop: 8 }}>
        <Button
          type="link"
          icon={<PlusOutlined />}
          style={{ padding: 0 }}
          onClick={() => setAddOpen(true)}
        >
          添加字段
        </Button>
      </div>
      <AddFieldModal
        open={addOpen}
        form={form}
        selected={list.columns.map((column) => column.ref)}
        onCancel={() => setAddOpen(false)}
        onOk={(selected) => {
          setAddOpen(false);
          try {
            onChange(applyColumnSelection(list, selected, form));
          } catch {
            message.warning(
              `最多可添加 ${LIST_COLUMN_MAX} 列，请先取消一个已选字段`,
            );
          }
        }}
      />
    </div>
  );
}
