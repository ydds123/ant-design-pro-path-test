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
  type WorkflowFlowFilters,
} from '../../engine/rules/workflowLedgerQuery';
import { ledgerService } from '../../engine/service';
import type {
  FilterValue,
  RuntimeMeta,
  ServiceError,
  WorkflowDocFilters,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { FieldConfig, ID, LedgerRecord } from '../../engine/types';
import { FilterControl } from '../../shared/filters/FilterControl';
import FilterSchemeA, {
  type FilterSchemeAEntry,
} from '../../shared/filters/FilterSchemeA';
import {
  describeFilterValue,
  type FilterLabelContext,
  isFilterValueEmpty,
  validateFilterValue,
} from '../../shared/filters/filterScheme';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import { buildStatusFilterOptions } from '../../shared/filters/statusOptions';
import { computeTableLayout, DASH } from '../../shared/format';
import { recordLabel } from '../../shared/recordLabel';
import { useServiceRequest } from '../../shared/useServiceRequest';
import StatusTag from '../../shared/workflow/StatusTag';
import { AttachmentCell, EllipsisCell } from '../../shared/workflowList/cells';
import { EMPTY_TAB_COUNTS } from '../../shared/workflowList/tabs';
import {
  WorkflowFilterControl,
  type WorkflowFilterOption,
} from '../../shared/workflowList/WorkflowFilters';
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

function ledgerFiltersOf(
  values: Record<string, FilterValue>,
): Record<string, FilterValue> {
  const result: Record<string, FilterValue> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!key.startsWith('flow:') && !isFilterValueEmpty(value)) {
      result[key] = value;
    }
  }
  return result;
}

function flowFiltersOf(
  values: Record<string, FilterValue>,
): WorkflowFlowFilters {
  const nodeValue = values['flow:node'];
  const initiatorValue = values['flow:initiator'];
  const statusValue = values['flow:status'];
  return {
    nodeName:
      nodeValue?.kind === 'text' && nodeValue.keyword.trim().length > 0
        ? nodeValue.keyword.trim()
        : undefined,
    initiatorId:
      initiatorValue?.kind === 'options' ? initiatorValue.ids[0] : undefined,
    statusOptionIds: statusValue?.kind === 'options' ? statusValue.ids : [],
  };
}

function statusTagText(
  value: FilterValue,
  filters: WorkflowDocFilters | undefined,
  options: WorkflowFilterOption[],
): string {
  if (value.kind !== 'options') {
    return '';
  }
  const labelMap = new Map<string, string>();
  for (const item of options) {
    labelMap.set(item.value, item.label);
  }
  for (const item of filters?.statuses ?? []) {
    if (!labelMap.has(item.optionId)) {
      labelMap.set(item.optionId, item.label);
    }
  }
  const labels = value.ids.map((id) => labelMap.get(id));
  if (
    labels.length > 0 &&
    labels.every((label): label is string => Boolean(label))
  ) {
    return labels.join('、');
  }
  return `${value.ids.length} 项`;
}

function initiatorTagText(
  value: FilterValue,
  filters: WorkflowDocFilters | undefined,
): string {
  if (value.kind !== 'options') {
    return '';
  }
  const id = value.ids[0];
  if (!id) {
    return '';
  }
  return filters?.initiators.find((item) => item.id === id)?.name ?? id;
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
  const [tableWidth, setTableWidth] = useState(0);

  const [activeTab, setActiveTab] = useState<WorkflowDocTab>('todo');
  const [filterValues, setFilterValues] = useState<Record<string, FilterValue>>(
    {},
  );
  const [appliedFilterValues, setAppliedFilterValues] = useState<
    Record<string, FilterValue>
  >({});
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState({
    refKey: refKey(snapshot.list.defaultSort.ref),
    order: snapshot.list.defaultSort.order,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(snapshot.list.pageSize);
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
  const appliedLedgerFilters = useMemo(
    () => ledgerFiltersOf(appliedFilterValues),
    [appliedFilterValues],
  );
  const appliedFlowFilters = useMemo(
    () => flowFiltersOf(appliedFilterValues),
    [appliedFilterValues],
  );
  const filtersKey = JSON.stringify(appliedFilterValues);
  const listReq = useServiceRequest(
    () =>
      ledgerService.listWorkflowDocs(
        buildWorkflowLedgerQuery({
          tab: activeTab,
          terminal: 'web',
          ledgerId: meta.ledger.id,
          category,
          filters: appliedLedgerFilters,
          sort,
          flowFilters: appliedFlowFilters,
          page,
          pageSize,
        }),
      ),
    [
      activeTab,
      meta.ledger.id,
      category,
      filtersKey,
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
    const update = () => {
      setTableAreaHeight(tableEl.clientHeight);
      setTableWidth(tableEl.clientWidth);
    };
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

  const statusFilterOptions = useMemo(
    () =>
      buildStatusFilterOptions(filtersReq.data?.statuses ?? [], optionSources),
    [filtersReq.data?.statuses, optionSources],
  );

  const schemeEntries = useMemo<FilterSchemeAEntry[]>(() => {
    const labelCtx: FilterLabelContext = {
      form: snapshot.form,
      optionSources,
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
    };
    const entries: FilterSchemeAEntry[] = filterEntries.map(
      ({ key, spec }) => ({
        key,
        label: spec.label,
        controlId: `lc-filter-${key}`,
        validate: (value: FilterValue) => validateFilterValue(spec, value),
        tagText: (value: FilterValue) =>
          describeFilterValue(spec, value, labelCtx),
        renderControl: (args) => (
          <FilterControl
            spec={spec}
            value={args.value}
            form={snapshot.form}
            optionSources={sourcesReq.data}
            statusSourceId={snapshot.workflow.statusSourceId}
            controlId={args.controlId}
            labelledBy={args.labelId}
            describedBy={args.describedBy}
            invalid={args.invalid}
            onChange={args.onChange}
          />
        ),
      }),
    );
    const flowEntry = (
      field: 'node' | 'status' | 'initiator',
      label: string,
      controlId: string,
      tagText: (value: FilterValue) => string,
    ): FilterSchemeAEntry => ({
      key: `flow:${field}`,
      label,
      controlId,
      tagText,
      renderControl: (args) => (
        <WorkflowFilterControl
          field={field}
          value={args.value}
          onChange={args.onChange}
          filters={filtersReq.data}
          loading={filtersReq.loading}
          statusOptions={statusFilterOptions}
          id={args.controlId}
          describedBy={args.describedBy}
          invalid={args.invalid}
        />
      ),
    });
    if (!ledgerHasNodeFilter) {
      entries.push(
        flowEntry('node', '当前节点', 'lc-approval-query-node', (value) =>
          value.kind === 'text' ? value.keyword.trim() : '',
        ),
      );
    }
    if (!ledgerHasStatusFilter) {
      entries.push(
        flowEntry('status', '流程状态', 'lc-approval-query-status', (value) =>
          statusTagText(value, filtersReq.data, statusFilterOptions),
        ),
      );
    }
    entries.push(
      flowEntry('initiator', '发起人', 'lc-approval-query-initiator', (value) =>
        initiatorTagText(value, filtersReq.data),
      ),
    );
    return entries;
  }, [
    snapshot,
    filterEntries,
    optionSources,
    usersReq.data,
    deptsReq.data,
    sourcesReq.data,
    filtersReq.data,
    filtersReq.loading,
    statusFilterOptions,
    ledgerHasNodeFilter,
    ledgerHasStatusFilter,
  ]);

  const refresh = () => setRefreshTick((value) => value + 1);
  const clearSelection = () => setSelectedIds([]);

  const handleFilterApply = (next: Record<string, FilterValue>) => {
    setAppliedFilterValues(next);
    setPage(1);
    clearSelection();
    refresh();
  };

  const handleFilterReset = () => {
    setFilterValues({});
    setAppliedFilterValues({});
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
          <EllipsisCell
            text={formatSystemValue(systemKey, record, displayCtx)}
          />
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
      render =
        field.type === 'attachment'
          ? (row) => {
              if (!row.record) {
                return DASH;
              }
              return <AttachmentCell value={row.record.values[field.id]} />;
            }
          : (row) => {
              if (!row.record) {
                return DASH;
              }
              return (
                <EllipsisCell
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
      width:
        typeof snapshot.list.rowOpsWidth === 'number' &&
        snapshot.list.rowOpsWidth > 0
          ? snapshot.list.rowOpsWidth
          : 160,
      fixed: 'right',
      onHeaderCell: () => ({ style: { paddingInline: 6 } }),
      onCell: () => ({ style: { paddingInline: 6 } }),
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

  const hasActiveFilters =
    Object.values(appliedFilterValues).some(
      (value) => !isFilterValueEmpty(value),
    ) || category !== 'all';
  const emptyDescription = hasActiveFilters ? EMPTY_FILTERED : EMPTY_TAB;
  const pageRows = listReq.data?.rows ?? [];
  const tabCounts = listReq.data?.tabCounts ?? EMPTY_TAB_COUNTS;
  const tableLayout = computeTableLayout(
    [
      ...(activeTab === 'draft'
        ? [{ key: '__selection', width: 32, fixed: true }]
        : []),
      ...columns.map((column) => ({
        key: String(column.key),
        width: typeof column.width === 'number' ? column.width : 160,
        fixed: column.fixed === 'left' || column.fixed === 'right',
      })),
    ],
    tableWidth,
  );
  const layoutColumns = columns.map((column) => ({
    ...column,
    width: tableLayout.widths[String(column.key)] ?? column.width,
  }));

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
          <FilterSchemeA
            entries={schemeEntries}
            values={filterValues}
            applied={appliedFilterValues}
            onChangeValues={setFilterValues}
            onApply={handleFilterApply}
            onReset={handleFilterReset}
            queryLoading={listReq.loading}
            idPrefix="lc-approval-query"
            topContent={
              filtersReq.error ? (
                <Alert
                  type="warning"
                  showIcon
                  title="筛选项加载失败，候选可能不完整"
                  action={
                    <Button size="small" onClick={filtersReq.reload}>
                      重新加载
                    </Button>
                  }
                />
              ) : undefined
            }
          />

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
                  tableLayout="fixed"
                  columns={layoutColumns}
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
                    x: tableLayout.scrollWidth,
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
