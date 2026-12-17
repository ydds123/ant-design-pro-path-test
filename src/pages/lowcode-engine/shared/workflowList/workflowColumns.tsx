import { type TableColumnsType, Tag } from 'antd';
import {
  pendingOperationOf,
  pendingOperationTagLabel,
} from '../../engine/rules/workflowOperations';
import type { WorkflowDocRow } from '../../engine/serviceContract';
import type { OptionSource, WorkflowInstance } from '../../engine/types';
import { DASH, fmtDateTime } from '../format';
import StatusTag from '../workflow/StatusTag';
import { resolveRowStatus } from './statusInfo';

export interface WorkflowColumnsOptions {
  optionSources?: OptionSource[];
  workflowInstances?: WorkflowInstance[];
  /**
   * center = 集中页固定列（发起人、所属部门/区域、当前节点、流程状态、发起时间、更新时间）；
   * ledger = 台账内审批列表固定列（当前节点、流程状态、发起人、发起时间、更新时间）。
   */
  variant?: 'center' | 'ledger';
  /** 台账业务列已有 sys:status 时传 false，不重复加「流程状态」列 */
  includeStatus?: boolean;
}

function EllipsisText({ text }: { text: string }) {
  return (
    <span
      title={text}
      style={{
        display: 'block',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </span>
  );
}

/**
 * 固定流程列（当前节点、流程状态、发起人、发起时间、更新时间）。
 * 流程状态用圆点加标签（StatusTag）渲染；集中页保留所属部门/区域列。
 */
export function workflowColumns({
  optionSources = [],
  workflowInstances = [],
  variant = 'center',
  includeStatus = true,
}: WorkflowColumnsOptions): TableColumnsType<WorkflowDocRow> {
  const initiatorColumn = {
    key: 'initiatorName',
    title: '发起人',
    width: 120,
    render: (_value: unknown, row: WorkflowDocRow) => (
      <EllipsisText text={row.initiatorName} />
    ),
  };
  const deptColumn = {
    key: 'deptName',
    title: '所属部门/区域',
    width: 160,
    render: (_value: unknown, row: WorkflowDocRow) => (
      <EllipsisText text={row.deptName || DASH} />
    ),
  };
  const currentNodeColumn = {
    key: 'currentNodeName',
    title: '当前节点',
    width: 200,
    render: (_value: unknown, row: WorkflowDocRow) => {
      const pending = pendingOperationOf(
        workflowInstances,
        row.ledgerId,
        row.recordId,
      );
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            maxWidth: '100%',
          }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            <EllipsisText text={row.currentNodeName ?? DASH} />
          </span>
          {pending ? (
            <Tag
              color="processing"
              style={{ marginInlineEnd: 0, flex: '0 0 auto' }}
            >
              {pendingOperationTagLabel(pending.key)}
            </Tag>
          ) : null}
        </span>
      );
    },
  };
  const statusColumn = {
    key: 'status',
    title: '流程状态',
    width: 104,
    render: (_value: unknown, row: WorkflowDocRow) => (
      <StatusTag
        status={row.status?.optionId}
        info={resolveRowStatus(row.status, optionSources)}
      />
    ),
  };
  const startedAtColumn = {
    key: 'startedAt',
    title: '发起时间',
    width: 148,
    render: (_value: unknown, row: WorkflowDocRow) => (
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
        {row.startedAt ? fmtDateTime(row.startedAt) : DASH}
      </span>
    ),
  };
  const updatedAtColumn = {
    key: 'updatedAt',
    title: '更新时间',
    width: 148,
    render: (_value: unknown, row: WorkflowDocRow) => (
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
        {fmtDateTime(row.updatedAt)}
      </span>
    ),
  };

  if (variant === 'ledger') {
    return [
      currentNodeColumn,
      ...(includeStatus ? [statusColumn] : []),
      initiatorColumn,
      startedAtColumn,
      updatedAtColumn,
    ];
  }

  return [
    initiatorColumn,
    deptColumn,
    currentNodeColumn,
    statusColumn,
    startedAtColumn,
    updatedAtColumn,
  ];
}
