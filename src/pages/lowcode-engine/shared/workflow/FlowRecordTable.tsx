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
import {
  Button,
  Empty,
  type GlobalToken,
  Modal,
  Table,
  type TableColumnsType,
  Tag,
  theme,
} from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { FlowRecordRow } from '../../engine/serviceContract';
import { fmtDateTimeSec } from '../format';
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

/** 超过该行数才固定表格高度并出现竖向滚动条，少量记录（如 4 行）不出现滚动条。 */
export const FLOW_RECORD_SCROLL_THRESHOLD = 8;
export const FLOW_RECORD_SCROLL_Y = 360;

/**
 * 流转记录表格的 scroll 配置（纯函数）：
 * 不设 scroll.y 时表格按内容自适应高度；不设 scroll.x（各列宽度合计 892px，
 * 弹窗内容区宽度已足够，原来的 x: 960 会制造多余的横向滚动条）。
 */
export function flowRecordTableScroll(
  rowCount: number,
): { y: number } | undefined {
  return rowCount > FLOW_RECORD_SCROLL_THRESHOLD
    ? { y: FLOW_RECORD_SCROLL_Y }
    : undefined;
}

const ACTION_ICON: Record<string, ReactNode> = {
  提交: <SendOutlined />,
  同意: <CheckOutlined />,
  退回: <RollbackOutlined />,
  撤回: <UndoOutlined />,
  终止: <StopOutlined />,
  转办: <SwapOutlined />,
  申请终止: <StopOutlined />,
  申请转办: <SwapOutlined />,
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
  if (label === '申请终止') {
    return 'warning';
  }
  if (
    label === '转办' ||
    label === '申请转办' ||
    label === '抄送' ||
    label === '撤回'
  ) {
    return 'processing';
  }
  return 'default';
}

function StatusDot({
  state,
  token,
}: {
  state: FlowRecordRow['state'];
  token: GlobalToken;
}) {
  if (state === 'done') {
    return (
      <CheckCircleFilled
        aria-label="已完成"
        style={{ color: token.colorSuccess, fontSize: 16 }}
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
          background: token.colorPrimary,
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
        border: `1.5px solid ${token.colorBorder}`,
        display: 'inline-block',
        background: token.colorBgContainer,
      }}
    />
  );
}

/** 流转记录表格：状态圆点、办理动作标签、附件与签字行内展开。 */
export default function FlowRecordTable({ rows }: FlowRecordTableProps) {
  const { token } = theme.useToken();
  const [previewSignature, setPreviewSignature] = useState<
    FlowRecordRow['signatures'][number] | null
  >(null);
  const columns: TableColumnsType<FlowRecordRow> = [
    {
      key: 'dot',
      title: '',
      width: 32,
      align: 'center',
      render: (_value, row) => <StatusDot state={row.state} token={token} />,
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
      render: (_value, row) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {flowArrivedAtText(row)}
        </span>
      ),
    },
    {
      key: 'completedAt',
      title: '办理完成时间',
      width: 152,
      render: (_value, row) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {flowCompletedAtText(row)}
        </span>
      ),
    },
    {
      key: 'duration',
      title: '耗时',
      width: 88,
      render: (_value, row) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {flowDurationText(row)}
        </span>
      ),
    },
  ];

  const anyExpandable = rows.some(hasFlowAttachments);

  return (
    <>
      <div style={{ overflow: 'hidden' }}>
        <Table<FlowRecordRow>
          rowKey={(row) => `${row.seq}`}
          size="middle"
          columns={columns}
          dataSource={rows}
          pagination={false}
          scroll={flowRecordTableScroll(rows.length)}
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
                              <span
                                style={{
                                  minWidth: 0,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {item.fileName}
                              </span>
                              <span
                                style={{
                                  color: token.colorTextTertiary,
                                  fontSize: 12,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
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
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            {row.signatures.map((signature) => (
                              <div
                                key={`${signature.userId}-${signature.signedAt}`}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 12,
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div
                                    style={{
                                      fontSize: 13,
                                      color: token.colorText,
                                      overflowWrap: 'anywhere',
                                    }}
                                  >
                                    {signature.signerName}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: token.colorTextTertiary,
                                      fontVariantNumeric: 'tabular-nums',
                                    }}
                                  >
                                    {fmtDateTimeSec(signature.signedAt)}
                                  </div>
                                </div>
                                <Button
                                  type="text"
                                  aria-label={`查看${signature.signerName}签字`}
                                  onClick={() => setPreviewSignature(signature)}
                                  style={{
                                    padding: 0,
                                    height: 'auto',
                                    lineHeight: 0,
                                    border: `1px solid ${token.colorBorderSecondary}`,
                                    borderRadius: 4,
                                    background: token.colorBgContainer,
                                    overflow: 'hidden',
                                  }}
                                >
                                  <img
                                    src={signature.image}
                                    alt={`${signature.signerName}签字`}
                                    style={{
                                      display: 'block',
                                      height: 52,
                                      maxWidth: 160,
                                      objectFit: 'contain',
                                    }}
                                  />
                                </Button>
                              </div>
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
      </div>
      <Modal
        open={previewSignature !== null}
        title={previewSignature ? `${previewSignature.signerName}签字` : '签字'}
        width={560}
        footer={null}
        destroyOnHidden
        onCancel={() => setPreviewSignature(null)}
      >
        {previewSignature ? (
          <img
            src={previewSignature.image}
            alt={`${previewSignature.signerName}签字`}
            style={{
              display: 'block',
              width: '100%',
              maxHeight: '60vh',
              objectFit: 'contain',
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}
