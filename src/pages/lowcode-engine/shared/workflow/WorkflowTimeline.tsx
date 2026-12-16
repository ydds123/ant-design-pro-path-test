import type { TableColumnsType } from 'antd';
import { Alert, Button, Empty, Spin, Table, Tag } from 'antd';
import { ledgerService } from '../../engine/service';
import type { FlowRecordRow } from '../../engine/serviceContract';
import type { ID, Terminal } from '../../engine/types';
import { DASH, fmtDateTime } from '../format';
import { useServiceRequest } from '../useServiceRequest';
import StatusTag from './StatusTag';
import {
  INSTANCE_STATUS_KEY,
  NODE_PROGRESS_COLORS,
  NODE_PROGRESS_LABELS,
} from './timeline';

export interface WorkflowTimelineProps {
  ledgerId: ID;
  recordId: ID;
  /** Web / APP 共用；APP 可在手机外框内全屏展示 */
  terminal?: Terminal;
  /** 变化时重新读取（如外层操作后） */
  refreshKey?: number;
}

function attachmentsText(record: FlowRecordRow): string {
  if (record.attachments.length === 0 && record.signatures.length === 0) {
    return DASH;
  }
  const parts: string[] = [];
  if (record.attachments.length > 0) {
    parts.push(record.attachments.map((item) => item.fileName).join('、'));
  }
  if (record.signatures.length > 0) {
    parts.push(`签字 ${record.signatures.length} 份`);
  }
  return parts.join('，');
}

/**
 * 审批进度（Web 与 APP 共用）：流程节点状态 + 流转记录。
 * Q01 仅按新契约展示服务层返回的进度数据；Q04/Q05 按附图重做弹窗样式与流程图。
 */
export default function WorkflowTimeline({
  ledgerId,
  recordId,
  terminal = 'web',
  refreshKey,
}: WorkflowTimelineProps) {
  const detailReq = useServiceRequest(
    () => ledgerService.getWorkflowDetail(ledgerId, recordId, terminal),
    [ledgerId, recordId, terminal, refreshKey],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );

  const detail = detailReq.data;
  const statusSourceId = detail?.definition.statusSourceId;

  const columns: TableColumnsType<FlowRecordRow> = [
    {
      key: 'seq',
      title: '序号',
      width: 60,
      render: (_value, _row, index) => index + 1,
    },
    {
      key: 'node',
      title: '节点名称',
      width: 130,
      render: (_value, row) => row.nodeName,
    },
    {
      key: 'handler',
      title: '办理人',
      width: 100,
      render: (_value, row) => row.handlerName,
    },
    {
      key: 'action',
      title: '办理动作',
      width: 110,
      render: (_value, row) => row.actionLabel,
    },
    {
      key: 'comment',
      title: '办理意见',
      render: (_value, row) => (row.comment ? row.comment : DASH),
    },
    {
      key: 'arrivedAt',
      title: '节点抵达时间',
      width: 160,
      render: (_value, row) =>
        row.arrivedAt ? fmtDateTime(row.arrivedAt) : DASH,
    },
    {
      key: 'completedAt',
      title: '办理完成时间',
      width: 160,
      render: (_value, row) =>
        row.completedAt ? fmtDateTime(row.completedAt) : DASH,
    },
    {
      key: 'duration',
      title: '耗时',
      width: 100,
      render: (_value, row) => row.durationText ?? DASH,
    },
    {
      key: 'attachments',
      title: '附件',
      width: 140,
      render: (_value, row) => attachmentsText(row),
    },
  ];

  if (detailReq.error) {
    return (
      <Alert
        type="error"
        showIcon
        title="审批记录加载失败，请重新加载"
        description={detailReq.error.message}
        action={
          <Button size="small" onClick={detailReq.reload}>
            重新加载
          </Button>
        }
      />
    );
  }
  if (!detail) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <Spin />
        <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
          正在加载审批记录…
        </div>
      </div>
    );
  }
  if (detail.nodes.length === 0 && detail.records.length === 0) {
    return <Empty description="暂无审批记录" />;
  }

  return (
    <div data-terminal={terminal}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 12,
          paddingBottom: 8,
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 600 }}>流程节点</span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            color: 'rgba(0,0,0,0.65)',
            fontSize: 13,
          }}
        >
          {detail.instance ? (
            <>
              <span>{`提交时间：${fmtDateTime(detail.instance.startedAt)}`}</span>
              <StatusTag
                status={INSTANCE_STATUS_KEY[detail.instance.status]}
                optionSources={sourcesReq.data}
                statusSourceId={statusSourceId}
              />
            </>
          ) : (
            <span>尚未提交</span>
          )}
        </span>
      </div>

      <div style={{ marginBottom: 16 }}>
        {detail.nodes.map((item) => (
          <div
            key={item.node.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              padding: '6px 8px',
              marginBottom: 6,
              borderRadius: 6,
              background: '#fafafa',
            }}
          >
            <span style={{ fontWeight: 500 }}>{item.node.name}</span>
            <Tag color={NODE_PROGRESS_COLORS[item.state]}>
              {NODE_PROGRESS_LABELS[item.state]}
            </Tag>
            {item.handlerNames.length > 0 ? (
              <span style={{ color: 'rgba(0,0,0,0.65)', fontSize: 13 }}>
                {`办理人：${item.handlerNames.join('、')}`}
              </span>
            ) : null}
            {item.openToAll ? <Tag color="blue">所有人可办理</Tag> : null}
            {item.durationText ? (
              <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                {`耗时：${item.durationText}`}
              </span>
            ) : null}
          </div>
        ))}
      </div>

      <div style={{ marginBottom: 8, fontWeight: 500 }}>流转记录</div>
      <Table<FlowRecordRow>
        rowKey={(row) => `${row.seq}`}
        size="small"
        columns={columns}
        dataSource={detail.records}
        pagination={false}
        scroll={{ x: 960 }}
        locale={{ emptyText: '暂无流转记录' }}
      />
    </div>
  );
}
