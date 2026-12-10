import {
  Alert,
  App,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Table,
  type TableProps,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { validOptionItems } from '../../engine/rules/formValues';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import { nowStr } from '../../engine/time';
import type {
  CustomTableField,
  DetailColumn,
  DetailRow,
  ID,
  OptionRef,
  OptionSource,
} from '../../engine/types';
import { DASH } from '../format';
import { useServiceRequest } from '../useServiceRequest';

export interface DetailTableDrawerProps {
  open: boolean;
  field: CustomTableField;
  recordId: ID;
  canEdit: boolean;
  onClose(): void;
  /** 主记录已删除：详情页用它返回列表（PRD 5.6 异常）。 */
  onMasterDeleted?(): void;
  onSaved?(rows: DetailRow[]): void;
}

const HINT_COLOR = 'rgba(0,0,0,0.45)';

let tempSequence = 0;

function tempRowId(): string {
  tempSequence += 1;
  return `tmp-${tempSequence}-${Date.now().toString(36)}`;
}

function isEmptyValue(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim().length === 0)
  );
}

function isOptionRef(value: unknown): value is OptionRef {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'label' in value &&
    'id' in value
  );
}

function formatCell(column: DetailColumn, value: unknown): string {
  if (isEmptyValue(value)) {
    return DASH;
  }
  if (column.type === 'select') {
    return isOptionRef(value) ? value.label : DASH;
  }
  return String(value);
}

interface CellEditorProps {
  column: DetailColumn;
  value: unknown;
  optionSources: OptionSource[];
  hasError: boolean;
  onChange(value: unknown): void;
}

function CellEditor({
  column,
  value,
  optionSources,
  hasError,
  onChange,
}: CellEditorProps) {
  switch (column.type) {
    case 'textarea':
      return (
        <Input.TextArea
          autoSize={{ minRows: 1, maxRows: 4 }}
          status={hasError ? 'error' : undefined}
          value={typeof value === 'string' ? value : ''}
          placeholder={`请输入${column.name}`}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <InputNumber
          style={{ width: '100%' }}
          status={hasError ? 'error' : undefined}
          value={typeof value === 'number' ? value : null}
          placeholder={`请输入${column.name}`}
          onChange={(next) => onChange(next ?? null)}
        />
      );
    case 'date':
      return (
        <DatePicker
          style={{ width: '100%' }}
          status={hasError ? 'error' : undefined}
          value={typeof value === 'string' && value ? dayjs(value) : null}
          placeholder={`请选择${column.name}`}
          onChange={(next) => onChange(next ? next.format('YYYY-MM-DD') : null)}
        />
      );
    case 'select': {
      const source = optionSources.find((item) => item.id === column.sourceId);
      const items = source ? validOptionItems(source) : [];
      const selected = isOptionRef(value) ? value.id : undefined;
      return (
        <Select
          style={{ width: '100%' }}
          status={hasError ? 'error' : undefined}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          placeholder={`请选择${column.name}`}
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
            if (!item || !source) {
              return;
            }
            onChange({ sourceId: source.id, id: item.id, label: item.label });
          }}
        />
      );
    }
    default:
      return (
        <Input
          status={hasError ? 'error' : undefined}
          value={typeof value === 'string' ? value : ''}
          placeholder={`请输入${column.name}`}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

/** 自定义表格明细抽屉（PRD 5.6）：进入、重载、删行、保存与未保存提示。 */
export default function DetailTableDrawer({
  open,
  field,
  recordId,
  canEdit,
  onClose,
  onMasterDeleted,
  onSaved,
}: DetailTableDrawerProps) {
  const { message, modal } = App.useApp();
  const [rows, setRows] = useState<DetailRow[]>([]);
  const [baseline, setBaseline] = useState('[]');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const sourcesReq = useServiceRequest<OptionSource[]>(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );
  const rowsReq = useServiceRequest<DetailRow[]>(
    () =>
      open
        ? ledgerService.listDetailRows(recordId, field.id)
        : Promise.resolve([]),
    [open, recordId, field.id],
  );

  useEffect(() => {
    if (!open || !rowsReq.data) {
      return;
    }
    setRows(rowsReq.data);
    setBaseline(JSON.stringify(rowsReq.data));
    setErrors({});
  }, [open, rowsReq.data]);

  const visibleColumns = field.columns.filter((column) => !column.removed);
  const dirty = JSON.stringify(rows) !== baseline;

  const updateCell = (rowId: ID, columnId: ID, value: unknown) => {
    setRows((previous) =>
      previous.map((row) =>
        row.id === rowId
          ? { ...row, cells: { ...row.cells, [columnId]: value } }
          : row,
      ),
    );
  };

  const requestClose = () => {
    if (saving) {
      return;
    }
    if (!dirty) {
      onClose();
      return;
    }
    modal.confirm({
      title: '明细尚未保存，是否放弃本次修改？',
      okText: '放弃',
      cancelText: '继续编辑',
      okButtonProps: { danger: true },
      onOk: () => {
        onClose();
      },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await ledgerService.saveDetailRows({
        recordId,
        fieldId: field.id,
        rows,
      });
      setRows(saved);
      setBaseline(JSON.stringify(saved));
      setErrors({});
      message.success('明细已保存');
      onSaved?.(saved);
      rowsReq.reload();
    } catch (failure) {
      const error = failure as ServiceError;
      if (error.code === 'VALIDATION') {
        const next: Record<string, string> = {};
        for (const issue of error.issues) {
          next[issue.target] = issue.message;
        }
        setErrors(next);
        message.error(error.message);
      } else if (error.code === 'NOT_FOUND') {
        message.error(error.message);
        onClose();
        onMasterDeleted?.();
      } else if (error.code === 'FORBIDDEN') {
        message.error(error.message);
      } else {
        message.error(error.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const tableColumns: TableProps<DetailRow>['columns'] = visibleColumns.map(
    (column) => ({
      title: column.name,
      key: column.id,
      width: 200,
      render: (_value: unknown, row: DetailRow) => {
        const errorKey = `${row.id}:${column.id}`;
        const error = errors[errorKey];
        const editable = canEdit && column.editable;
        return (
          <div>
            {editable ? (
              <CellEditor
                column={column}
                value={row.cells[column.id]}
                optionSources={sourcesReq.data ?? []}
                hasError={Boolean(error)}
                onChange={(value) => updateCell(row.id, column.id, value)}
              />
            ) : (
              <span>{formatCell(column, row.cells[column.id])}</span>
            )}
            {error ? (
              <div style={{ color: '#ff4d4f', fontSize: 12, marginTop: 4 }}>
                {error}
              </div>
            ) : null}
          </div>
        );
      },
    }),
  );

  if (canEdit) {
    tableColumns.push({
      title: '操作',
      key: 'ops',
      width: 90,
      render: (_value: unknown, row: DetailRow) => (
        <Popconfirm
          title="确定删除该明细行？删除后无法恢复。"
          okText="确定"
          cancelText="取消"
          onConfirm={() => {
            setRows((previous) =>
              previous.filter((item) => item.id !== row.id),
            );
          }}
        >
          <Button type="link" size="small" danger>
            删除
          </Button>
        </Popconfirm>
      ),
    });
  }

  const loading = rowsReq.loading && !rowsReq.data;
  const failed = Boolean(rowsReq.error);

  return (
    <Drawer
      open={open}
      size={900}
      title={`${field.name}明细`}
      onClose={requestClose}
      mask={{ closable: false }}
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {canEdit ? (
            <Button
              onClick={() => {
                setRows((previous) => [
                  ...previous,
                  {
                    id: tempRowId(),
                    recordId,
                    fieldId: field.id,
                    cells: {},
                    order: previous.length,
                    deleted: false,
                    updatedAt: nowStr(),
                  },
                ]);
              }}
            >
              新增行
            </Button>
          ) : (
            <span />
          )}
          <Space>
            <Button onClick={requestClose} disabled={saving}>
              取消
            </Button>
            {canEdit ? (
              <Button
                type="primary"
                loading={saving}
                onClick={handleSave}
                disabled={loading || failed}
              >
                {saving ? '保存中…' : '保存'}
              </Button>
            ) : null}
          </Space>
        </div>
      }
    >
      {loading ? (
        <div style={{ padding: '32px 0', textAlign: 'center' }}>
          正在加载明细…
        </div>
      ) : null}
      {!loading && failed ? (
        <Alert
          type="error"
          showIcon
          title="明细加载失败，请重新加载"
          action={
            <Button size="small" onClick={rowsReq.reload}>
              重新加载
            </Button>
          }
        />
      ) : null}
      {!loading && !failed ? (
        rows.length === 0 ? (
          <Empty description="暂无明细" style={{ padding: '40px 0' }} />
        ) : (
          <Table<DetailRow>
            size="small"
            rowKey="id"
            pagination={false}
            columns={tableColumns}
            dataSource={rows}
            scroll={{ x: 'max-content' }}
          />
        )
      ) : null}
      {!loading && !failed && sourcesReq.error ? (
        <div style={{ color: HINT_COLOR, fontSize: 12, marginTop: 8 }}>
          选项来源加载失败，选择器候选暂不可用
        </div>
      ) : null}
    </Drawer>
  );
}
