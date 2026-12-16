import {
  CheckCircleFilled,
  CheckOutlined,
  ClockCircleOutlined,
  MailOutlined,
  RollbackOutlined,
  SendOutlined,
  StopOutlined,
  SwapOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { Empty, Table, type TableColumnsType, Tag } from 'antd';
import type { ReactNode } from 'react';
import type { FlowRecordRow } from '../../engine/serviceContract';
import { formatBytes } from './approvalAttachmentRules';
import {
  flowArrivedAtText,
  flowCommentText,
  flowCompletedAtText,
  flowDurationText,
  hasFlowAttachments,
} from './progress';

export interface FlowRecordTableProps {
  rows: FlowRecordRow[];
}

const ACTION_ICON: Record<string, ReactNode> = {
  提交: <SendOutlined />,
  同意: <CheckOutlined />,
  退回: <RollbackOutlined />,
  撤回: <UndoOutlined />,
  终止: <StopOutlined />,
  转办: <SwapOutlined />,
  抄送: <MailOutlined />,
  办理中: <ClockCircleOutlined />,
  待办理: <ClockCircleOutlined />,
};

function actionColor(label: string, state: FlowRecordRow['state']): string {
  if (state === 'active') {
    return 'processing';
  }
  if (state === 'pending') {
    return 'default';
  }
  if (label === '同意' || label === '提交') {
    return 'success';
  }
  if (label === '退回' || label === '终止') {
    return 'error';
  }
  if (label === '转办' || label === '抄送' || label === '撤回') {
    return 'processing';
  }
  return 'default';
}

function StatusDot({ state }: { state: FlowRecordRow['state'] }) {
  if (state === 'done') {
    return (
      <CheckCircleFilled
        aria-label="已完成"
        style={{ color: '#52c41a', fontSize: 16 }}
      />
    );
  }
  if (state === 'active') {
    return (
      <span
        role="img"
        aria-label="办理中"
        style={{
          width: 14,
          height: 14,
          borderRadius: '50%',
          background: '#1677ff',
          display: 'inline-block',
        }}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label="待办理"
      style={{
        width: 14,
        height: 14,
        borderRadius: '50%',
        border: '1.5px solid #bfbfbf',
        display: 'inline-block',
        background: '#fff',
      }}
    />
  );
}

/** 流转记录表格：状态圆点、办理动作标签、附件与签字行内展开。 */
export default function FlowRecordTable({ rows }: FlowRecordTableProps) {
  const columns: TableColumnsType<FlowRecordRow> = [
    {
      key: 'dot',
      title: '',
      width: 32,
      align: 'center',
      render: (_value, row) => <StatusDot state={row.state} />,
    },
    {
      key: 'seq',
      title: '序号',
      width: 48,
      align: 'center',
      render: (_value, row) => row.seq,
    },
    {
      key: 'nodeName',
      title: '节点名称',
      width: 118,
      render: (_value, row) => row.nodeName,
    },
    {
      key: 'handlerName',
      title: '办理人',
      width: 78,
      render: (_value, row) => row.handlerName,
    },
    {
      key: 'actionLabel',
      title: '办理动作',
      width: 94,
      render: (_value, row) => (
        <Tag
          color={actionColor(row.actionLabel, row.state)}
          icon={ACTION_ICON[row.actionLabel]}
          style={{ marginInlineEnd: 0 }}
        >
          {row.actionLabel}
        </Tag>
      ),
    },
    {
      key: 'comment',
      title: '办理意见',
      width: 130,
      render: (_value, row) => flowCommentText(row),
    },
    {
      key: 'arrivedAt',
      title: '节点抵达时间',
      width: 152,
      render: (_value, row) => flowArrivedAtText(row),
    },
    {
      key: 'completedAt',
      title: '办理完成时间',
      width: 152,
      render: (_value, row) => flowCompletedAtText(row),
    },
    {
      key: 'duration',
      title: '耗时',
      width: 88,
      render: (_value, row) => flowDurationText(row),
    },
  ];

  const anyExpandable = rows.some(hasFlowAttachments);

  return (
    <Table<FlowRecordRow>
      rowKey={(row) => `${row.seq}`}
      size="middle"
      columns={columns}
      dataSource={rows}
      pagination={false}
      scroll={{ x: 960 }}
      locale={{ emptyText: <Empty description="暂无流转记录" /> }}
      expandable={
        anyExpandable
          ? {
              rowExpandable: hasFlowAttachments,
              expandedRowRender: (row) => (
                <div style={{ padding: '4px 8px' }}>
                  {row.attachments.length > 0 ? (
                    <div
                      style={{
                        marginBottom: row.signatures.length > 0 ? 12 : 0,
                      }}
                    >
                      <div style={{ fontWeight: 500, marginBottom: 4 }}>
                        附件
                      </div>
                      {row.attachments.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '2px 0',
                          }}
                        >
                          <span>{item.fileName}</span>
                          <span
                            style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}
                          >
                            {formatBytes(item.size)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {row.signatures.length > 0 ? (
                    <div>
                      <div style={{ fontWeight: 500, marginBottom: 4 }}>
                        签字
                      </div>
                      <div
                        style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}
                      >
                        {row.signatures.map((signature) => (
                          <img
                            key={signature.userId}
                            src={signature.image}
                            alt="签字"
                            style={{
                              height: 52,
                              border: '1px solid #f0f0f0',
                              borderRadius: 4,
                              background: '#fff',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ),
            }
          : undefined
      }
    />
  );
}
