import {
  ApartmentOutlined,
  CheckCircleFilled,
  CheckSquareOutlined,
  ClockCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  CompressOutlined,
  MessageOutlined,
  ProfileOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Empty,
  type GlobalToken,
  Spin,
  Tabs,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { layoutWorkflowForNarrowView } from '../../engine/rules/workflowLayout';
import { ledgerService } from '../../engine/service';
import type { FlowRecordRow, ProgressNode } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { FormConfig, WorkflowConfig } from '../../engine/types';
import { DASH, fmtDateTimeSec } from '../../shared/format';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { formatBytes } from '../../shared/workflow/approvalAttachmentRules';
import type { FlowCanvasHandle } from '../../shared/workflow/canvas/FlowCanvas';
import {
  appProgressSteps,
  flowArrivedAtText,
  flowCommentText,
  flowCompletedAtText,
  flowDurationText,
  progressViewMarks,
} from '../../shared/workflow/progress';
import AppNodeCandidatesSheet from './AppNodeCandidatesSheet';
import {
  APP_NODE_STATE_LABELS,
  appNodeModeLabel,
  signatureKeyOf,
} from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

const FlowCanvas = lazy(
  () => import('../../shared/workflow/canvas/FlowCanvas'),
);

type ProgressTab = 'nodes' | 'records';
type NodeStateKey = ProgressNode['state'];

function dummyCreateNode(): never {
  throw new Error('只读画布不创建节点');
}

function nodeStateStyle(state: NodeStateKey, token: GlobalToken) {
  const base = {
    tagBackground: token.colorFillTertiary,
    tagBorder: token.colorBorderSecondary,
    tagColor: token.colorTextSecondary,
    cardBackground: token.colorBgContainer,
    cardBorder: '1px solid transparent',
  };
  if (state === 'done') {
    return {
      tagBackground: token.colorSuccessBg,
      tagBorder: token.colorSuccessBorder,
      tagColor: token.colorSuccessText,
      cardBackground: token.colorBgContainer,
      cardBorder: '1px solid transparent',
    };
  }
  if (state === 'active') {
    return {
      tagBackground: token.colorWarningBg,
      tagBorder: token.colorWarningBorder,
      tagColor: token.colorWarningText,
      cardBackground: token.colorWarningBg,
      cardBorder: `1px solid ${token.colorWarningBorder}`,
    };
  }
  if (state === 'skipped') {
    return {
      tagBackground: token.colorFillAlter,
      tagBorder: token.colorBorder,
      tagColor: token.colorTextTertiary,
      cardBackground: token.colorFillAlter,
      cardBorder: `1px dashed ${token.colorBorder}`,
    };
  }
  return base;
}

function stateIcon(state: NodeStateKey, token: GlobalToken) {
  if (state === 'done') {
    return (
      <CheckCircleFilled
        style={{
          color: token.colorSuccess,
          fontSize: 18,
          background: token.colorBgContainer,
        }}
      />
    );
  }
  if (state === 'active') {
    return (
      <ClockCircleFilled style={{ color: token.colorWarning, fontSize: 18 }} />
    );
  }
  if (state === 'skipped') {
    return (
      <span
        aria-hidden="true"
        style={{
          width: 14,
          height: 14,
          borderRadius: '50%',
          border: `1.5px dashed ${token.colorBorder}`,
          display: 'inline-block',
          background: token.colorBgContainer,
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
        border: `1.5px solid ${token.colorBorder}`,
        display: 'inline-block',
        background: token.colorBgContainer,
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
  const { token } = theme.useToken();
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 4,
        marginTop: 4,
        fontSize: 13,
        lineHeight: '20px',
        color: token.colorTextSecondary,
      }}
    >
      <span
        aria-hidden="true"
        style={{ color: token.colorTextTertiary, lineHeight: '20px' }}
      >
        {icon}
      </span>
      <span style={{ flex: '0 0 auto' }}>{`${label}：`}</span>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          color: token.colorText,
          overflowWrap: 'anywhere',
        }}
      >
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
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const [activeTab, setActiveTab] = useState<ProgressTab>('nodes');
  const [candidateNode, setCandidateNode] = useState<ProgressNode | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [flowWorkflow, setFlowWorkflow] = useState<WorkflowConfig | null>(null);
  const flowCanvasRef = useRef<FlowCanvasHandle>(null);

  const detailReq = useServiceRequest(async () => {
    const detail = await ledgerService.getWorkflowDetail(
      ledgerId,
      recordId,
      'app',
    );
    let form: FormConfig | null = null;
    try {
      const view = await ledgerService.getWorkflowRecordView(
        ledgerId,
        recordId,
        'app',
      );
      form = view.form;
    } catch {
      // 只读流程图的条件标签缺少表单时退化为字段 id，不影响审批进度展示。
      form = null;
    }
    return { detail, form };
  }, [ledgerId, recordId, currentUserId]);
  const detail = detailReq.data?.detail;
  const flowForm = detailReq.data?.form ?? null;

  // 打开完整流程时才计算窄屏排版（只读展示，不改流程定义/契约）。
  useEffect(() => {
    if (!flowOpen || !detail) {
      setFlowWorkflow(null);
      return;
    }
    let cancelled = false;
    setFlowWorkflow(null);
    void layoutWorkflowForNarrowView(detail.definition, flowForm)
      .then((laidOut) => {
        if (!cancelled) {
          setFlowWorkflow(laidOut);
        }
      })
      .catch((error) => {
        console.error('[app-progress] 窄屏排版失败', error);
        if (!cancelled) {
          setFlowWorkflow(detail.definition);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [flowOpen, detail, flowForm]);

  const steps = useMemo(
    () => (detail ? appProgressSteps(detail) : []),
    [detail],
  );
  const marks = useMemo(
    () => (detail ? progressViewMarks(detail) : null),
    [detail],
  );

  const back = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/lowcode-engine/app/workflow/todo?tab=todo');
    }
  };

  const renderSignatureRows = (
    signatures: FlowRecordRow['signatures'],
    showTime: boolean,
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {signatures.map((signature) => (
        <div
          key={`${signatureKeyOf(signature.userId, signature.image)}-${signature.signedAt}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 13,
                color: token.colorText,
                overflowWrap: 'anywhere',
              }}
            >
              {signature.signerName}
            </div>
            {showTime ? (
              <div
                style={{
                  fontSize: 12,
                  color: token.colorTextTertiary,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtDateTimeSec(signature.signedAt)}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            aria-label={`查看${signature.signerName}签字`}
            onClick={() => setZoomImage(signature.image)}
            style={{
              padding: 0,
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: 4,
              background: token.colorBgContainer,
              cursor: 'pointer',
              lineHeight: 0,
              flex: '0 0 auto',
            }}
          >
            <img
              src={signature.image}
              alt={`${signature.signerName}签字`}
              style={{
                display: 'block',
                height: 40,
                maxWidth: 120,
                objectFit: 'contain',
              }}
            />
          </button>
        </div>
      ))}
    </div>
  );

  const signatureOverlay = zoomImage ? (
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
        background: token.colorBgMask,
      }}
    >
      <Button
        type="text"
        aria-label="关闭签字预览"
        icon={<CloseOutlined style={{ color: token.colorTextLightSolid }} />}
        style={{
          ...ICON_BUTTON_STYLE,
          position: 'absolute',
          top: 8,
          right: 8,
          color: token.colorTextLightSolid,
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
          padding: 12,
          background: token.colorBgContainer,
          borderRadius: 8,
        }}
      />
    </div>
  ) : undefined;

  const flowOverlay =
    flowOpen && detail ? (
      <div
        role="dialog"
        aria-label="完整流程"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 60,
          display: 'flex',
          flexDirection: 'column',
          background: token.colorBgContainer,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            height: 48,
            flex: '0 0 48px',
            padding: '0 4px',
            borderBottom: `1px solid ${token.colorSplit}`,
          }}
        >
          <Button
            type="text"
            aria-label="关闭完整流程"
            icon={<CloseOutlined />}
            style={{ ...ICON_BUTTON_STYLE, color: token.colorText }}
            onClick={() => setFlowOpen(false)}
          />
          <span
            style={{
              flex: 1,
              minWidth: 0,
              textAlign: 'center',
              fontSize: 15,
              fontWeight: 600,
              color: token.colorText,
            }}
          >
            完整流程
          </span>
          <Tooltip title="适应">
            <Button
              type="text"
              aria-label="适应"
              icon={<CompressOutlined />}
              style={{
                ...ICON_BUTTON_STYLE,
                color: token.colorTextSecondary,
              }}
              onClick={() => flowCanvasRef.current?.fitViewportWidth()}
            />
          </Tooltip>
        </div>
        <div
          style={{
            padding: '4px 8px',
            textAlign: 'center',
            fontSize: 12,
            color: token.colorTextTertiary,
          }}
        >
          双指缩放，拖动查看
        </div>
        <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
          <Suspense
            fallback={
              <div style={{ padding: 32, textAlign: 'center' }}>
                <Spin />
              </div>
            }
          >
            {flowWorkflow ? (
              <FlowCanvas
                ref={flowCanvasRef}
                mode="view"
                fitWidth
                workflow={flowWorkflow}
                form={flowForm}
                nodeStates={marks?.nodeStates}
                traversedEdgeIds={marks?.traversedEdgeIds}
                dimmedNodeIds={marks?.dimmedNodeIds}
                dimmedEdgeIds={marks?.dimmedEdgeIds}
                createNode={dummyCreateNode}
              />
            ) : (
              <div style={{ padding: 32, textAlign: 'center' }}>
                <Spin />
              </div>
            )}
          </Suspense>
        </div>
      </div>
    ) : undefined;

  const overlay = flowOverlay ?? signatureOverlay;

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
    <div style={{ padding: '32px 0', textAlign: 'center' }}>
      <Spin />
      <div
        style={{
          marginTop: 12,
          fontSize: 13,
          color: token.colorTextTertiary,
        }}
      >
        正在加载审批进度…
      </div>
    </div>
  ) : (
    <div style={{ padding: '12px 12px 16px' }}>
      {steps.length === 0 ? (
        <Empty description="暂无流程节点" style={{ padding: '32px 0' }} />
      ) : null}
      {steps.map((step, index) => {
        const mappedState: NodeStateKey =
          step.state === 'ended' ? 'done' : step.state;
        const terminatedEnd =
          step.state === 'ended' && step.resultText === '流程终止';
        const style = terminatedEnd
          ? {
              tagBackground: token.colorErrorBg,
              tagBorder: token.colorErrorBorder,
              tagColor: token.colorErrorText,
              cardBackground: token.colorBgContainer,
              cardBorder: `1px solid ${token.colorErrorBorder}`,
            }
          : nodeStateStyle(mappedState, token);
        const progressNode = step.nodeId
          ? detail.nodes.find((item) => item.node.id === step.nodeId)
          : undefined;
        const showProgressRows =
          step.nodeKind === 'approval' && step.state === 'active';
        const endedTime = step.completedAt ?? step.arrivedAt;
        const last = index === steps.length - 1;
        const tagLabel =
          step.state === 'ended'
            ? (step.resultText ?? '已结束')
            : APP_NODE_STATE_LABELS[mappedState];
        return (
          <div
            key={step.key}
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
                {stateIcon(mappedState, token)}
              </span>
              {!last ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 34,
                    bottom: -14,
                    left: 9,
                    width: 2,
                    background:
                      step.state !== 'active'
                        ? token.colorSuccessBorder
                        : token.colorBorderSecondary,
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
                boxShadow: token.boxShadowTertiary,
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
                    color: token.colorText,
                    wordBreak: 'break-word',
                  }}
                >
                  {`${index + 1}. ${step.nodeName}`}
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
                  {stateTagIcon(mappedState)}
                  {tagLabel}
                </span>
              </div>

              {step.state === 'ended' ? (
                <InfoLine icon={<CheckSquareOutlined />} label="结果">
                  {step.resultText || DASH}
                </InfoLine>
              ) : (
                <>
                  <InfoLine icon={<UserOutlined />} label="办理人">
                    {step.handlerNames.length > 0
                      ? step.handlerNames.join('、')
                      : DASH}
                  </InfoLine>
                  <InfoLine icon={<CheckSquareOutlined />} label="办理动作">
                    {step.actionLabels.length > 0
                      ? step.actionLabels.join('、')
                      : DASH}
                  </InfoLine>
                  <InfoLine icon={<MessageOutlined />} label="办理意见">
                    {step.comments.length > 0 ? step.comments.join('；') : DASH}
                  </InfoLine>
                </>
              )}

              {step.state === 'done' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px dashed ${token.colorSplit}`,
                    fontSize: 12,
                    lineHeight: '18px',
                    color: token.colorTextTertiary,
                    fontVariantNumeric: 'tabular-nums',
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
                    {`节点耗时：${step.durationText ?? DASH}`}
                  </span>
                  <span>
                    {`${
                      step.arrivedAt ? fmtDateTimeSec(step.arrivedAt) : DASH
                    } → ${
                      step.completedAt ? fmtDateTimeSec(step.completedAt) : DASH
                    }`}
                  </span>
                </div>
              ) : null}
              {step.state === 'active' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px dashed ${token.colorSplit}`,
                    fontSize: 12,
                    lineHeight: '18px',
                    color: token.colorTextTertiary,
                    fontVariantNumeric: 'tabular-nums',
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
                      step.arrivedAt ? fmtDateTimeSec(step.arrivedAt) : DASH
                    }`}
                  </span>
                  <span>{`已耗时：${step.durationText ?? DASH}`}</span>
                </div>
              ) : null}
              {step.state === 'ended' ? (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px dashed ${token.colorSplit}`,
                    fontSize: 12,
                    lineHeight: '18px',
                    color: token.colorTextTertiary,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {`结束时间：${endedTime ? fmtDateTimeSec(endedTime) : DASH}`}
                </div>
              ) : null}

              {showProgressRows ? (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 6,
                    borderTop: `1px dashed ${token.colorSplit}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      minHeight: 40,
                      fontSize: 13,
                      color: token.colorTextSecondary,
                    }}
                  >
                    <TeamOutlined style={{ color: token.colorTextTertiary }} />
                    <span style={{ flex: 1 }}>可参与审批人员</span>
                    {step.openToAll ? (
                      <span style={{ color: token.colorTextTertiary }}>
                        所有人可办理
                      </span>
                    ) : (
                      <Button
                        type="link"
                        style={{
                          ...TEXT_BUTTON_STYLE,
                          paddingInline: 0,
                          color: token.colorLink,
                        }}
                        onClick={() => {
                          if (progressNode) {
                            setCandidateNode(progressNode);
                          }
                        }}
                      >
                        {`${step.candidateCount ?? 0} 人 >`}
                      </Button>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      minHeight: 40,
                      fontSize: 13,
                      color: token.colorTextSecondary,
                    }}
                  >
                    <ProfileOutlined
                      style={{ color: token.colorTextTertiary }}
                    />
                    <span style={{ flex: 1 }}>审批方式</span>
                    <span style={{ color: token.colorText }}>
                      {appNodeModeLabel(step.modeLabel)}
                    </span>
                  </div>
                </div>
              ) : null}

              {step.signatures.length > 0 ? (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: `1px dashed ${token.colorSplit}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: token.colorTextTertiary,
                      marginBottom: 4,
                    }}
                  >
                    签字
                  </div>
                  {renderSignatureRows(
                    step.signatures,
                    step.signatures.length > 1,
                  )}
                </div>
              ) : null}
            </Card>
          </div>
        );
      })}
      {steps.length > 0 ? (
        <div
          style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}
        >
          <Button
            type="link"
            icon={<ApartmentOutlined />}
            style={{
              ...TEXT_BUTTON_STYLE,
              paddingInline: 8,
              color: token.colorLink,
            }}
            onClick={() => setFlowOpen(true)}
          >
            查看完整流程
          </Button>
        </div>
      ) : null}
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
    <div style={{ padding: '32px 0', textAlign: 'center' }}>
      <Spin />
      <div
        style={{
          marginTop: 12,
          fontSize: 13,
          color: token.colorTextTertiary,
        }}
      >
        正在加载流转记录…
      </div>
    </div>
  ) : detail.records.length === 0 ? (
    <Empty description="暂无流转记录" style={{ padding: '32px 0' }} />
  ) : (
    <div style={{ padding: '12px 12px 16px' }}>
      {detail.records.map((row) => (
        <Card
          key={row.seq}
          size="small"
          style={{
            marginBottom: 12,
            borderRadius: 8,
            border: 'none',
            boxShadow: token.boxShadowTertiary,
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
            <span
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: token.colorText,
                overflowWrap: 'anywhere',
              }}
            >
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
                borderTop: `1px dashed ${token.colorSplit}`,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: token.colorTextTertiary,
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
            <div
              style={{
                marginTop: 8,
                paddingTop: 8,
                borderTop: `1px dashed ${token.colorSplit}`,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: token.colorTextTertiary,
                  marginBottom: 4,
                }}
              >
                签字
              </div>
              {renderSignatureRows(row.signatures, true)}
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame title="审批进度" onBack={back} overlay={overlay}>
        <Tabs
          className="lc-app-workflow-tabs"
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as ProgressTab)}
          tabBarGutter={0}
          tabBarStyle={{
            margin: 0,
            padding: '0 12px',
            position: 'sticky',
            top: 0,
            zIndex: 3,
            background: token.colorBgContainer,
          }}
          items={(
            [
              { key: 'nodes', label: '流程节点' },
              { key: 'records', label: '流转记录' },
            ] as Array<{ key: ProgressTab; label: string }>
          ).map((tab) => ({
            key: tab.key,
            label: (
              <span
                style={{
                  fontSize: 14,
                  fontWeight: tab.key === activeTab ? 600 : 400,
                }}
              >
                {tab.label}
              </span>
            ),
          }))}
        />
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
