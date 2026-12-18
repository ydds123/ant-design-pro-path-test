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
  theme,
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
const OPS_WIDTH_MESSAGE = '请输入 80 至 400 之间的整数列宽';
const SOURCE_INVALID_MESSAGE = '该字段已不可用，请删除或更换展示列';
const APP_TITLE_MESSAGE = '请选择一个可展示的字段作为 APP 主标题';
const APP_TITLE_OCCUPIED = '已有主标题，请先把原主标题改为副标题或不展示';
const OPS_ROW_KEY = '__rowOps';

type ColumnRow =
  | { kind: 'data'; key: string; index: number; column: ListColumn }
  | { kind: 'ops'; key: string };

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
  const { token } = theme.useToken();
  const [addOpen, setAddOpen] = useState(false);
  const dragIndex = useRef<number | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);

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

  const rows: ColumnRow[] = [
    ...list.columns.map(
      (column, index): ColumnRow => ({
        kind: 'data',
        key: refKey(column.ref),
        index,
        column,
      }),
    ),
    // 用户 12-18：操作列固定在最右，始终存在，只能调宽度。
    { kind: 'ops', key: OPS_ROW_KEY },
  ];

  const appTitleMissing = supportApp && !hasAppTitle(list, form);

  const tableColumns: TableColumnsType<ColumnRow> = [
    {
      key: 'handle',
      width: 44,
      title: '',
      render: (_, row) => {
        if (row.kind === 'ops') {
          return (
            <span
              aria-hidden
              style={{ display: 'inline-block', width: 32, height: 32 }}
            />
          );
        }
        const name = fieldName(row.column.ref, form);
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
              color: '#595959',
              cursor: 'move',
              borderRadius: 4,
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                moveColumn(row.index, Math.max(0, row.index - 1));
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                moveColumn(
                  row.index,
                  Math.min(list.columns.length - 1, row.index + 1),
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
      title: '显示字段',
      render: (_, row) => {
        if (row.kind === 'ops') {
          return <span>操作</span>;
        }
        const valid = isColumnSourceValid(row.column.ref, form);
        return (
          <div>
            <div style={valid ? undefined : { color: '#cf1322' }}>
              {fieldName(row.column.ref, form)}
            </div>
            {valid ? null : (
              <div style={{ color: '#cf1322', fontSize: 12 }}>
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
        if (row.kind === 'ops') {
          const width = list.rowOpsWidth;
          const widthInvalid =
            !Number.isInteger(width) || width < 80 || width > 400;
          return (
            <div>
              <InputNumber
                aria-label="操作 列宽"
                style={{ width: 96 }}
                step={1}
                min={80}
                max={400}
                value={Number.isFinite(width) ? width : undefined}
                onChange={(value) => {
                  onChange({ ...list, rowOpsWidth: toWidth(value) });
                }}
              />
              {widthInvalid ? (
                <div style={{ color: token.colorError, fontSize: 12 }}>
                  {OPS_WIDTH_MESSAGE}
                </div>
              ) : null}
            </div>
          );
        }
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
              aria-label={`${fieldName(row.column.ref, form)} 列宽`}
              style={{ width: 96 }}
              step={1}
              value={Number.isFinite(width) ? width : undefined}
              onChange={(value) => {
                updateColumn(row.index, { width: toWidth(value) });
              }}
            />
            {widthInvalid || widthIssue ? (
              <div style={{ color: '#cf1322', fontSize: 12 }}>
                {WIDTH_MESSAGE}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'filterable',
      title: '筛选',
      width: 88,
      align: 'center',
      render: (_, row) => {
        if (row.kind === 'ops') {
          return null;
        }
        const name = fieldName(row.column.ref, form);
        const supported = filterSpecOf(row.column.ref, form).kind !== 'none';
        const checkbox = (
          <Checkbox
            aria-label={`${name} 筛选`}
            checked={row.column.filterable}
            disabled={!supported}
            onChange={(event) =>
              updateColumn(row.index, { filterable: event.target.checked })
            }
          />
        );
        return supported ? (
          checkbox
        ) : (
          <Tooltip title="该字段类型不支持筛选">
            <span style={{ display: 'inline-block', cursor: 'not-allowed' }}>
              {checkbox}
            </span>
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
            <div style={{ color: '#ad6800', fontSize: 12, fontWeight: 400 }}>
              {APP_TITLE_MESSAGE}
            </div>
          ) : null}
        </div>
      ),
      render: (_, row) => {
        if (row.kind === 'ops') {
          return null;
        }
        const name = fieldName(row.column.ref, form);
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
            aria-label={`${name} APP 列表样式`}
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
        if (!hasOtherTitle || isVersion) {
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
    render: (_, row) => {
      if (row.kind === 'ops') {
        return (
          <span style={{ color: token.colorTextTertiary, fontSize: 12 }}>
            固定
          </span>
        );
      }
      return (
        <Button
          type="link"
          size="small"
          danger
          aria-label={`删除列：${fieldName(row.column.ref, form)}`}
          style={{ padding: '4px 0' }}
          onClick={() => removeColumn(row.index)}
        >
          删除
        </Button>
      );
    },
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
        <span
          style={{
            color: '#595959',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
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
        locale={{ emptyText: '暂无展示列，请点击下方「添加字段」' }}
        onRow={(row, index) => {
          if (row.kind === 'ops') {
            return {};
          }
          return {
            draggable: true,
            style: {
              opacity: draggingKey === row.key ? 0.55 : 1,
              background:
                overKey === row.key && draggingKey !== row.key
                  ? '#e6f4ff'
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
                moveColumn(from, index);
              }
            },
            onDragEnd: () => {
              dragIndex.current = null;
              setDraggingKey(null);
              setOverKey(null);
            },
          };
        }}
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
