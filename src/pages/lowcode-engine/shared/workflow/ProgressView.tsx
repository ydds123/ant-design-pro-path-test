import {
  CompressOutlined,
  ReloadOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import type { ModalProps } from 'antd';
import {
  Alert,
  Button,
  Empty,
  Modal,
  Spin,
  Tabs,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { ProgressNode } from '../../engine/serviceContract';
import type { FormConfig, ID, Terminal } from '../../engine/types';
import { DASH, fmtDateTimeSec } from '../format';
import { useServiceRequest } from '../useServiceRequest';
import type { FlowCanvasHandle } from './canvas/FlowCanvas';
import FlowRecordTable from './FlowRecordTable';
import { progressViewMarks } from './progress';
import { NODE_PROGRESS_LABELS } from './timeline';

// bpmn-js 体积较大且仅浏览器需要，按需加载画布（Jest 下也可只测试其它部分）
const FlowCanvas = lazy(() => import('./canvas/FlowCanvas'));

export interface ProgressViewProps {
  open: boolean;
  ledgerId: ID;
  recordId: ID;
  terminal?: Terminal;
  onCancel: () => void;
  /** 外层数据变化时重新读取（如审批后） */
  refreshKey?: number;
  getContainer?: ModalProps['getContainer'];
}

function dummyCreateNode(): never {
  throw new Error('只读画布不创建节点');
}

function hoverText(item: ProgressNode): string {
  const parts: string[] = [];
  if (item.handlerNames.length > 0) {
    parts.push(`办理人：${item.handlerNames.join('、')}`);
  }
  if (item.openToAll) {
    parts.push('所有人可办理');
  } else if (
    item.node.kind === 'approval' &&
    item.state !== 'done' &&
    item.state !== 'skipped' &&
    item.candidateCount !== null
  ) {
    parts.push(`可参与审批人员 ${item.candidateCount} 人`);
  }
  if (item.actionLabel) {
    parts.push(`动作：${item.actionLabel}`);
  }
  if (item.arrivedAt) {
    parts.push(`抵达时间：${fmtDateTimeSec(item.arrivedAt)}`);
  }
  if (item.completedAt) {
    parts.push(`完成时间：${fmtDateTimeSec(item.completedAt)}`);
  }
  if (item.durationText) {
    parts.push(`耗时：${item.durationText}`);
  }
  return parts.join('\n');
}

/**
 * 审批进度弹窗（Web 与 APP 共用）：
 * 「流程节点」用 FlowCanvas 只读模式着色（图例 + 适应/放大/缩小/重置，节点悬浮详情）；
 * 「流转记录」展示流转表格与附件/签字展开。
 */
export default function ProgressView({
  open,
  ledgerId,
  recordId,
  terminal = 'web',
  onCancel,
  refreshKey,
  getContainer,
}: ProgressViewProps) {
  const { token } = theme.useToken();
  const detailReq = useServiceRequest(async () => {
    if (!(open && ledgerId && recordId)) {
      return null;
    }
    const detail = await ledgerService.getWorkflowDetail(
      ledgerId,
      recordId,
      terminal,
    );
    let form: FormConfig | null = null;
    try {
      const view = await ledgerService.getWorkflowRecordView(
        ledgerId,
        recordId,
        terminal,
      );
      form = view.form;
    } catch {
      // 只读流程图的条件标签缺少表单时退化为字段 id，不影响审批进度展示。
      form = null;
    }
    return { detail, form };
  }, [open, ledgerId, recordId, terminal, refreshKey]);
  const [activeTab, setActiveTab] = useState('nodes');
  const [hoveredNodeId, setHoveredNodeId] = useState<ID | null>(null);
  const canvasRef = useRef<FlowCanvasHandle>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  useEffect(() => {
    if (open) {
      setActiveTab('nodes');
      setHoveredNodeId(null);
    }
  }, [open, ledgerId, recordId]);

  const detail = detailReq.data?.detail ?? undefined;
  const form = detailReq.data?.form ?? null;
  const marks = useMemo(
    () => (detail ? progressViewMarks(detail) : null),
    [detail],
  );
  const hoveredNode = useMemo(
    () => detail?.nodes.find((item) => item.node.id === hoveredNodeId) ?? null,
    [detail, hoveredNodeId],
  );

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
    <div style={{ padding: 16, textAlign: 'center' }}>
      <Spin />
      <div
        style={{
          marginTop: 8,
          fontSize: 13,
          color: token.colorTextTertiary,
        }}
      >
        正在加载审批进度…
      </div>
    </div>
  ) : (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Tooltip title="适应">
            <Button
              aria-label="适应"
              icon={<CompressOutlined />}
              onClick={() => canvasRef.current?.fitViewport()}
            />
          </Tooltip>
          <Tooltip title="放大">
            <Button
              aria-label="放大"
              icon={<ZoomInOutlined />}
              onClick={() => canvasRef.current?.zoomIn()}
            />
          </Tooltip>
          <Tooltip title="缩小">
            <Button
              aria-label="缩小"
              icon={<ZoomOutOutlined />}
              onClick={() => canvasRef.current?.zoomOut()}
            />
          </Tooltip>
          <Tooltip title="重置">
            <Button
              aria-label="重置"
              icon={<ReloadOutlined />}
              onClick={() => canvasRef.current?.resetView()}
            />
          </Tooltip>
        </div>
        <ul
          aria-label="节点状态图例"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            listStyle: 'none',
            margin: 0,
            padding: 0,
          }}
        >
          <li>
            <Tag style={{ marginInlineEnd: 0 }}>
              {NODE_PROGRESS_LABELS.pending}
            </Tag>
          </li>
          <li>
            <Tag
              style={{
                marginInlineEnd: 0,
                color: token.colorPrimary,
                background: token.colorPrimaryBg,
                borderColor: token.colorPrimaryBorder,
              }}
            >
              {NODE_PROGRESS_LABELS.active}
            </Tag>
          </li>
          <li>
            <Tag color="success" style={{ marginInlineEnd: 0 }}>
              {NODE_PROGRESS_LABELS.done}
            </Tag>
          </li>
          <li>
            <Tag
              style={{
                marginInlineEnd: 0,
                borderStyle: 'dashed',
                color: token.colorTextTertiary,
              }}
            >
              {NODE_PROGRESS_LABELS.skipped}
            </Tag>
          </li>
        </ul>
      </div>
      <div
        ref={wrapperRef}
        style={{
          position: 'relative',
          height: 460,
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: 8,
          overflow: 'hidden',
        }}
        onMouseMove={(event) => {
          const rect = wrapperRef.current?.getBoundingClientRect();
          if (!rect) {
            return;
          }
          setPointer({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }}
      >
        {detail.nodes.length === 0 ? (
          <Empty style={{ paddingTop: 140 }} description="暂无流程节点" />
        ) : (
          <Suspense
            fallback={
              <div style={{ padding: 32, textAlign: 'center' }}>
                <Spin />
              </div>
            }
          >
            <FlowCanvas
              ref={canvasRef}
              mode="view"
              workflow={detail.definition}
              form={form}
              nodeStates={marks?.nodeStates}
              traversedEdgeIds={marks?.traversedEdgeIds}
              dimmedNodeIds={marks?.dimmedNodeIds}
              dimmedEdgeIds={marks?.dimmedEdgeIds}
              createNode={dummyCreateNode}
              onNodeHover={(nodeId) => setHoveredNodeId(nodeId)}
            />
          </Suspense>
        )}
        {hoveredNode ? (
          <div
            role="tooltip"
            style={{
              position: 'absolute',
              left: Math.min(Math.max(pointer.x + 12, 8), 420),
              top: Math.max(pointer.y + 12, 8),
              zIndex: 10,
              maxWidth: 300,
              padding: '8px 10px',
              borderRadius: 6,
              background: token.colorBgSpotlight,
              color: token.colorTextLightSolid,
              fontSize: 12,
              lineHeight: '20px',
              whiteSpace: 'pre-wrap',
              pointerEvents: 'none',
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              {hoveredNode.node.name}
              <Tag
                style={{
                  marginInlineStart: 6,
                  marginInlineEnd: 0,
                  ...(hoveredNode.state === 'active'
                    ? {
                        color: token.colorPrimary,
                        background: token.colorPrimaryBg,
                        borderColor: token.colorPrimaryBorder,
                      }
                    : {}),
                }}
                color={
                  hoveredNode.state === 'done'
                    ? 'success'
                    : hoveredNode.state === 'active'
                      ? undefined
                      : 'default'
                }
              >
                {NODE_PROGRESS_LABELS[hoveredNode.state]}
              </Tag>
            </div>
            <div>{hoverText(hoveredNode) || DASH}</div>
          </div>
        ) : null}
      </div>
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
    <div style={{ padding: 16, textAlign: 'center' }}>
      <Spin />
      <div
        style={{
          marginTop: 8,
          fontSize: 13,
          color: token.colorTextTertiary,
        }}
      >
        正在加载流转记录…
      </div>
    </div>
  ) : (
    <FlowRecordTable rows={detail.records} />
  );

  return (
    <Modal
      open={open}
      title="审批进度"
      width="min(1080px, 92vw)"
      getContainer={getContainer}
      onCancel={onCancel}
      mask={{ closable: false }}
      footer={null}
      destroyOnHidden
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'nodes', label: '流程节点', children: nodesPanel },
          { key: 'records', label: '流转记录', children: recordsPanel },
        ]}
      />
    </Modal>
  );
}
