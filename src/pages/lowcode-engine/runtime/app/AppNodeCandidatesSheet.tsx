import { CheckOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Drawer,
  Empty,
  type GlobalToken,
  Spin,
  Tag,
  theme,
} from 'antd';
import type { UIEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { ServiceError } from '../../engine/serviceContract';
import type { ID } from '../../engine/types';
import {
  APP_CANDIDATE_PAGE_SIZE,
  AVATAR_PALETTE,
  type CandidateRow,
  candidateSubtitle,
  mergeCandidateRows,
  surnameOf,
} from './appWorkflow';
import { getPhoneContainer } from './phoneContainer';
import { BLOCK_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

export interface AppNodeCandidatesSheetProps {
  open: boolean;
  ledgerId: ID;
  recordId: ID;
  nodeId: ID;
  nodeName: string;
  /** 进度节点上已算好的候选人数，用于首批加载前显示 */
  initialTotal?: number | null;
  onClose(): void;
}

function avatarColor(userId: string, token: GlobalToken): string {
  let sum = 0;
  for (const char of userId) {
    sum += char.codePointAt(0) ?? 0;
  }
  const key = AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
  return token[key];
}

/**
 * APP「可参与审批人员」底部面板（Q05 第 3 节）：
 * 标题「{节点名} · 可参与审批人员」+ 人数；每行姓氏圆标、姓名、部门 · 岗位、「符合条件」；
 * 上滑加载更多（按 userId 去重），底部「关闭」；openToAll 时显示「所有人可办理」。
 */
export default function AppNodeCandidatesSheet({
  open,
  ledgerId,
  recordId,
  nodeId,
  nodeName,
  initialTotal,
  onClose,
}: AppNodeCandidatesSheetProps) {
  const { token } = theme.useToken();
  const [rows, setRows] = useState<CandidateRow[]>([]);
  const [total, setTotal] = useState(initialTotal ?? 0);
  const [openToAll, setOpenToAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ServiceError>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<ServiceError>();
  const [page, setPage] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const requestSeq = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    busy.current = false;
    setRows([]);
    setTotal(initialTotal ?? 0);
    setOpenToAll(false);
    setLoading(true);
    setError(undefined);
    setLoadingMore(false);
    setLoadMoreError(undefined);
    setPage(0);
    ledgerService
      .listNodeCandidates({
        ledgerId,
        recordId,
        nodeId,
        terminal: 'app',
        page: 1,
        pageSize: APP_CANDIDATE_PAGE_SIZE,
      })
      .then(
        (result) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setRows(mergeCandidateRows([], result.rows));
          setTotal(result.total);
          setOpenToAll(result.openToAll);
          setPage(1);
          setLoading(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setError(failure);
          setLoading(false);
        },
      );
  }, [open, ledgerId, recordId, nodeId, initialTotal, reloadTick]);

  const hasMore = rows.length < total;

  const loadMore = useCallback(() => {
    if (busy.current || loading || !hasMore || openToAll) {
      return;
    }
    const nextPage = page + 1;
    const seq = requestSeq.current;
    busy.current = true;
    setLoadingMore(true);
    setLoadMoreError(undefined);
    ledgerService
      .listNodeCandidates({
        ledgerId,
        recordId,
        nodeId,
        terminal: 'app',
        page: nextPage,
        pageSize: APP_CANDIDATE_PAGE_SIZE,
      })
      .then(
        (result) => {
          if (requestSeq.current !== seq) {
            return;
          }
          busy.current = false;
          setRows((previous) => mergeCandidateRows(previous, result.rows));
          setTotal(result.total);
          setOpenToAll(result.openToAll);
          setPage(nextPage);
          setLoadingMore(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          busy.current = false;
          setLoadMoreError(failure);
          setLoadingMore(false);
        },
      );
  }, [hasMore, ledgerId, loading, nodeId, openToAll, page, recordId]);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight > 48) {
      return;
    }
    if (!hasMore || loadingMore || loadMoreError) {
      return;
    }
    loadMore();
  };

  return (
    <Drawer
      open={open}
      placement="bottom"
      size="82%"
      title={
        <span style={{ fontSize: 16, fontWeight: 600 }}>
          {`${nodeName} · 可参与审批人员`}
        </span>
      }
      extra={
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0 8px',
            lineHeight: '22px',
            borderRadius: 11,
            background: token.colorPrimaryBg,
            color: token.colorPrimary,
            fontSize: 13,
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {`${total} 人`}
        </span>
      }
      onClose={onClose}
      closable={false}
      getContainer={getPhoneContainer}
      rootStyle={{ position: 'absolute', inset: 0 }}
      footer={
        <Button
          block
          type="primary"
          style={BLOCK_BUTTON_STYLE}
          onClick={onClose}
        >
          关闭
        </Button>
      }
    >
      {loading ? (
        <div style={{ padding: '32px 0', textAlign: 'center' }}>
          <Spin />
          <div
            style={{
              marginTop: 12,
              fontSize: 13,
              color: token.colorTextTertiary,
            }}
          >
            正在加载可参与审批人员…
          </div>
        </div>
      ) : error ? (
        <Alert
          type="error"
          showIcon
          title="可参与审批人员加载失败"
          description={error.message}
          action={
            <Button size="small" onClick={() => setReloadTick((v) => v + 1)}>
              重新加载
            </Button>
          }
        />
      ) : openToAll ? (
        <Empty description="所有人可办理" style={{ padding: '32px 0' }} />
      ) : rows.length === 0 ? (
        <Empty
          description="暂无可参与审批人员，可能是审批人员尚未配置或交集为空"
          style={{ padding: '32px 0' }}
        />
      ) : (
        <div
          className="lc-app-candidate-list"
          onScroll={handleScroll}
          style={{ height: '100%', overflowY: 'auto' }}
        >
          {rows.map((row, index) => (
            <div
              key={row.userId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                minHeight: 60,
                padding: '8px 0',
                borderBottom:
                  index === rows.length - 1
                    ? 'none'
                    : `1px solid ${token.colorSplit}`,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: avatarColor(row.userId, token),
                  color: token.colorTextLightSolid,
                  fontSize: 16,
                  fontWeight: 500,
                  flex: '0 0 auto',
                }}
              >
                {surnameOf(row.name)}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  title={row.name}
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: token.colorText,
                    lineHeight: '22px',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {row.name}
                </div>
                <div
                  style={{
                    marginTop: 4,
                    fontSize: 12,
                    color: token.colorTextTertiary,
                    lineHeight: '18px',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {candidateSubtitle(row.deptName, row.postNames)}
                </div>
              </div>
              <Tag
                color="success"
                icon={<CheckOutlined />}
                style={{ marginInlineEnd: 0, flex: '0 0 auto' }}
              >
                符合条件
              </Tag>
            </div>
          ))}
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            {loadMoreError ? (
              <Button
                type="link"
                style={TEXT_BUTTON_STYLE}
                onClick={() => {
                  setLoadMoreError(undefined);
                  loadMore();
                }}
              >
                加载更多失败，请重试
              </Button>
            ) : hasMore ? (
              <Button
                type="link"
                loading={loadingMore}
                style={TEXT_BUTTON_STYLE}
                onClick={loadMore}
              >
                {loadingMore ? '加载中…' : '往下滑动加载更多'}
              </Button>
            ) : (
              <span style={{ color: token.colorTextQuaternary, fontSize: 12 }}>
                没有更多了
              </span>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}
