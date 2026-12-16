import { CloseOutlined, FilterOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Spin,
  Tabs,
  Tooltip,
  theme,
} from 'antd';
import type { UIEvent } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APP_BATCH_SIZE } from '../../engine/constants';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { isColumnSourceValid } from '../../engine/rules/listColumns';
import { ledgerService } from '../../engine/service';
import type {
  RuntimeMeta,
  ServiceError,
  WorkflowDocPage,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { ConfigSnapshot, LedgerRecord } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import StatusTag from '../../shared/workflow/StatusTag';
import AppWorkflowFilterDrawer from './AppWorkflowFilterDrawer';
import {
  APP_WORKFLOW_TABS,
  type AppWorkflowFilters,
  buildAppWorkflowDocQuery,
  EMPTY_APP_WORKFLOW_FILTERS,
  normalizeWorkflowTab,
  workflowCardFields,
} from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { getPhoneContainer } from './phoneContainer';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

const LOADING_TEXT = '正在加载列表…';
const FIRST_FAIL_TEXT = '列表加载失败，请重新加载';
const NO_MORE_TEXT = '没有更多了';
const APPEND_FAIL_TEXT = '加载更多失败，请重试';

interface CardExtras {
  snapshot: ConfigSnapshot | null;
  record: LedgerRecord | null;
  currentVersion: number;
}

const EMPTY_TAB_COUNTS: WorkflowDocPage['tabCounts'] = {
  draft: 0,
  started: 0,
  todo: 0,
  done: 0,
  all: 0,
};

function rowKeyOf(row: WorkflowDocRow): string {
  return `${row.ledgerId}:${row.recordId}`;
}

function formatCount(count: number): string {
  return count > 999 ? '999+' : String(count);
}

/**
 * APP 任务列表（Q05 第 1 节，替换原 AppTodoPage 占位）：
 * 页头「任务列表」+「筛选」；五个页签带数量角标并支持 ?tab=；
 * 卡片按 ops 进入审批页或详情；下拉刷新、上拉加载更多；右下角「+」选择台账新增。
 */
export default function AppTodoPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const [activeTab, setActiveTab] = useState<WorkflowDocTab>(() =>
    normalizeWorkflowTab(new URLSearchParams(location.search).get('tab')),
  );
  const [appliedFilters, setAppliedFilters] = useState<AppWorkflowFilters>(
    EMPTY_APP_WORKFLOW_FILTERS,
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const [rows, setRows] = useState<WorkflowDocRow[]>([]);
  const [extras, setExtras] = useState<Record<string, CardExtras>>({});
  const [total, setTotal] = useState(0);
  const [tabCounts, setTabCounts] =
    useState<WorkflowDocPage['tabCounts']>(EMPTY_TAB_COUNTS);
  const [loadedPage, setLoadedPage] = useState(0);
  const [firstLoading, setFirstLoading] = useState(true);
  const [firstError, setFirstError] = useState<ServiceError>();
  const [appendLoading, setAppendLoading] = useState(false);
  const [appendError, setAppendError] = useState<ServiceError>();
  const [refreshTick, setRefreshTick] = useState(0);
  const [pullRefreshing, setPullRefreshing] = useState(false);

  const requestSeq = useRef(0);
  const appendBusy = useRef(false);
  const metaCache = useRef<Map<string, RuntimeMeta | null>>(new Map());

  useEffect(() => {
    metaCache.current.clear();
  }, [currentUserId]);

  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const addLedgersReq = useServiceRequest(
    () =>
      addOpen
        ? ledgerService.listAddableWorkflowLedgers('app')
        : Promise.resolve(null),
    [addOpen, currentUserId],
  );

  const optionSources = sourcesReq.data ?? [];
  const users = usersReq.data ?? [];
  const depts = deptsReq.data ?? [];

  const loadExtras = useCallback(
    async (pageRows: WorkflowDocRow[]): Promise<Record<string, CardExtras>> => {
      const codes = Array.from(
        new Set(pageRows.map((row) => row.ledgerCode).filter(Boolean)),
      );
      await Promise.all(
        codes.map(async (code) => {
          if (metaCache.current.has(code)) {
            return;
          }
          try {
            const meta = await ledgerService.getRuntimeMeta(code, 'app');
            metaCache.current.set(code, meta);
          } catch {
            metaCache.current.set(code, null);
          }
        }),
      );
      const entries = await Promise.all(
        pageRows.map(async (row) => {
          const meta = metaCache.current.get(row.ledgerCode) ?? null;
          const snapshot = meta?.version.snapshot ?? null;
          const hasAppColumns = snapshot
            ? snapshot.list.columns.some(
                (column) =>
                  column.appStyle !== 'hidden' &&
                  isColumnSourceValid(column.ref, snapshot.form),
              )
            : false;
          let record: LedgerRecord | null = null;
          if (snapshot && hasAppColumns) {
            try {
              const view = await ledgerService.getWorkflowRecordView(
                row.ledgerId,
                row.recordId,
                'app',
              );
              record = view.record;
            } catch {
              record = null;
            }
          }
          const extra: CardExtras = {
            snapshot,
            record,
            currentVersion: meta?.ledger.currentVersion ?? 0,
          };
          return [rowKeyOf(row), extra] as const;
        }),
      );
      const result: Record<string, CardExtras> = {};
      for (const [key, value] of entries) {
        result[key] = value;
      }
      return result;
    },
    [],
  );

  useEffect(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    appendBusy.current = false;
    setFirstLoading(true);
    setFirstError(undefined);
    setAppendLoading(false);
    setAppendError(undefined);
    setRows([]);
    setExtras({});
    setTotal(0);
    setLoadedPage(0);
    ledgerService
      .listWorkflowDocs(
        buildAppWorkflowDocQuery({
          tab: activeTab,
          page: 1,
          pageSize: APP_BATCH_SIZE,
          filters: appliedFilters,
        }),
      )
      .then(
        async (page) => {
          const loadedExtras = await loadExtras(page.rows);
          if (requestSeq.current !== seq) {
            return;
          }
          setRows(page.rows);
          setExtras(loadedExtras);
          setTotal(page.total);
          setTabCounts(page.tabCounts);
          setLoadedPage(1);
          setFirstLoading(false);
          setPullRefreshing(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setFirstError(failure);
          setFirstLoading(false);
          setPullRefreshing(false);
        },
      );
  }, [activeTab, appliedFilters, refreshTick, currentUserId, loadExtras]);

  const hasMore = rows.length < total;

  const loadMore = useCallback(() => {
    if (appendBusy.current || firstLoading || !hasMore) {
      return;
    }
    const nextPage = loadedPage + 1;
    const seq = requestSeq.current;
    appendBusy.current = true;
    setAppendLoading(true);
    setAppendError(undefined);
    ledgerService
      .listWorkflowDocs(
        buildAppWorkflowDocQuery({
          tab: activeTab,
          page: nextPage,
          pageSize: APP_BATCH_SIZE,
          filters: appliedFilters,
        }),
      )
      .then(
        async (page) => {
          const loadedExtras = await loadExtras(page.rows);
          if (requestSeq.current !== seq) {
            return;
          }
          appendBusy.current = false;
          setRows((previous) => [...previous, ...page.rows]);
          setExtras((previous) => ({ ...previous, ...loadedExtras }));
          setTotal(page.total);
          setTabCounts(page.tabCounts);
          setLoadedPage(nextPage);
          setAppendLoading(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          appendBusy.current = false;
          setAppendError(failure);
          setAppendLoading(false);
        },
      );
  }, [
    activeTab,
    appliedFilters,
    firstLoading,
    hasMore,
    loadedPage,
    loadExtras,
  ]);

  const refresh = () => {
    setRefreshTick((value) => value + 1);
  };

  const handlePullRefresh = () => {
    if (pullRefreshing || firstLoading) {
      return;
    }
    setPullRefreshing(true);
    refresh();
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight > 64) {
      return;
    }
    if (!hasMore || appendError || appendLoading || firstLoading) {
      return;
    }
    loadMore();
  };

  const handleTabChange = (next: WorkflowDocTab) => {
    if (next === activeTab) {
      return;
    }
    setActiveTab(next);
    navigate(`/lowcode-engine/app/workflow/todo?tab=${next}`, {
      replace: true,
    });
  };

  const openCard = (row: WorkflowDocRow) => {
    if (row.ops.includes('approve') && row.taskId) {
      navigate(
        `/lowcode-engine/app/workflow/approval/${row.ledgerCode}/${row.recordId}?taskId=${encodeURIComponent(
          row.taskId,
        )}&ledgerName=${encodeURIComponent(row.ledgerName)}`,
      );
      return;
    }
    navigate(
      `/lowcode-engine/app/ledger/${row.ledgerCode}/record/${row.recordId}`,
    );
  };

  const openAddLedger = (ledgerCode: string) => {
    setAddOpen(false);
    navigate(`/lowcode-engine/app/ledger/${ledgerCode}?create=1`);
  };

  const displayCtxOf = (extra: CardExtras | undefined): DisplayCtx | null => {
    if (!extra) {
      return null;
    }
    return {
      users,
      depts,
      currentVersion: extra.currentVersion,
      optionSources,
      statusSourceId: extra.snapshot?.workflow.statusSourceId,
    };
  };

  const cards = useMemo(() => {
    return rows.map((row) => {
      const extra = extras[rowKeyOf(row)];
      const fields = workflowCardFields({
        row,
        snapshot: extra?.snapshot ?? null,
        record: extra?.record ?? null,
        ctx: displayCtxOf(extra),
      });
      return { row, fields };
    });
  }, [rows, extras, optionSources, users, depts]);

  const nodeTag = (name: string) => (
    <span
      title={name}
      style={{
        display: 'inline-block',
        maxWidth: 140,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        padding: '0 8px',
        fontSize: 13,
        lineHeight: '22px',
        color: token.colorPrimary,
        background: token.colorPrimaryBg,
        borderRadius: 6,
        verticalAlign: 'middle',
      }}
    >
      {name}
    </span>
  );

  const body = firstLoading ? (
    <div style={{ padding: '32px 0', textAlign: 'center' }}>
      <Spin />
      <div
        style={{ marginTop: 12, fontSize: 13, color: token.colorTextTertiary }}
      >
        {LOADING_TEXT}
      </div>
    </div>
  ) : firstError ? (
    <div style={{ padding: '32px 0', textAlign: 'center' }}>
      <div
        style={{
          color: token.colorError,
          fontSize: 13,
          marginBottom: 12,
        }}
      >
        {FIRST_FAIL_TEXT}
      </div>
      <Button style={TEXT_BUTTON_STYLE} onClick={refresh}>
        重新加载
      </Button>
    </div>
  ) : cards.length === 0 ? (
    <Empty
      description={
        activeTab === 'todo'
          ? '暂无待办任务'
          : activeTab === 'done'
            ? '暂无已办任务'
            : '当前页签暂无单据'
      }
      style={{ padding: '32px 0' }}
    />
  ) : (
    <div style={{ padding: '12px 12px 64px' }}>
      {cards.map(({ row, fields }) => {
        const canApprove = row.ops.includes('approve') && Boolean(row.taskId);
        return (
          <Card
            key={rowKeyOf(row)}
            size="small"
            style={{
              marginBottom: 12,
              borderRadius: 8,
              border: 'none',
              boxShadow: token.boxShadowTertiary,
            }}
            styles={{ body: { padding: 0 } }}
          >
            <button
              type="button"
              aria-label={`${canApprove ? '审批' : '查看'} ${row.title}`}
              title={row.title}
              onClick={() => openCard(row)}
              style={{
                display: 'block',
                width: '100%',
                padding: 12,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                color: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    fontSize: 16,
                    fontWeight: 600,
                    lineHeight: '22px',
                    color: token.colorText,
                    wordBreak: 'break-word',
                  }}
                >
                  {row.title}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: 4,
                    flexShrink: 0,
                    flexWrap: 'wrap',
                    maxWidth: '55%',
                  }}
                >
                  {row.currentNodeName ? nodeTag(row.currentNodeName) : null}
                  <StatusTag
                    status={row.status?.optionId}
                    info={
                      row.status
                        ? { label: row.status.label, color: row.status.color }
                        : null
                    }
                  />
                </div>
              </div>
              {fields.map((field) => (
                <div
                  key={field.key}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 4,
                    marginTop: 8,
                    fontSize: 13,
                    lineHeight: '20px',
                    color: token.colorTextSecondary,
                  }}
                >
                  <span style={{ flex: '0 0 auto' }}>{`${field.label}：`}</span>
                  {field.status ? (
                    <StatusTag
                      status={row.status?.optionId}
                      info={field.status}
                    />
                  ) : (
                    <span
                      title={field.value}
                      style={{ minWidth: 0, overflowWrap: 'anywhere' }}
                    >
                      {field.value}
                    </span>
                  )}
                </div>
              ))}
            </button>
          </Card>
        );
      })}
      {appendError ? (
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <Button
            type="link"
            style={TEXT_BUTTON_STYLE}
            onClick={() => {
              setAppendError(undefined);
              loadMore();
            }}
          >
            {APPEND_FAIL_TEXT}
          </Button>
        </div>
      ) : hasMore ? (
        <div style={{ textAlign: 'center', padding: '12px 0' }}>
          <Button
            loading={appendLoading}
            style={TEXT_BUTTON_STYLE}
            onClick={loadMore}
          >
            {appendLoading ? '加载中…' : '加载更多'}
          </Button>
        </div>
      ) : (
        <div
          style={{
            textAlign: 'center',
            padding: '12px 0',
            color: token.colorTextQuaternary,
            fontSize: 12,
          }}
        >
          {NO_MORE_TEXT}
        </div>
      )}
    </div>
  );

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title="任务列表"
        onBack={() => navigate('/lowcode-engine/app')}
        onContentScroll={handleScroll}
        pullRefresh={{
          refreshing: pullRefreshing,
          onRefresh: handlePullRefresh,
        }}
        extra={
          <Button
            type="text"
            icon={<FilterOutlined />}
            style={{
              ...TEXT_BUTTON_STYLE,
              paddingInline: 12,
              borderRadius: 18,
              color: token.colorPrimary,
              background: token.colorBgContainer,
            }}
            onClick={() => setFilterOpen(true)}
          >
            筛选
          </Button>
        }
        overlay={
          !firstLoading && !firstError ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 5,
                pointerEvents: 'none',
              }}
            >
              <Tooltip title="新增">
                <Button
                  type="primary"
                  shape="circle"
                  icon={<PlusOutlined />}
                  aria-label="新增"
                  style={{
                    position: 'absolute',
                    right: 16,
                    bottom: 16,
                    width: 48,
                    height: 48,
                    pointerEvents: 'auto',
                    boxShadow: token.boxShadowSecondary,
                  }}
                  onClick={() => setAddOpen(true)}
                />
              </Tooltip>
            </div>
          ) : undefined
        }
      >
        <Tabs
          className="lc-app-workflow-tabs"
          activeKey={activeTab}
          onChange={(key) => handleTabChange(key as WorkflowDocTab)}
          tabBarGutter={0}
          tabBarStyle={{
            margin: 0,
            padding: '0 4px',
            position: 'sticky',
            top: 0,
            zIndex: 3,
            background: token.colorBgContainer,
          }}
          items={APP_WORKFLOW_TABS.map((tab) => {
            const active = tab.key === activeTab;
            const count = tabCounts[tab.key] ?? 0;
            return {
              key: tab.key,
              label: (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    fontSize: 13,
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  {tab.label}
                  <span
                    style={{
                      display: 'inline-block',
                      minWidth: 14,
                      height: 16,
                      lineHeight: '16px',
                      padding: '0 3px',
                      borderRadius: 8,
                      fontSize: 12,
                      textAlign: 'center',
                      fontVariantNumeric: 'tabular-nums',
                      color: active
                        ? token.colorTextLightSolid
                        : token.colorTextSecondary,
                      background: active
                        ? token.colorPrimary
                        : token.colorFillTertiary,
                    }}
                  >
                    {formatCount(count)}
                  </span>
                </span>
              ),
            };
          })}
        />
        {body}
      </PhoneFrame>

      <AppWorkflowFilterDrawer
        open={filterOpen}
        value={appliedFilters}
        onApply={(next) => {
          setAppliedFilters(next);
          setFilterOpen(false);
        }}
        onClose={() => setFilterOpen(false)}
      />

      <Drawer
        open={addOpen}
        placement="bottom"
        size="62%"
        title="选择台账"
        onClose={() => setAddOpen(false)}
        closable={false}
        extra={
          <Button
            type="text"
            aria-label="关闭选择台账"
            icon={<CloseOutlined />}
            style={ICON_BUTTON_STYLE}
            onClick={() => setAddOpen(false)}
          />
        }
        getContainer={getPhoneContainer}
        rootStyle={{ position: 'absolute', inset: 0 }}
      >
        {addLedgersReq.error ? (
          <Alert
            type="error"
            showIcon
            title="可选台账加载失败"
            description={addLedgersReq.error.message}
            action={
              <Button size="small" onClick={addLedgersReq.reload}>
                重新加载
              </Button>
            }
          />
        ) : addLedgersReq.loading ? (
          <div style={{ padding: 16, textAlign: 'center' }}>
            <Spin />
            <div
              style={{
                marginTop: 8,
                fontSize: 13,
                color: token.colorTextTertiary,
              }}
            >
              正在加载可选台账…
            </div>
          </div>
        ) : (addLedgersReq.data ?? []).length === 0 ? (
          <Empty description="暂无可新增的审批台账，请先确认台账已发布并启用审批" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(addLedgersReq.data ?? []).map((item) => (
              <Button
                key={item.ledgerCode}
                block
                onClick={() => openAddLedger(item.ledgerCode)}
                style={{
                  minHeight: 52,
                  height: 'auto',
                  padding: '0 12px',
                  borderColor: token.colorBorderSecondary,
                  background: token.colorBgContainer,
                  color: token.colorText,
                  fontSize: 14,
                  textAlign: 'left',
                }}
              >
                {item.ledgerName}
              </Button>
            ))}
          </div>
        )}
      </Drawer>
    </PageContainer>
  );
}
