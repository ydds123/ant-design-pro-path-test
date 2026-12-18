import { InfoCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Table,
  type TableColumnsType,
  type TableProps,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { resolveCategoryNodes } from '../../engine/rules/category';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  formatFieldValue,
  formatSystemValue,
} from '../../engine/rules/fieldDisplay';
import {
  fieldName,
  filterableRefs,
  refKey,
} from '../../engine/rules/listColumns';
import {
  buildWorkflowLedgerQuery,
  EMPTY_WORKFLOW_FLOW_FILTERS,
  hasWorkflowFlowFilters,
  type WorkflowFlowFilters,
} from '../../engine/rules/workflowLedgerQuery';
import { ledgerService } from '../../engine/service';
import type {
  FilterValue,
  RuntimeMeta,
  ServiceError,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { FieldConfig, ID, LedgerRecord } from '../../engine/types';
import { FilterControl } from '../../shared/filters/FilterControl';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import { buildStatusFilterOptions } from '../../shared/filters/statusOptions';
import { DASH } from '../../shared/format';
import { recordLabel } from '../../shared/recordLabel';
import { useServiceRequest } from '../../shared/useServiceRequest';
import StatusTag from '../../shared/workflow/StatusTag';
import { EMPTY_TAB_COUNTS } from '../../shared/workflowList/tabs';
import WorkflowFilters from '../../shared/workflowList/WorkflowFilters';
import WorkflowRowActions from '../../shared/workflowList/WorkflowRowActions';
import WorkflowTabs from '../../shared/workflowList/WorkflowTabs';
import { workflowColumns } from '../../shared/workflowList/workflowColumns';
import { useFillHeight } from '../../workbench/layout';
import CategorySider from './CategorySider';
import RecordFormDrawer, { type RecordFormMode } from './RecordFormDrawer';
import './ledger.css';

const VERSION_TIP =
  '主数据最后保存时的配置版本；「当前」＝已按最新配置保存，「历史」＝配置更新后尚未重存。';
const EMPTY_FILTERED = '未找到符合条件的单据，可调整筛选条件或重置后重试';
const EMPTY_TAB = '当前页签暂无单据';

function textOf(value: string): string {
  return value === DASH ? DASH : value;
}

/** 文本超过 20 字显示前 20 字加「…」，悬浮或聚焦显示全文（PRD 4.1）。 */
function LongText({ text }: { text: string }) {
  const chars = Array.from(text);
  if (chars.length <= 20) {
    return <>{textOf(text)}</>;
  }
  return (
    <Tooltip title={text}>
      <button
        type="button"
        style={{
          border: 'none',
          background: 'none',
          padding: 0,
          font: 'inherit',
          color: 'inherit',
          cursor: 'help',
        }}
      >
        {`${chars.slice(0, 20).join('')}…`}
      </button>
    </Tooltip>
  );
}

export interface ApprovalLedgerViewProps {
  code: string;
  meta: RuntimeMeta;
  onMetaReload: () => void;
}

/**
 * 涉及审批的 Web 台账列表（契约 v2.4）：
 * 台账配置的筛选项 + 流程筛选三项、五页签（默认我的待办）、
 * 台账业务列 + 固定流程列（业务列已有 sys:status 时不重复加流程状态列）、按 ops 渲染的行操作；
 * 仅「我的暂存」有行勾选与批量删除；新增按权限显示；分类树照旧作用于当前页签。
 */
export default function ApprovalLedgerView({
  code,
  meta,
  onMetaReload,
}: ApprovalLedgerViewProps) {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const snapshot = meta.version.snapshot;
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const fill = useFillHeight<HTMLDivElement>();
  const [tableEl, setTableEl] = useState<HTMLDivElement | null>(null);
  const [tableAreaHeight, setTableAreaHeight] = useState(0);

  const [activeTab, setActiveTab] = useState<WorkflowDocTab>('todo');
  const [flowFormFilters, setFlowFormFilters] = useState<WorkflowFlowFilters>(
    EMPTY_WORKFLOW_FLOW_FILTERS,
  );
  const [flowAppliedFilters, setFlowAppliedFilters] =
    useState<WorkflowFlowFilters>(EMPTY_WORKFLOW_FLOW_FILTERS);
  const [ledgerFormFilters, setLedgerFormFilters] = useState<
    Record<string, FilterValue>
  >({});
  const [ledgerAppliedFilters, setLedgerAppliedFilters] = useState<
    Record<string, FilterValue>
  >({});
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState({
    refKey: refKey(snapshot.list.defaultSort.ref),
    order: snapshot.list.defaultSort.order,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(snapshot.list.pageSize);
  const [filterErrors, setFilterErrors] = useState<Record<string, string>>({});
  const [expandedFilters, setExpandedFilters] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedIds, setSelectedIds] = useState<ID[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<RecordFormMode>('create');
  const [editing, setEditing] = useState<LedgerRecord | null>(null);
  const [editingErrors, setEditingErrors] = useState<Record<ID, string>>({});

  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const filtersReq = useServiceRequest(
    () => ledgerService.listWorkflowDocFilters('web', meta.ledger.id),
    [meta.ledger.id, currentUserId, refreshTick],
  );
  const filtersKey = JSON.stringify(ledgerAppliedFilters);
  const flowKey = JSON.stringify(flowAppliedFilters);
  const listReq = useServiceRequest(
    () =>
      ledgerService.listWorkflowDocs(
        buildWorkflowLedgerQuery({
          tab: activeTab,
          terminal: 'web',
          ledgerId: meta.ledger.id,
          category,
          filters: ledgerAppliedFilters,
          sort,
          flowFilters: flowAppliedFilters,
          page,
          pageSize,
        }),
      ),
    [
      activeTab,
      meta.ledger.id,
      category,
      filtersKey,
      flowKey,
      sort.refKey,
      sort.order,
      page,
      pageSize,
      currentUserId,
      refreshTick,
    ],
  );
  const countsReq = useServiceRequest(
    () =>
      ledgerService.getCategoryCounts({
        ledgerId: meta.ledger.id,
        terminal: 'web',
      }),
    [meta.ledger.id, refreshTick],
  );

  const optionSources = sourcesReq.data ?? [];
  const resolved = useMemo(
    () => (snapshot ? resolveCategoryNodes(snapshot, optionSources) : null),
    [snapshot, optionSources],
  );
  const categoryConfig = snapshot.list.category ?? null;

  useEffect(() => {
    if (!tableEl) {
      return;
    }
    const update = () => setTableAreaHeight(tableEl.clientHeight);
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(tableEl);
    return () => observer.disconnect();
  }, [tableEl]);

  useEffect(() => {
    if (!resolved) {
      if (category !== 'all') {
        setCategory('all');
      }
      return;
    }
    if (category === 'all' || category === 'uncategorized') {
      return;
    }
    if (!resolved.nodes.some((node) => node.id === category)) {
      setCategory('all');
      message.warning('原分类已失效，可到『未分类』查看并重新归类');
    }
  }, [resolved, category, message]);

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta.ledger.currentVersion,
      optionSources: sourcesReq.data,
      statusSourceId: snapshot.workflow.statusSourceId,
    }),
    [
      usersReq.data,
      deptsReq.data,
      meta.ledger.currentVersion,
      snapshot.workflow.statusSourceId,
      sourcesReq.data,
    ],
  );

  const filterEntries = useMemo(() => {
    return filterableRefs(snapshot.list)
      .map((ref) => ({
        key: refKey(ref),
        spec: filterSpecOf(ref, snapshot.form),
      }))
      .filter((entry) => entry.spec.kind !== 'none');
  }, [snapshot]);

  const allowedOpKeys = meta.allowedOps;
  const hasStatusColumn = snapshot.list.columns.some(
    (column) => column.ref.kind === 'system' && column.ref.key === 'status',
  );
  const ledgerFilterRefs = filterableRefs(snapshot.list);
  const ledgerHasStatusFilter = ledgerFilterRefs.some(
    (ref) => ref.kind === 'system' && ref.key === 'status',
  );
  const ledgerHasNodeFilter = ledgerFilterRefs.some(
    (ref) => ref.kind === 'system' && ref.key === 'taskNodeName',
  );

  const refresh = () => setRefreshTick((value) => value + 1);
  const clearSelection = () => setSelectedIds([]);

  const validateFilters = (): boolean => {
    const errors: Record<string, string> = {};
    for (const entry of filterEntries) {
      const value = ledgerFormFilters[entry.key];
      if (!value) {
        continue;
      }
      if (value.kind === 'numberRange') {
        if (
          (value.min !== undefined && Number.isNaN(value.min)) ||
          (value.max !== undefined && Number.isNaN(value.max))
        ) {
          errors[entry.key] = '请输入有效数值';
          continue;
        }
        if (
          value.min !== undefined &&
          value.max !== undefined &&
          value.min > value.max
        ) {
          errors[entry.key] = '最小值不能大于最大值';
        }
      }
      if (value.kind === 'dateRange') {
        if (value.start && value.end && value.start > value.end) {
          errors[entry.key] =
            entry.spec.kind === 'dateRange'
              ? '开始日期不能晚于结束日期'
              : '开始时间不能晚于结束时间';
        }
      }
    }
    setFilterErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleQuery = () => {
    if (!validateFilters()) {
      return;
    }
    setLedgerAppliedFilters({ ...ledgerFormFilters });
    setFlowAppliedFilters({ ...flowFormFilters });
    setPage(1);
    clearSelection();
    refresh();
  };

  const handleReset = () => {
    setFilterErrors({});
    setLedgerFormFilters({});
    setLedgerAppliedFilters({});
    setFlowFormFilters(EMPTY_WORKFLOW_FLOW_FILTERS);
    setFlowAppliedFilters(EMPTY_WORKFLOW_FLOW_FILTERS);
    setPage(1);
    clearSelection();
    refresh();
  };

  const openCreate = () => {
    setDrawerMode('create');
    setEditing(null);
    setEditingErrors({});
    setDrawerOpen(true);
  };

  const openEdit = async (row: WorkflowDocRow, errors?: Record<ID, string>) => {
    try {
      const record = await ledgerService.getRecord(
        meta.ledger.id,
        row.recordId,
      );
      setDrawerMode('edit');
      setEditing(record);
      setEditingErrors(errors ?? {});
      setDrawerOpen(true);
    } catch (failure) {
      const error = failure as ServiceError;
      message.error(error.message);
      if (error.code === 'FORBIDDEN') {
        onMetaReload();
      }
      if (
        error.code === 'CONFLICT' ||
        error.code === 'FORBIDDEN' ||
        error.code === 'NOT_FOUND'
      ) {
        refresh();
      }
    }
  };

  const handleSubmitRow = (row: WorkflowDocRow) => {
    const label = row.record
      ? recordLabel(row.record, snapshot, displayCtx)
      : '';
    modal.confirm({
      title: '提交审批',
      content: label
        ? `确认提交「${label}」进入审批流程？`
        : '确认提交该记录进入审批流程？',
      okText: '确认提交',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.submitRecord({
            ledgerId: meta.ledger.id,
            recordId: row.recordId,
            terminal: 'web',
          });
          message.success('已提交审批');
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          if (error.code === 'VALIDATION') {
            const next: Record<ID, string> = {};
            for (const issue of error.issues ?? []) {
              if (issue.tab === 'form' && snapshot.form.fields[issue.target]) {
                next[issue.target] = issue.message;
              }
            }
            message.error(error.message);
            if (Object.keys(next).length > 0) {
              await openEdit(row, next);
            }
            return;
          }
          message.error(error.message);
          if (error.code === 'CONFLICT' || error.code === 'FORBIDDEN') {
            onMetaReload();
          }
          if (
            error.code === 'CONFLICT' ||
            error.code === 'FORBIDDEN' ||
            error.code === 'NOT_FOUND'
          ) {
            refresh();
          }
        }
      },
    });
  };

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) {
      return;
    }
    const rows = (listReq.data?.rows ?? []).filter((row) =>
      selectedIds.includes(row.recordId),
    );
    modal.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedIds.length} 条记录？删除后，本记录及其明细将退出业务查询。`,
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          for (const row of rows) {
            await ledgerService.deleteRecord(meta.ledger.id, row.recordId);
          }
          message.success('删除成功');
          if ((listReq.data?.rows.length ?? 0) === rows.length && page > 1) {
            setPage(page - 1);
          }
          clearSelection();
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          message.error(error.message);
          clearSelection();
          if (error.code === 'FORBIDDEN') {
            onMetaReload();
          }
          refresh();
        }
      },
    });
  };

  const columns: TableColumnsType<WorkflowDocRow> = [];
  snapshot.list.columns.forEach((column, index) => {
    const key = refKey(column.ref);
    // 「当前节点」始终在右侧固定流程列中显示，业务列里同名的系统字段不重复渲染。
    if (column.ref.kind === 'system' && column.ref.key === 'taskNodeName') {
      return;
    }
    let name = '—';
    let isTime = false;
    let render: (row: WorkflowDocRow) => ReactNode;
    if (column.ref.kind === 'system') {
      const systemKey = column.ref.key;
      name = fieldName(column.ref, snapshot.form);
      isTime = systemKey === 'createTime' || systemKey === 'updateTime';
      render = (row) => {
        const record = row.record;
        if (systemKey === 'status') {
          return (
            <StatusTag
              status={row.status?.optionId ?? null}
              info={row.status}
              optionSources={optionSources}
              statusSourceId={snapshot.workflow.statusSourceId}
            />
          );
        }
        if (!record) {
          return DASH;
        }
        if (systemKey === 'version') {
          const text = formatSystemValue(systemKey, record, displayCtx);
          if (record.sys.version === null || record.sys.version === undefined) {
            return text;
          }
          return (
            <Tag
              color={
                record.sys.version === displayCtx.currentVersion
                  ? 'blue'
                  : undefined
              }
            >
              {text}
            </Tag>
          );
        }
        return (
          <LongText text={formatSystemValue(systemKey, record, displayCtx)} />
        );
      };
    } else {
      const field = snapshot.form.fields[column.ref.fieldId] as
        | FieldConfig
        | undefined;
      if (!field || field.status !== 'enabled' || field.pendingDelete) {
        return;
      }
      name = field.name;
      isTime = field.type === 'datetime';
      render = (row) => {
        if (!row.record) {
          return DASH;
        }
        return (
          <LongText
            text={formatFieldValue(
              field,
              row.record.values[field.id],
              displayCtx,
            )}
          />
        );
      };
    }
    columns.push({
      key,
      title:
        key === 'sys:version' ? (
          <span>
            {name}
            <Tooltip title={VERSION_TIP}>
              <button
                type="button"
                aria-label="数据版本说明"
                style={{
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  marginInlineStart: 4,
                  cursor: 'help',
                  color: token.colorTextTertiary,
                  lineHeight: 1,
                  verticalAlign: 'middle',
                }}
              >
                <InfoCircleOutlined />
              </button>
            </Tooltip>
          </span>
        ) : (
          name
        ),
      width: column.width,
      fixed: index === 0 && snapshot.list.fixFirstColumn ? 'left' : undefined,
      sorter: isTime,
      sortOrder:
        isTime && sort.refKey === key
          ? sort.order === 'asc'
            ? 'ascend'
            : 'descend'
          : null,
      render: (_value, row) => render(row),
    });
  });
  columns.push(
    ...workflowColumns({
      optionSources,
      variant: 'ledger',
      includeStatus: !hasStatusColumn,
    }),
    {
      key: 'ops',
      title: '操作',
      width: 210,
      fixed: 'right',
      render: (_value, row) => (
        <WorkflowRowActions
          row={row}
          terminal="web"
          onView={(target) =>
            navigate(`/lowcode-engine/ledger/${code}/record/${target.recordId}`)
          }
          onEdit={(target) => void openEdit(target)}
          onSubmit={handleSubmitRow}
          onChanged={refresh}
          onDeleted={() => {
            if ((listReq.data?.rows.length ?? 0) === 1 && page > 1) {
              setPage(page - 1);
            }
          }}
          onMetaReload={onMetaReload}
        />
      ),
    },
  );

  const handleTableChange: TableProps<WorkflowDocRow>['onChange'] = (
    pagination,
    _filters,
    sorter,
    extra,
  ) => {
    if (extra.action === 'sort') {
      const single = Array.isArray(sorter) ? sorter[0] : sorter;
      if (single?.columnKey) {
        const key = String(single.columnKey);
        setSort((previous) => ({
          refKey: key,
          order:
            key === previous.refKey && previous.order === 'asc'
              ? 'desc'
              : 'asc',
        }));
        setPage(1);
        clearSelection();
      } else {
        setSort((previous) => ({
          ...previous,
          order: previous.order === 'asc' ? 'desc' : 'asc',
        }));
        setPage(1);
        clearSelection();
      }
      return;
    }
    if (extra.action === 'paginate') {
      const nextPageSize = pagination.pageSize ?? pageSize;
      if (nextPageSize !== pageSize) {
        setPageSize(nextPageSize);
        setPage(1);
        clearSelection();
        return;
      }
      if (pagination.current && pagination.current !== page) {
        setPage(pagination.current);
        clearSelection();
      }
    }
  };

  const optionFailed = Boolean(
    sourcesReq.error || usersReq.error || deptsReq.error,
  );
  const optionReload = () => {
    if (sourcesReq.error) {
      sourcesReq.reload();
    }
    if (usersReq.error) {
      usersReq.reload();
    }
    if (deptsReq.error) {
      deptsReq.reload();
    }
  };

  const statusFilterOptions = buildStatusFilterOptions(
    filtersReq.data?.statuses ?? [],
    optionSources,
  );
  const hasActiveFilters =
    Object.keys(ledgerAppliedFilters).length > 0 ||
    hasWorkflowFlowFilters(flowAppliedFilters) ||
    category !== 'all';
  const emptyDescription = hasActiveFilters ? EMPTY_FILTERED : EMPTY_TAB;
  const visibleFilterEntries =
    expandedFilters || filterEntries.length <= 4
      ? filterEntries
      : filterEntries.slice(0, 4);
  const pageRows = listReq.data?.rows ?? [];
  const tabCounts = listReq.data?.tabCounts ?? EMPTY_TAB_COUNTS;
  const totalWidth = columns.reduce(
    (sum, column) =>
      sum + (typeof column.width === 'number' ? column.width : 160),
    0,
  );

  return (
    <PageContainer
      pageHeaderRender={() => null}
      childrenContentStyle={{ padding: '12px 24px 16px' }}
    >
      <div
        ref={fill.ref}
        style={{
          display: 'flex',
          alignItems: 'stretch',
          gap: 16,
          height: fill.height,
          minHeight: 0,
        }}
      >
        {categoryConfig?.showTree && resolved ? (
          <CategorySider
            resolved={resolved}
            selected={category}
            counts={countsReq.data ?? []}
            loading={countsReq.loading}
            error={countsReq.error}
            onReload={countsReq.reload}
            showCount={categoryConfig.showCount}
            onSelect={(key) => {
              setCategory(key);
              setPage(1);
              clearSelection();
            }}
          />
        ) : null}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {optionFailed ? (
            <Alert
              type="warning"
              showIcon
              title="选项来源或人员、部门数据加载失败，筛选与显示可能不完整"
              action={
                <Button size="small" onClick={optionReload}>
                  重新加载
                </Button>
              }
            />
          ) : null}
          <Card
            aria-label="筛选查询"
            styles={{ body: { padding: '12px 16px' } }}
          >
            {filtersReq.error ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title="筛选项加载失败，候选可能不完整"
                action={
                  <Button size="small" onClick={filtersReq.reload}>
                    重新加载
                  </Button>
                }
              />
            ) : null}
            <form
              aria-label="筛选查询"
              onSubmit={(event) => {
                event.preventDefault();
                handleQuery();
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  gap: '12px 16px',
                }}
              >
                {visibleFilterEntries.map((entry) => {
                  const controlId = `lc-filter-${entry.key}`;
                  const labelId = `${controlId}-label`;
                  const errorId = `${controlId}-error`;
                  const error = filterErrors[entry.key];
                  return (
                    <div
                      key={entry.key}
                      style={{
                        flex: '1 1 200px',
                        minWidth: 180,
                        maxWidth: 340,
                      }}
                    >
                      <label
                        id={labelId}
                        htmlFor={controlId}
                        style={{
                          display: 'block',
                          marginBottom: 4,
                          color: token.colorText,
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        {entry.spec.label}
                      </label>
                      <FilterControl
                        spec={entry.spec}
                        value={ledgerFormFilters[entry.key]}
                        form={snapshot.form}
                        optionSources={sourcesReq.data}
                        statusSourceId={snapshot.workflow.statusSourceId}
                        controlId={controlId}
                        labelledBy={labelId}
                        describedBy={error ? errorId : undefined}
                        invalid={Boolean(error)}
                        onChange={(value) => {
                          setLedgerFormFilters((previous) => {
                            const next = { ...previous };
                            if (value === undefined) {
                              delete next[entry.key];
                            } else {
                              next[entry.key] = value;
                            }
                            return next;
                          });
                          setFilterErrors((previous) => {
                            const next = { ...previous };
                            delete next[entry.key];
                            return next;
                          });
                        }}
                      />
                      {error ? (
                        <div
                          id={errorId}
                          role="alert"
                          style={{
                            color: token.colorError,
                            fontSize: 12,
                            marginTop: 4,
                          }}
                        >
                          {error}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                <WorkflowFilters
                  value={flowFormFilters}
                  onChange={setFlowFormFilters}
                  filters={filtersReq.data}
                  loading={filtersReq.loading}
                  statusOptions={statusFilterOptions}
                  showKeyword={false}
                  variant="ledger"
                  hideNode={ledgerHasNodeFilter}
                  hideStatus={ledgerHasStatusFilter}
                  idPrefix="lc-approval-query"
                />
                <div
                  style={{
                    marginInlineStart: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  {filterEntries.length > 4 ? (
                    <Button
                      htmlType="button"
                      onClick={() => setExpandedFilters((value) => !value)}
                    >
                      {expandedFilters ? '收起条件' : '展开更多'}
                    </Button>
                  ) : null}
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={listReq.loading}
                  >
                    查询
                  </Button>
                  <Button htmlType="button" onClick={handleReset}>
                    重置
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          <Card
            aria-label="列表数据"
            style={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
            styles={{
              body: {
                flex: 1,
                minHeight: 0,
                padding: '12px 16px',
                display: 'flex',
                flexDirection: 'column',
              },
            }}
          >
            <WorkflowTabs
              activeKey={activeTab}
              tabCounts={tabCounts}
              onChange={(next) => {
                setActiveTab(next);
                setPage(1);
                clearSelection();
              }}
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 12,
              }}
            >
              {allowedOpKeys.includes('add') ? (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={openCreate}
                >
                  新增
                </Button>
              ) : null}
              {activeTab === 'draft' ? (
                <>
                  <Button
                    danger
                    disabled={selectedIds.length === 0}
                    onClick={handleBatchDelete}
                  >
                    批量删除
                  </Button>
                  {selectedIds.length > 0 ? (
                    <span
                      style={{
                        color: token.colorTextSecondary,
                        fontSize: 13,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {`已选 ${selectedIds.length} 条`}
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
            {listReq.error ? (
              <Alert
                type="error"
                showIcon
                title="列表加载失败，请重新查询"
                description={listReq.error.message}
                action={
                  <Button size="small" onClick={refresh}>
                    重新查询
                  </Button>
                }
              />
            ) : (
              <div
                ref={setTableEl}
                className="lc-runtime-table"
                style={{ flex: 1, minHeight: 0 }}
              >
                <Table<WorkflowDocRow>
                  rowKey={(row) => `${row.ledgerId}:${row.recordId}`}
                  columns={columns}
                  dataSource={pageRows}
                  rowSelection={
                    activeTab === 'draft'
                      ? {
                          selectedRowKeys: selectedIds,
                          onChange: (keys) =>
                            setSelectedIds(keys.map((key) => String(key))),
                          getCheckboxProps: (row) => ({
                            disabled: !row.ops.includes('delete'),
                          }),
                        }
                      : undefined
                  }
                  loading={
                    listReq.loading
                      ? { spinning: true, description: '正在加载列表…' }
                      : false
                  }
                  onChange={handleTableChange}
                  scroll={{
                    x: Math.max(totalWidth, 800),
                    y: Math.max(120, tableAreaHeight - 96),
                  }}
                  locale={{
                    emptyText: <Empty description={emptyDescription} />,
                  }}
                  pagination={{
                    current: page,
                    pageSize,
                    total: listReq.data?.total ?? 0,
                    showSizeChanger: true,
                    pageSizeOptions: [10, 20, 50, 100],
                    showTotal: (total) => `共 ${total} 条`,
                  }}
                />
              </div>
            )}
          </Card>
        </div>
      </div>
      <RecordFormDrawer
        open={drawerOpen}
        mode={drawerMode}
        ledgerCode={code}
        record={drawerMode === 'edit' ? editing : null}
        meta={meta}
        optionSources={optionSources}
        displayCtx={displayCtx}
        initialErrors={editingErrors}
        onCancel={() => {
          setDrawerOpen(false);
          setEditingErrors({});
        }}
        onSaved={() => {
          setDrawerOpen(false);
          setEditingErrors({});
          refresh();
        }}
        onMetaUpdated={() => onMetaReload()}
        onRefresh={() => {
          onMetaReload();
          refresh();
        }}
      />
    </PageContainer>
  );
}
