import {
  Alert,
  App,
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  type TableProps,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import React, { useEffect, useState } from 'react';
import { validateDetailRows } from '../../engine/rules/detailTable';
import { validOptionItems } from '../../engine/rules/formValues';
import { ledgerService } from '../../engine/service';
import type {
  BatchResultItem,
  ServiceError,
} from '../../engine/serviceContract';
import { nowStr } from '../../engine/time';
import type {
  CustomTableField,
  DetailColumn,
  DetailRow,
  ID,
  OptionRef,
  OptionSource,
  Terminal,
} from '../../engine/types';
import { DASH } from '../format';
import { useServiceRequest } from '../useServiceRequest';

/** APP 详情页内容区的 DOM id：APP 明细抽屉用它作为 getContainer（PRD 4.2）。 */
export const APP_PHONE_CONTENT_ID = 'lowcode-app-phone-content';

export interface DetailTableDrawerProps {
  open: boolean;
  field: CustomTableField;
  recordId: ID;
  /** 由调用方按当前端（Web/APP）的 allowedOps 判断后传入（PRD 4.2、5.6）。 */
  allowEdit: boolean;
  /** 运行端，默认 web；app 时抽屉渲染在手机外框内容区内。 */
  terminal?: Terminal;
  onClose(): void;
  /** 主记录已删除：详情页用它返回列表（PRD 5.6 异常）。 */
  onMasterDeleted?(): void;
  onSaved?(rows: DetailRow[]): void;
}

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
          aria-label={column.name}
          aria-invalid={hasError ? true : undefined}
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
          aria-label={column.name}
          aria-invalid={hasError ? true : undefined}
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
          aria-label={column.name}
          aria-invalid={hasError ? true : undefined}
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
          aria-label={column.name}
          aria-invalid={hasError ? true : undefined}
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
          aria-label={column.name}
          aria-invalid={hasError ? true : undefined}
          value={typeof value === 'string' ? value : ''}
          placeholder={`请输入${column.name}`}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

const BATCH_ROW_ID = '__batch__';
const NO_COLUMN_HINT = '请选择要批量修改的字段';
const NO_VALUE_HINT = '没有可提交的修改';

type DetailBatchStep = 'select' | 'confirm' | 'result';

interface DetailBatchModalProps {
  open: boolean;
  recordId: ID;
  fieldId: ID;
  columns: DetailColumn[];
  /** 当前明细行，用于确认框与结果里按行标识对象。 */
  rows: DetailRow[];
  rowIds: ID[];
  optionSources: OptionSource[];
  terminal: Terminal;
  onCancel(): void;
  onDone(): void;
}

/** 明细批改的对象标识：第 N 行 + 首列内容（R-21）。 */
function rowLabel(
  rowId: ID,
  rows: DetailRow[],
  columns: DetailColumn[],
): string {
  const index = rows.findIndex((row) => row.id === rowId);
  if (index < 0) {
    return rowId.startsWith('tmp-') ? '新行' : `行 ${rowId}`;
  }
  const first = columns.find((column) => !column.removed);
  const cell = first ? rows[index].cells[first.id] : undefined;
  const text = first ? formatCell(first, cell) : DASH;
  return text === DASH ? `第 ${index + 1} 行` : `第 ${index + 1} 行（${text}）`;
}

/** 明细批改（PRD 5.7）：选可批改列 → 填值 → 确认 → 逐行结果与重试。 */
function DetailBatchModal({
  open,
  recordId,
  fieldId,
  columns,
  rows,
  rowIds,
  optionSources,
  terminal,
  onCancel,
  onDone,
}: DetailBatchModalProps) {
  const { token } = theme.useToken();
  const [step, setStep] = useState<DetailBatchStep>('select');
  const [checked, setChecked] = useState<Set<ID>>(new Set());
  const [values, setValues] = useState<Record<ID, unknown>>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [hint, setHint] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [submitValues, setSubmitValues] = useState<Record<ID, unknown>>({});
  const [results, setResults] = useState<BatchResultItem[]>([]);

  const batchColumns = columns.filter(
    (column) =>
      column.batchEditable &&
      !column.removed &&
      (terminal !== 'app' || column.editable),
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setStep('select');
    setChecked(new Set());
    setValues({});
    setErrors({});
    setHint(undefined);
    setSubmitting(false);
    setSubmitValues({});
    setResults([]);
  }, [open]);

  const toggle = (columnId: ID, next: boolean) => {
    setChecked((previous) => {
      const copy = new Set(previous);
      if (next) {
        copy.add(columnId);
      } else {
        copy.delete(columnId);
      }
      return copy;
    });
  };

  const changeValue = (columnId: ID, value: unknown) => {
    setValues((previous) => ({ ...previous, [columnId]: value }));
    setErrors((previous) => {
      if (!previous[columnId]) {
        return previous;
      }
      const next = { ...previous };
      delete next[columnId];
      return next;
    });
  };

  const handleNext = () => {
    const chosen = batchColumns.filter((column) => checked.has(column.id));
    if (chosen.length === 0) {
      setHint(NO_COLUMN_HINT);
      return;
    }
    const filled: Record<ID, unknown> = {};
    for (const column of chosen) {
      const value = values[column.id];
      if (!isEmptyValue(value)) {
        filled[column.id] = value;
      }
    }
    if (Object.keys(filled).length === 0) {
      setHint(NO_VALUE_HINT);
      return;
    }
    // 只校验实际填写的列；必填不适用（空即不提交）。
    const checkColumns = batchColumns.map((column) => ({
      ...column,
      required: false,
    }));
    const found = validateDetailRows(
      checkColumns,
      [{ id: BATCH_ROW_ID, cells: filled }],
      optionSources,
    );
    const nextErrors: Record<ID, string> = {};
    for (const [key, message] of Object.entries(found)) {
      nextErrors[key.slice(key.indexOf(':') + 1)] = message;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setHint(undefined);
      return;
    }
    setSubmitValues(filled);
    setHint(undefined);
    setStep('confirm');
  };

  const mergeResults = (targetIds: ID[], items: BatchResultItem[]) => {
    setResults((previous) => {
      const map = new Map(previous.map((item) => [item.targetId, item]));
      for (const item of items) {
        map.set(item.targetId, item);
      }
      const ordered: BatchResultItem[] = [];
      for (const rowId of rowIds) {
        const item = map.get(rowId);
        if (item) {
          ordered.push(item);
        }
      }
      return ordered;
    });
  };

  const submit = async (targetIds: ID[]) => {
    if (submitting || targetIds.length === 0) {
      return;
    }
    setSubmitting(true);
    try {
      const items = await ledgerService.batchUpdateDetailRows({
        recordId,
        fieldId,
        rowIds: targetIds,
        cells: submitValues,
        terminal,
      });
      mergeResults(targetIds, items);
    } catch (failure) {
      const error = failure as ServiceError;
      mergeResults(
        targetIds,
        targetIds.map((targetId) => ({
          targetId,
          ok: false,
          message: error.message,
        })),
      );
    } finally {
      setSubmitting(false);
      setStep('result');
    }
  };

  const handleClose = () => {
    if (submitting) {
      return;
    }
    if (step === 'result') {
      onDone();
      return;
    }
    onCancel();
  };

  const successCount = results.filter((item) => item.ok).length;
  const failedItems = results.filter((item) => !item.ok);
  const failCount = failedItems.length;

  const footerFor = () => {
    if (step === 'select') {
      return (
        <Space>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" onClick={handleNext}>
            下一步
          </Button>
        </Space>
      );
    }
    if (step === 'confirm') {
      return (
        <Space>
          <Button disabled={submitting} onClick={() => setStep('select')}>
            返回修改
          </Button>
          <Button
            type="primary"
            loading={submitting}
            onClick={() => void submit(rowIds)}
          >
            {submitting ? '处理中…' : '确认提交'}
          </Button>
        </Space>
      );
    }
    return (
      <Space>
        {failCount > 0 ? (
          <Button
            loading={submitting}
            onClick={() =>
              void submit(failedItems.map((item) => item.targetId))
            }
          >
            {submitting ? '处理中…' : '重试失败项'}
          </Button>
        ) : null}
        <Button type="primary" disabled={submitting} onClick={onDone}>
          完成
        </Button>
      </Space>
    );
  };

  return (
    <Modal
      open={open}
      width={640}
      title="批量修改"
      onCancel={handleClose}
      mask={{ closable: false }}
      footer={footerFor()}
    >
      {step === 'select' ? (
        <div>
          {hint ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              title={hint}
            />
          ) : null}
          {batchColumns.map((column) => {
            const selected = checked.has(column.id);
            const error = errors[column.id];
            return (
              <div
                key={column.id}
                style={{
                  padding: '12px 0',
                  borderBottom: `1px solid ${token.colorBorderSecondary}`,
                }}
              >
                <Checkbox
                  checked={selected}
                  onChange={(event) => toggle(column.id, event.target.checked)}
                >
                  {column.name}
                </Checkbox>
                {selected ? (
                  <div style={{ marginTop: 8 }}>
                    <CellEditor
                      column={column}
                      value={values[column.id]}
                      optionSources={optionSources}
                      hasError={Boolean(error)}
                      onChange={(value) => changeValue(column.id, value)}
                    />
                    {error ? (
                      <div
                        role="alert"
                        style={{
                          color: token.colorError,
                          fontSize: 12,
                          marginTop: 4,
                        }}
                      >
                        {error}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {step === 'confirm' ? (
        <div>
          <div style={{ marginBottom: 12, fontSize: 14 }}>
            {`将修改 ${rowIds.length} 行明细的以下列`}
          </div>
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {batchColumns
              .filter((column) => submitValues[column.id] !== undefined)
              .map((column) => (
                <li key={column.id} style={{ marginBottom: 4 }}>
                  {`${column.name}：${formatCell(
                    column,
                    submitValues[column.id],
                  )}`}
                </li>
              ))}
          </ul>
          {/* 按行列出所选对象（PRD 5.7、R-21）。 */}
          <div style={{ marginTop: 16, fontSize: 13 }}>
            所选行：
            <ul style={{ margin: '4px 0 0', paddingInlineStart: 20 }}>
              {rowIds.map((rowId) => (
                <li key={rowId} style={{ marginBottom: 2 }}>
                  {rowLabel(rowId, rows, columns)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {step === 'result' ? (
        <div>
          <div style={{ marginBottom: 12, fontSize: 14 }}>
            {`已成功 ${successCount} 项，失败 ${failCount} 项`}
          </div>
          {failedItems.map((item) => (
            <div
              key={item.targetId}
              style={{ color: token.colorError, fontSize: 13, marginBottom: 4 }}
            >
              {`${rowLabel(item.targetId, rows, columns)}：${item.message ?? ''}`}
            </div>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}

/** 自定义表格明细抽屉（PRD 5.6）：进入、重载、删行、保存与未保存提示。 */
export default function DetailTableDrawer({
  open,
  field,
  recordId,
  allowEdit,
  terminal = 'web',
  onClose,
  onMasterDeleted,
  onSaved,
}: DetailTableDrawerProps) {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const [rows, setRows] = useState<DetailRow[]>([]);
  const [baseline, setBaseline] = useState('[]');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<ID[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);

  const isApp = terminal === 'app';
  // APP 端打开抽屉前先把外框内容区滚到顶部，抽屉才能完整覆盖手机屏幕。
  useEffect(() => {
    if (!open || !isApp) {
      return;
    }
    document
      .getElementById(APP_PHONE_CONTENT_ID)
      ?.scrollIntoView?.({ block: 'start' });
  }, [open, isApp]);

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
    setSelectedRowIds([]);
  }, [open, rowsReq.data]);

  const visibleColumns = field.columns.filter((column) => !column.removed);
  const batchColumns = visibleColumns.filter(
    (column) => column.batchEditable && (!isApp || column.editable),
  );
  const hasBatch = allowEdit && batchColumns.length > 0;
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

  const openBatchEdit = () => {
    if (selectedRowIds.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setBatchOpen(true);
  };

  const tableColumns: TableProps<DetailRow>['columns'] = visibleColumns.map(
    (column) => ({
      title: column.name,
      key: column.id,
      width: 200,
      render: (_value: unknown, row: DetailRow) => {
        const errorKey = `${row.id}:${column.id}`;
        const error = errors[errorKey];
        const editable = allowEdit && column.editable;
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
              <div
                style={{ color: token.colorError, fontSize: 12, marginTop: 4 }}
              >
                {error}
              </div>
            ) : null}
          </div>
        );
      },
    }),
  );

  if (allowEdit) {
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
            // 删除后同步清理选择集，避免批改已删行（R-24）。
            setSelectedRowIds((previous) =>
              previous.filter((rowId) => rowId !== row.id),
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
    <Modal
      open={open}
      width="min(1080px, 92vw)"
      getContainer={
        isApp
          ? () => document.getElementById(APP_PHONE_CONTENT_ID) ?? document.body
          : undefined
      }
      title={`${field.name}明细`}
      onCancel={requestClose}
      mask={{ closable: false }}
      closable={!saving}
      keyboard={!saving}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Space>
            {allowEdit ? (
              <Button
                // 加载中或失败时表体不可编辑，新增的行看不见或会被覆盖（R-23）。
                disabled={loading || failed}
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
            ) : null}
            {hasBatch ? (
              <Button disabled={loading || failed} onClick={openBatchEdit}>
                批量修改
              </Button>
            ) : null}
          </Space>
          <Space>
            <Button onClick={requestClose} disabled={saving}>
              取消
            </Button>
            {allowEdit ? (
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
            rowSelection={
              hasBatch
                ? {
                    selectedRowKeys: selectedRowIds,
                    onChange: (keys) =>
                      setSelectedRowIds(keys.map((key) => String(key))),
                    getCheckboxProps: (row) => ({
                      disabled: row.id.startsWith('tmp-'),
                    }),
                  }
                : undefined
            }
            scroll={{ x: 'max-content' }}
          />
        )
      ) : null}
      {!loading && !failed && sourcesReq.error ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 8 }}
          title="选项来源加载失败，选择器候选暂不可用"
          action={
            <Button size="small" onClick={sourcesReq.reload}>
              重新加载
            </Button>
          }
        />
      ) : null}
      <DetailBatchModal
        open={batchOpen}
        recordId={recordId}
        fieldId={field.id}
        columns={field.columns}
        rows={rows}
        rowIds={selectedRowIds}
        optionSources={sourcesReq.data ?? []}
        terminal={terminal}
        onCancel={() => setBatchOpen(false)}
        onDone={() => {
          setBatchOpen(false);
          setSelectedRowIds([]);
          rowsReq.reload();
        }}
      />
    </Modal>
  );
}
