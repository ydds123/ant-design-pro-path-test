import {
  CheckCircleFilled,
  CheckSquareOutlined,
  ClockCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  MessageOutlined,
  ProfileOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { Alert, Button, Card, Empty, Spin, Tag } from 'antd';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { FlowRecordRow, ProgressNode } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import { DASH, fmtDateTimeSec } from '../../shared/format';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { formatBytes } from '../../shared/workflow/approvalAttachmentRules';
import {
  flowArrivedAtText,
  flowCommentText,
  flowCompletedAtText,
  flowDurationText,
} from '../../shared/workflow/progress';
import AppNodeCandidatesSheet from './AppNodeCandidatesSheet';
import {
  APP_NODE_STATE_LABELS,
  appNodeModeLabel,
  nodeSignaturesOf,
  signatureKeyOf,
} from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

type ProgressTab = 'nodes' | 'records';
type NodeStateKey = ProgressNode['state'];

const NODE_STATE_STYLE: Record<
  NodeStateKey,
  {
    tagBackground: string;
    tagBorder: string;
    tagColor: string;
    cardBackground: string;
    cardBorder: string;
  }
> = {
  done: {
    tagBackground: '#f6ffed',
    tagBorder: '#b7eb8f',
    tagColor: '#389e0d',
    cardBackground: '#fff',
    cardBorder: '1px solid transparent',
  },
  active: {
    tagBackground: '#fff7e6',
    tagBorder: '#ffd591',
    tagColor: '#d46b08',
    cardBackground: '#fff8e6',
    cardBorder: '1px solid #ffe7ba',
  },
  pending: {
    tagBackground: '#f5f5f5',
    tagBorder: '#e8e8e8',
    tagColor: 'rgba(0,0,0,0.55)',
    cardBackground: '#fff',
    cardBorder: '1px solid transparent',
  },
  skipped: {
    tagBackground: '#fafafa',
    tagBorder: '#d9d9d9',
    tagColor: 'rgba(0,0,0,0.45)',
    cardBackground: '#fafafa',
    cardBorder: '1px dashed #bfbfbf',
  },
};

function stateIcon(state: NodeStateKey) {
  if (state === 'done') {
    return (
      <CheckCircleFilled
        style={{ color: '#52c41a', fontSize: 18, background: '#fff' }}
      />
    );
  }
  if (state === 'active') {
    return <ClockCircleFilled style={{ color: '#fa8c16', fontSize: 18 }} />;
  }
  if (state === 'skipped') {
    return (
      <span
        aria-hidden="true"
        style={{
          width: 14,
          height: 14,
          borderRadius: '50%',
          border: '1.5px dashed #bfbfbf',
          display: 'inline-block',
          background: '#fff',
        }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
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

function stateTagIcon(state: NodeStateKey) {
  if (state === 'done') {
    return <CheckCircleFilled />;
  }
  return <ClockCircleOutlined />;
}

function InfoLine({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 6,
        marginTop: 6,
        fontSize: 13,
        lineHeight: '20px',
        color: 'rgba(0,0,0,0.65)',
      }}
    >
      <span
        aria-hidden="true"
        style={{ color: 'rgba(0,0,0,0.45)', lineHeight: '20px' }}
      >
        {icon}
      </span>
      <span style={{ flex: '0 0 auto' }}>{`${label}：`}</span>
      <span style={{ flex: 1, minWidth: 0, color: 'rgba(0,0,0,0.85)' }}>
        {children}
      </span>
    </div>
  );
}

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

/**
 * APP 审批进度页（Q05 第 3 节）：
 * 页签「流程节点」「流转记录」；流程节点为竖向时间线卡片（四态、耗时/起止时间、
 * 可参与审批人员与审批方式、签字缩略图）；流转记录为字段同 Web 表格的卡片列表。
 */
export default function AppProgressPage() {
  const { ledgerId = '', recordId = '' } = useParams<{
    ledgerId: string;
    recordId: string;
  }>();
  const navigate = useNavigate();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const [activeTab, setActiveTab] = useState<ProgressTab>('nodes');
  const [candidateNode, setCandidateNode] = useState<ProgressNode | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const detailReq = useServiceRequest(
    () => ledgerService.getWorkflowDetail(ledgerId, recordId, 'app'),
    [ledgerId, recordId, currentUserId],
  );
  const detail = detailReq.data;

  const timelineNodes = useMemo(
    () =>
      (detail?.nodes ?? []).filter(
        (item) => item.node.kind === 'start' || item.node.kind === 'approval',
      ),
    [detail],
  );

  const back = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/lowcode-engine/app/workflow/todo?tab=todo');
    }
  };

  const overlay = zoomImage ? (
    <div
      role="dialog"
      aria-label="签字预览"
      onClick={() => setZoomImage(null)}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(0,0,0,0.82)',
      }}
    >
      <Button
        type="text"
        aria-label="关闭签字预览"
        icon={<CloseOutlined style={{ color: '#fff' }} />}
        style={{
          ...ICON_BUTTON_STYLE,
          position: 'absolute',
          top: 8,
          right: 8,
          color: '#fff',
        }}
        onClick={(event) => {
          event.stopPropagation();
          setZoomImage(null);
        }}
      />
      <img
        src={zoomImage}
        alt="签字"
        style={{
          maxWidth: '100%',
          maxHeight: '80%',
          padding: 10,
          background: '#fff',
          borderRadius: 8,
        }}
      />
    </div>
  ) : undefined;

  const nodesPanel = detailReq.error ? (
    <Alert
      type="error"
      showIcon
      title="审批进度加载失败，请重新加载"
      description={detailReq.error.message}
      action={
        <Button size="small" onClick={detailReq.reload}>
          重新加载
        </Button>
      }
    />
  ) : !detail ? (
    <div style={{ padding: '48px 0', textAlign: 'center' }}>
      <Spin />
      <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
        正在加载审批进度…
      </div>
    </div>
  ) : timelineNodes.length === 0 ? (
    <Empty description="暂无流程节点" style={{ padding: '40px 0' }} />
  ) : (
    <div style={{ padding: '12px 12px 20px' }}>
      {timelineNodes.map((item, index) => {
        const style = NODE_STATE_STYLE[item.state];
        const signatures = nodeSignaturesOf(detail.records, item.node.name);
        const last = index === timelineNodes.length - 1;
        const showProgressRows =
          item.node.kind === 'approval' &&
          (item.state === 'pending' || item.state === 'active');
        return (
          <div
            key={item.node.id}
            style={{ display: 'flex', alignItems: 'stretch', gap: 8 }}
          >
            <div
              aria-hidden="true"
              style={{
                position: 'relative',
                width: 20,
                flex: '0 0 20px',
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  marginTop: 14,
                  zIndex: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: 20,
                }}
              >
                {stateIcon(item.state)}
              </span>
              {!last ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 34,
                    bottom: -14,
                    left: 9,
                    width: 2,
                    background: item.state === 'done' ? '#b7eb8f' : '#e5e5e5',
                  }}
                />
              ) : null}
            </div>
            <Card
              size="small"
              style={{
                flex: 1,
                minWidth: 0,
                marginBottom: 12,
                background: style.cardBackground,
                border: style.cardBorder,
                borderRadius: 8,
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
              }}
              styles={{ body: { padding: 12 } }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 15,
                    fontWeight: 600,
                    lineHeight: '22px',
                    color: '#000',
                    wordBreak: 'break-word',
                  }}
                >
                  {`${index + 1}. ${item.node.name}`}
                </div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    flex: '0 0 auto',
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: style.tagBackground,
                    border: `1px solid ${style.tagBorder}`,
                    color: style.tagColor,
                    fontSize: 12,
                    lineHeight: '18px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {stateTagIcon(item.state)}
                  {APP_NODE_STATE_LABELS[item.state]}
                </span>
              </div>

              <InfoLine icon={<UserOutlined />} label="办理人">
                {item.handlerNames.length > 0
                  ? item.handlerNames.join('、')
                  : DASH}
              </InfoLine>
              <InfoLine icon={<CheckSquareOutlined />} label="办理动作">
                {item.actionLabel || DASH}
              </InfoLine>
              <InfoLine icon={<MessageOutlined />} label="办理意见">
                {item.comment || DASH}
              </InfoLine>

              {item.state === 'done' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px dashed rgba(0,0,0,0.08)',
                    fontSize: 12,
                    lineHeight: '18px',
                    color: 'rgba(0,0,0,0.55)',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <ClockCircleOutlined />
                    {`节点耗时：${item.durationText ?? DASH}`}
                  </span>
                  <span>
                    {`${
                      item.arrivedAt ? fmtDateTimeSec(item.arrivedAt) : DASH
                    } → ${
                      item.completedAt ? fmtDateTimeSec(item.completedAt) : DASH
                    }`}
                  </span>
                </div>
              ) : null}
              {item.state === 'active' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px dashed rgba(0,0,0,0.08)',
                    fontSize: 12,
                    lineHeight: '18px',
                    color: 'rgba(0,0,0,0.55)',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <ClockCircleOutlined />
                    {`开始时间：${
                      item.arrivedAt ? fmtDateTimeSec(item.arrivedAt) : DASH
                    }`}
                  </span>
                  <span>{`已耗时：${item.durationText ?? DASH}`}</span>
                </div>
              ) : null}

              {showProgressRows ? (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 6,
                    borderTop: '1px dashed rgba(0,0,0,0.08)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      minHeight: 40,
                      fontSize: 13,
                      color: 'rgba(0,0,0,0.65)',
                    }}
                  >
                    <TeamOutlined style={{ color: 'rgba(0,0,0,0.45)' }} />
                    <span style={{ flex: 1 }}>可参与审批人员</span>
                    {item.openToAll ? (
                      <span style={{ color: 'rgba(0,0,0,0.45)' }}>
                        所有人可办理
                      </span>
                    ) : (
                      <Button
                        type="link"
                        style={{
                          ...TEXT_BUTTON_STYLE,
                          paddingInline: 0,
                          color: '#1677ff',
                        }}
                        onClick={() => setCandidateNode(item)}
                      >
                        {`${item.candidateCount ?? 0} 人 >`}
                      </Button>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      minHeight: 40,
                      fontSize: 13,
                      color: 'rgba(0,0,0,0.65)',
                    }}
                  >
                    <ProfileOutlined style={{ color: 'rgba(0,0,0,0.45)' }} />
                    <span style={{ flex: 1 }}>审批方式</span>
                    <span style={{ color: 'rgba(0,0,0,0.85)' }}>
                      {appNodeModeLabel(item.modeLabel)}
                    </span>
                  </div>
                </div>
              ) : null}

              {signatures.length > 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px dashed rgba(0,0,0,0.08)',
                  }}
                >
                  <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.55)' }}>
                    签字
                  </span>
                  {signatures.map((signature) => (
                    <button
                      key={signatureKeyOf(signature.userId, signature.image)}
                      type="button"
                      aria-label="查看签字"
                      onClick={() => setZoomImage(signature.image)}
                      style={{
                        padding: 0,
                        border: '1px solid #f0f0f0',
                        borderRadius: 4,
                        background: '#fff',
                        cursor: 'pointer',
                        lineHeight: 0,
                      }}
                    >
                      <img
                        src={signature.image}
                        alt="签字缩略图"
                        style={{
                          display: 'block',
                          height: 40,
                          maxWidth: 120,
                          objectFit: 'contain',
                        }}
                      />
                    </button>
                  ))}
                </div>
              ) : null}
            </Card>
          </div>
        );
      })}
    </div>
  );

  const recordsPanel = detailReq.error ? (
    <Alert
      type="error"
      showIcon
      title="流转记录加载失败，请重新加载"
      description={detailReq.error.message}
      action={
        <Button size="small" onClick={detailReq.reload}>
          重新加载
        </Button>
      }
    />
  ) : !detail ? (
    <div style={{ padding: '48px 0', textAlign: 'center' }}>
      <Spin />
      <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
        正在加载流转记录…
      </div>
    </div>
  ) : detail.records.length === 0 ? (
    <Empty description="暂无流转记录" style={{ padding: '40px 0' }} />
  ) : (
    <div style={{ padding: '12px 12px 20px' }}>
      {detail.records.map((row) => (
        <Card
          key={row.seq}
          size="small"
          style={{
            marginBottom: 10,
            borderRadius: 8,
            border: 'none',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
          }}
          styles={{ body: { padding: 12 } }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 4,
            }}
          >
            <span style={{ fontSize: 15, fontWeight: 600, color: '#000' }}>
              {`${row.seq}. ${row.nodeName}`}
            </span>
          </div>
          <InfoLine icon={<UserOutlined />} label="办理人">
            {row.handlerName || DASH}
          </InfoLine>
          <InfoLine icon={<CheckSquareOutlined />} label="办理动作">
            <Tag
              color={actionColor(row.actionLabel, row.state)}
              style={{ marginInlineEnd: 0 }}
            >
              {row.actionLabel}
            </Tag>
          </InfoLine>
          <InfoLine icon={<MessageOutlined />} label="办理意见">
            {flowCommentText(row)}
          </InfoLine>
          <InfoLine icon={<ClockCircleOutlined />} label="节点抵达时间">
            {flowArrivedAtText(row)}
          </InfoLine>
          <InfoLine icon={<ClockCircleOutlined />} label="办理完成时间">
            {flowCompletedAtText(row)}
          </InfoLine>
          <InfoLine icon={<ClockCircleOutlined />} label="耗时">
            {flowDurationText(row)}
          </InfoLine>
          {row.attachments.length > 0 ? (
            <div
              style={{
                marginTop: 8,
                paddingTop: 8,
                borderTop: '1px dashed rgba(0,0,0,0.08)',
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: 'rgba(0,0,0,0.55)',
                  marginBottom: 4,
                }}
              >
                附件
              </div>
              {row.attachments.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    lineHeight: '20px',
                  }}
                >
                  <span>{item.fileName}</span>
                  <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                    {formatBytes(item.size)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {row.signatures.length > 0 ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginTop: 8,
                paddingTop: 8,
                borderTop: '1px dashed rgba(0,0,0,0.08)',
              }}
            >
              <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.55)' }}>
                签字
              </span>
              {row.signatures.map((signature) => (
                <button
                  key={signatureKeyOf(signature.userId, signature.image)}
                  type="button"
                  aria-label="查看签字"
                  onClick={() => setZoomImage(signature.image)}
                  style={{
                    padding: 0,
                    border: '1px solid #f0f0f0',
                    borderRadius: 4,
                    background: '#fff',
                    cursor: 'pointer',
                    lineHeight: 0,
                  }}
                >
                  <img
                    src={signature.image}
                    alt="签字缩略图"
                    style={{
                      display: 'block',
                      height: 40,
                      maxWidth: 120,
                      objectFit: 'contain',
                    }}
                  />
                </button>
              ))}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame title="审批进度" onBack={back} overlay={overlay}>
        <div
          role="tablist"
          aria-label="审批进度页签"
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 3,
            display: 'flex',
            background: '#fff',
            borderBottom: '1px solid rgba(0,0,0,0.06)',
          }}
        >
          {(
            [
              { key: 'nodes', label: '流程节点' },
              { key: 'records', label: '流转记录' },
            ] as Array<{ key: ProgressTab; label: string }>
          ).map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  position: 'relative',
                  flex: 1,
                  minHeight: 44,
                  border: 'none',
                  background: 'transparent',
                  font: 'inherit',
                  fontSize: 14,
                  fontWeight: active ? 600 : 400,
                  color: active ? '#1677ff' : 'rgba(0,0,0,0.65)',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: '30%',
                      right: '30%',
                      bottom: 0,
                      height: 3,
                      borderRadius: 2,
                      background: '#1677ff',
                    }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
        {activeTab === 'nodes' ? nodesPanel : recordsPanel}
      </PhoneFrame>

      {candidateNode ? (
        <AppNodeCandidatesSheet
          open
          ledgerId={ledgerId}
          recordId={recordId}
          nodeId={candidateNode.node.id}
          nodeName={candidateNode.node.name}
          initialTotal={candidateNode.candidateCount}
          onClose={() => setCandidateNode(null)}
        />
      ) : null}
    </PageContainer>
  );
}
