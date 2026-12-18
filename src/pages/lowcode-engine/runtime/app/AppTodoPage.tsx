import { CloseOutlined, FilterOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate } from '@umijs/max';
import {
  Alert,
  Badge,
  Button,
  Drawer,
  Empty,
  Spin,
  Tooltip,
  theme,
} from 'antd';
import type { UIEvent } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APP_BATCH_SIZE } from '../../engine/constants';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { isColumnSourceValid } from '../../engine/rules/listColumns';
import { buildWorkflowCardModel } from '../../engine/rules/workflowCard';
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
import WorkflowDocCard from '../../shared/workflowList/WorkflowDocCard';
import AppFilterChips from './AppFilterChips';
import AppWorkflowFilterDrawer from './AppWorkflowFilterDrawer';
import AppWorkflowTabs from './AppWorkflowTabs';
import {
  type AppWorkflowFilters,
  buildAppWorkflowDocQuery,
  EMPTY_APP_WORKFLOW_FILTERS,
  normalizeWorkflowTab,
} from './appWorkflow';
import { removeWorkflowFilter, workflowFilterChips } from './filterChipModel';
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
  const filterChips = useMemo(
    () => workflowFilterChips(appliedFilters, { users, optionSources }),
    [appliedFilters, users, optionSources],
  );
  const filterActive = filterChips.length > 0;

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
      const model = buildWorkflowCardModel({
        row,
        snapshot: extra?.snapshot ?? null,
        record: extra?.record ?? null,
        ctx: displayCtxOf(extra),
      });
      return { row, model };
    });
  }, [rows, extras, optionSources, users, depts]);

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
    <div
      data-testid="app-todo-list"
      style={{
        paddingTop: 12,
        paddingLeft: 12,
        paddingBottom: 88,
        paddingRight: 72,
      }}
    >
      {cards.map(({ row, model }) => {
        const canApprove = row.ops.includes('approve') && Boolean(row.taskId);
        return (
          <WorkflowDocCard
            key={rowKeyOf(row)}
            model={model}
            currentNodeName={row.currentNodeName}
            status={row.status}
            pendingOperationKey={row.pendingOperationKey}
            onOpen={() => openCard(row)}
            ariaVerb={canApprove ? '审批' : '查看'}
          />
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
            aria-pressed={filterActive}
            style={{
              ...TEXT_BUTTON_STYLE,
              paddingInline: 12,
              borderRadius: 18,
              color: filterActive
                ? token.colorTextLightSolid
                : token.colorPrimary,
              background: filterActive
                ? token.colorPrimaryActive
                : token.colorBgContainer,
              boxShadow: filterActive
                ? `0 0 0 2px ${token.colorPrimaryBorder}`
                : undefined,
            }}
            onClick={() => setFilterOpen(true)}
          >
            筛选
            {filterActive ? (
              <Badge count={filterChips.length} size="small" />
            ) : null}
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
        <AppWorkflowTabs
          activeKey={activeTab}
          tabCounts={tabCounts}
          onChange={handleTabChange}
        />
        <AppFilterChips
          chips={filterChips}
          onRemove={(key) =>
            setAppliedFilters((previous) => removeWorkflowFilter(previous, key))
          }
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
