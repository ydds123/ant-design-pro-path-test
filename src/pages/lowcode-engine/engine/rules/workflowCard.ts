/**
 * 审批列表 APP 卡片模型（v2.4）：标题取台账配置的卡片标题列，
 * 字段取 APP 端列配置前 4 列（排除主标题与状态列），无配置时回退默认字段。
 * 纯函数，不依赖 React 与 DOM，Web 台账审批列表与 APP 审批卡片、待办集中页共用。
 */

import { DASH, fmtDateTime } from '../../shared/format';
import type { StatusTagInfo } from '../../shared/workflow/status';
import type { WorkflowDocRow } from '../serviceContract';
import type { ConfigSnapshot, FieldRef, LedgerRecord } from '../types';
import { appCardColumns } from './appCard';
import type { DisplayCtx } from './fieldDisplay';
import { formatFieldValue, formatSystemValue } from './fieldDisplay';
import { fieldName, isColumnSourceValid, refKey } from './listColumns';

export interface WorkflowCardField {
  key: string;
  label: string;
  value: string;
  /** 状态列用 StatusTag 渲染时的字典项信息 */
  status?: StatusTagInfo | null;
}

export interface WorkflowCardModel {
  title: string;
  fields: WorkflowCardField[];
}

export interface WorkflowCardInput {
  row: WorkflowDocRow;
  snapshot: ConfigSnapshot | null;
  record: LedgerRecord | null;
  ctx: DisplayCtx | null;
}

function columnText(
  record: LedgerRecord,
  ref: FieldRef,
  snapshot: ConfigSnapshot,
  ctx: DisplayCtx,
): string {
  if (ref.kind === 'system') {
    return formatSystemValue(ref.key, record, ctx);
  }
  const field = snapshot.form.fields[ref.fieldId];
  return field ? formatFieldValue(field, record.values[field.id], ctx) : DASH;
}

function fallbackFields(row: WorkflowDocRow): WorkflowCardField[] {
  return [
    { key: 'code', label: '单据编号', value: row.code ?? DASH },
    { key: 'initiator', label: '发起人', value: row.initiatorName || DASH },
    { key: 'dept', label: '所属部门', value: row.deptName || DASH },
    { key: 'updatedAt', label: '更新时间', value: fmtDateTime(row.updatedAt) },
  ];
}

function statusInfoOf(row: WorkflowDocRow): StatusTagInfo | null {
  return row.status
    ? { label: row.status.label, color: row.status.color }
    : null;
}

/** 没有完整记录值时，尽量用文档行里已有的值回显配置列。 */
function columnValueFromRow(
  column: ConfigSnapshot['list']['columns'][number],
  row: WorkflowDocRow,
  snapshot: ConfigSnapshot | null,
  ctx: DisplayCtx | null,
): WorkflowCardField {
  const key = refKey(column.ref);
  const label = snapshot ? fieldName(column.ref, snapshot.form) : key;
  if (column.ref.kind === 'system' && column.ref.key === 'status') {
    return {
      key,
      label,
      value: row.status?.label ?? DASH,
      status: statusInfoOf(row),
    };
  }
  if (column.ref.kind === 'system') {
    if (column.ref.key === 'taskNodeName') {
      return { key, label, value: row.currentNodeName ?? DASH };
    }
    if (column.ref.key === 'updateTime') {
      return { key, label, value: fmtDateTime(row.updatedAt) };
    }
    if (column.ref.key === 'createTime') {
      return {
        key,
        label,
        value: row.startedAt ? fmtDateTime(row.startedAt) : DASH,
      };
    }
    return { key, label, value: DASH };
  }
  const fieldId = column.ref.fieldId;
  if (snapshot) {
    const { document } = snapshot.workflow;
    if (document.titleFieldId === fieldId) {
      return { key, label, value: row.title || DASH };
    }
    if (document.codeFieldId === fieldId) {
      return { key, label, value: row.code ?? DASH };
    }
    if (document.deptFieldId === fieldId) {
      return { key, label, value: row.deptName || DASH };
    }
  }
  void ctx;
  return { key, label, value: DASH };
}

function cardFields(input: WorkflowCardInput): WorkflowCardField[] {
  const { row, snapshot, record, ctx } = input;
  if (!snapshot) {
    return fallbackFields(row);
  }
  const columns = snapshot.list.columns
    .filter(
      (column) =>
        column.appStyle !== 'hidden' &&
        column.appStyle !== 'title' &&
        !(column.ref.kind === 'system' && column.ref.key === 'status') &&
        isColumnSourceValid(column.ref, snapshot.form),
    )
    .slice(0, 4);
  if (columns.length === 0) {
    return fallbackFields(row);
  }
  return columns.map((column) => {
    const key = refKey(column.ref);
    const label = fieldName(column.ref, snapshot.form);
    if (!record || !ctx) {
      return columnValueFromRow(column, row, snapshot, ctx);
    }
    try {
      if (column.ref.kind === 'system') {
        return {
          key,
          label,
          value: formatSystemValue(column.ref.key, record, ctx) || DASH,
        };
      }
      const field = snapshot.form.fields[column.ref.fieldId];
      if (!field) {
        return { key, label, value: DASH };
      }
      return {
        key,
        label,
        value: formatFieldValue(field, record.values[field.id], ctx) || DASH,
      };
    } catch {
      return columnValueFromRow(column, row, snapshot, ctx);
    }
  });
}

function cardTitle(input: WorkflowCardInput): string {
  const { row, snapshot, record, ctx } = input;
  if (snapshot && record && ctx) {
    const titleColumn = appCardColumns(snapshot.list, snapshot.form).title;
    if (titleColumn) {
      try {
        const text = columnText(record, titleColumn.ref, snapshot, ctx);
        if (text && text !== DASH) {
          return text;
        }
      } catch {
        // 显示失败时回退到文档行标题。
      }
    }
  }
  if (row.title && row.title.trim().length > 0) {
    return row.title;
  }
  if (snapshot?.menu.name) {
    return snapshot.menu.name;
  }
  return DASH;
}

/** 审批卡片展示模型：配置的卡片标题 + APP 字段列表。 */
export function buildWorkflowCardModel(
  input: WorkflowCardInput,
): WorkflowCardModel {
  return {
    title: cardTitle(input),
    fields: cardFields(input),
  };
}
