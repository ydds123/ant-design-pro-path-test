import { FilterOutlined, MoreOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate, useParams } from '@umijs/max';
import {
  App,
  Badge,
  Button,
  Card,
  Checkbox,
  Dropdown,
  Empty,
  Result,
  Space,
  Spin,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import type { UIEvent } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APP_BATCH_SIZE } from '../../engine/constants';
import { appCardColumns } from '../../engine/rules/appCard';
import { effectiveBatchFields } from '../../engine/rules/batch';
import { resolveCategoryNodes } from '../../engine/rules/category';
import { displayStatus } from '../../engine/rules/displayStatus';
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
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { buildWorkflowCardModel } from '../../engine/rules/workflowCard';
import {
  buildWorkflowLedgerQuery,
  EMPTY_WORKFLOW_FLOW_FILTERS,
  hasWorkflowFlowFilters,
  type WorkflowFlowFilters,
} from '../../engine/rules/workflowLedgerQuery';
import { ledgerService } from '../../engine/service';
import type {
  FilterValue,
  RecordQuery,
  RuntimeMeta,
  ServiceError,
  WorkflowDocPage,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type {
  FieldRef,
  FormConfig,
  ID,
  LedgerRecord,
} from '../../engine/types';
import { DASH } from '../../shared/format';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { batchSelectBlockReason } from '../../shared/workflow/operations';
import StatusTag from '../../shared/workflow/StatusTag';
import { EMPTY_TAB_COUNTS } from '../../shared/workflowList/tabs';
import WorkflowDocCard from '../../shared/workflowList/WorkflowDocCard';
import AppBatchPanel from './AppBatchPanel';
import AppFilterChips from './AppFilterChips';
import AppFilterDrawer, { type AppFilterEntry } from './AppFilterDrawer';
import AppRecordForm, { type AppRecordFormMode } from './AppRecordForm';
import AppWorkflowFilterDrawer from './AppWorkflowFilterDrawer';
import AppWorkflowTabs from './AppWorkflowTabs';
import {
  type AppWorkflowFilters,
  appCardRecordOps,
  buildAppFilterEntries,
  isStatusColumnRef,
} from './appWorkflow';
import {
  ledgerFilterChips,
  removeLedgerFilter,
  removeWorkflowFilter,
  workflowFilterChips,
} from './filterChipModel';
import PhoneFrame from './PhoneFrame';
import { getPhoneContainer } from './phoneContainer';
import {
  BLOCK_BUTTON_STYLE,
  ICON_BUTTON_STYLE,
  TEXT_BUTTON_STYLE,
} from './touchTargets';

type SortState = RecordQuery['sort'];

const LOADING_TEXT = '正在加载台账…';
const FIRST_FAIL_TEXT = '卡片加载失败，请重试';
const EMPTY_ALL = '暂无台账记录';
const EMPTY_FILTERED = '未找到符合条件的记录';
const EMPTY_TODO = '暂无待我审批的记录';
const APPROVAL_LOADING_TEXT = '正在加载列表…';
const APPROVAL_FAIL_TEXT = '列表加载失败，请重新加载';
const APPROVAL_EMPTY_FILTERED =
  '未找到符合条件的单据，可调整筛选条件或重置后重试';
const NO_MORE_TEXT = '没有更多了';
const APPEND_FAIL_TEXT = '加载更多失败，请重试';

interface FormOverlay {
  mode: AppRecordFormMode;
  record: LedgerRecord | null;
}

/** 卡片主/副标题的显示文本：系统字段与自定义字段分别格式化。 */
function columnText(
  record: LedgerRecord,
  ref: FieldRef,
  form: FormConfig,
  ctx: DisplayCtx,
): string {
  if (ref.kind === 'system') {
    return formatSystemValue(ref.key, record, ctx);
  }
  const field = form.fields[ref.fieldId];
  return field ? formatFieldValue(field, record.values[field.id], ctx) : DASH;
}

/**
 * APP 台账卡片列表（PRD 4.2）：手机外框内每批加载 10 条，滚动到底或点「加载更多」
 * 追加下一批；标题栏提供筛选与批量入口，右下角「+」按新增权限显示。
 */
export default function AppLedgerPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'app'),
    [code, currentUserId],
  );

  if (metaReq.error) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title="台账" onBack={() => navigate('/lowcode-engine/app')}>
          <Result
            status="warning"
            title={metaReq.error.message}
            extra={
              <Button
                style={TEXT_BUTTON_STYLE}
                onClick={() => navigate('/lowcode-engine/app')}
              >
                返回
              </Button>
            }
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (!metaReq.data) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title="台账" onBack={() => navigate('/lowcode-engine/app')}>
          <div
            style={{
              padding: '64px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            <Spin />
            <div style={{ marginTop: 12 }}>{LOADING_TEXT}</div>
          </div>
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (isApprovalInvolved(metaReq.data.version.snapshot)) {
    return (
      <AppApprovalLedgerPage
        code={code}
        meta={metaReq.data}
        onMetaReload={metaReq.reload}
      />
    );
  }

  return (
    <AppRegularLedgerPage
      code={code}
      meta={metaReq.data}
      onMetaReload={metaReq.reload}
    />
  );
}

function AppRegularLedgerPage({
  code,
  meta,
  onMetaReload,
}: {
  code: string;
  meta: RuntimeMeta;
  onMetaReload: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const workflowInstances = useDemoState((state) => state.workflowInstances);
  const createFlag = new URLSearchParams(location.search).get('create') === '1';
  const createHandled = useRef(false);

  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);

  const snapshot = meta.version.snapshot;
  const optionSources = sourcesReq.data ?? [];
  const approvalInvolved = snapshot ? isApprovalInvolved(snapshot) : false;

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta?.ledger.currentVersion ?? 0,
      optionSources: sourcesReq.data,
      statusSourceId: snapshot?.workflow.statusSourceId,
    }),
    [
      usersReq.data,
      deptsReq.data,
      meta?.ledger.currentVersion,
      snapshot?.workflow.statusSourceId,
      sourcesReq.data,
    ],
  );

  const appCard = useMemo(
    () =>
      snapshot
        ? appCardColumns(snapshot.list, snapshot.form)
        : { title: null, subtitles: [] },
    [snapshot],
  );

  const filterEntries = useMemo<AppFilterEntry[]>(
    () => (snapshot ? buildAppFilterEntries(snapshot) : []),
    [snapshot],
  );

  const configuredRowOps = useMemo(
    () =>
      snapshot
        ? snapshot.list.rowOps
            .filter(
              (item) =>
                item.enabled &&
                (item.key === 'view' ||
                  item.key === 'edit' ||
                  item.key === 'delete'),
            )
            .map((item) => item.key as 'view' | 'edit' | 'delete')
        : [],
    [snapshot],
  );

  const resolved = useMemo(
    () => (snapshot ? resolveCategoryNodes(snapshot, optionSources) : null),
    [snapshot, optionSources],
  );

  const [category, setCategory] = useState('all');
  const [todoOnly, setTodoOnly] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState<
    Record<string, FilterValue>
  >({});
  const [sort, setSort] = useState<SortState | null>(null);
  const [rows, setRows] = useState<LedgerRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedPage, setLoadedPage] = useState(0);
  const [firstLoading, setFirstLoading] = useState(true);
  const [firstError, setFirstError] = useState<ServiceError>();
  const [appendLoading, setAppendLoading] = useState(false);
  const [appendError, setAppendError] = useState<ServiceError>();
  const [reloadTick, setReloadTick] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ID[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [formOverlay, setFormOverlay] = useState<FormOverlay | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const requestSeq = useRef(0);
  const appendBusy = useRef(false);

  const filterChips = useMemo(
    () =>
      snapshot
        ? ledgerFilterChips(
            category,
            appliedFilters,
            filterEntries,
            {
              form: snapshot.form,
              optionSources,
              users: usersReq.data ?? [],
              depts: deptsReq.data ?? [],
            },
            resolved,
          )
        : [],
    [
      snapshot,
      category,
      appliedFilters,
      filterEntries,
      optionSources,
      usersReq.data,
      deptsReq.data,
      resolved,
    ],
  );
  const filterActive = filterChips.length > 0;

  // 首批使用正式默认排序（PRD 4.2）。
  useEffect(() => {
    if (!snapshot) {
      return;
    }
    setSort({
      refKey: refKey(snapshot.list.defaultSort.ref),
      order: snapshot.list.defaultSort.order,
    });
  }, [snapshot]);

  // Q05：任务列表右下角「+」选择台账后带 create=1 进入本页，直接打开新增页。
  useEffect(() => {
    if (!createFlag || createHandled.current || !meta || !snapshot) {
      return;
    }
    createHandled.current = true;
    if (!meta.allowedOps.includes('add')) {
      message.warning('当前用户没有该台账的新增权限');
      navigate(`/lowcode-engine/app/ledger/${code}`, { replace: true });
      return;
    }
    setFormOverlay({ mode: 'create', record: null });
    navigate(`/lowcode-engine/app/ledger/${code}`, { replace: true });
  }, [createFlag, meta, snapshot, code, message, navigate]);

  const filtersKey = JSON.stringify(appliedFilters);
  const sortKey = sort ? `${sort.refKey}:${sort.order}` : '';
  const effectiveTodoOnly = todoOnly && approvalInvolved;

  // 首批：条件变化或刷新时清空已加载卡片，重新读取第一页。
  useEffect(() => {
    if (!snapshot || !meta || !sort) {
      return;
    }
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    appendBusy.current = false;
    setFirstLoading(true);
    setFirstError(undefined);
    setAppendLoading(false);
    setAppendError(undefined);
    setRows([]);
    setTotal(0);
    setLoadedPage(0);
    ledgerService
      .queryRecords({
        ledgerId: meta.ledger.id,
        terminal: 'app',
        category,
        filters: appliedFilters,
        sort,
        page: 1,
        pageSize: APP_BATCH_SIZE,
        todoOnly: effectiveTodoOnly || undefined,
      })
      .then(
        (page) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setRows(page.rows);
          setTotal(page.total);
          setLoadedPage(1);
          setFirstLoading(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setFirstError(failure);
          setFirstLoading(false);
        },
      );
  }, [
    snapshot,
    meta,
    category,
    filtersKey,
    sortKey,
    effectiveTodoOnly,
    reloadTick,
    currentUserId,
  ]);

  const hasMore = rows.length < total;

  const loadMore = useCallback(() => {
    if (!snapshot || !meta || !sort) {
      return;
    }
    if (appendBusy.current || firstLoading) {
      return;
    }
    const nextPage = loadedPage + 1;
    const seq = requestSeq.current;
    appendBusy.current = true;
    setAppendLoading(true);
    setAppendError(undefined);
    ledgerService
      .queryRecords({
        ledgerId: meta.ledger.id,
        terminal: 'app',
        category,
        filters: appliedFilters,
        sort,
        page: nextPage,
        pageSize: APP_BATCH_SIZE,
        todoOnly: effectiveTodoOnly || undefined,
      })
      .then(
        (page) => {
          if (requestSeq.current !== seq) {
            return;
          }
          appendBusy.current = false;
          setRows((previous) => [...previous, ...page.rows]);
          setTotal(page.total);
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
    snapshot,
    meta,
    sort,
    firstLoading,
    loadedPage,
    category,
    filtersKey,
    effectiveTodoOnly,
  ]);

  const refresh = () => setReloadTick((value) => value + 1);

  const clearSelection = () => setSelectedIds([]);

  const exitBatch = () => {
    setBatchMode(false);
    setBatchOpen(false);
    clearSelection();
  };

  const allowedOps = meta?.allowedOps ?? [];
  const canAdd = allowedOps.includes('add');
  const canView = allowedOps.includes('view');
  const batchFields = useMemo(
    () =>
      snapshot ? effectiveBatchFields(snapshot.form, snapshot.list, 'app') : [],
    [snapshot],
  );
  const canBatch = allowedOps.includes('batchEdit') && batchFields.length > 0;
  const showFilter = filterEntries.length > 0 || Boolean(resolved);

  /** A-06：批量结果用与卡片一致的标题回显记录，现场用户才能对回卡片。 */
  const recordLabels = useMemo<Record<ID, string>>(() => {
    if (!snapshot) {
      return {};
    }
    const labels: Record<ID, string> = {};
    for (const record of rows) {
      const text = appCard.title
        ? columnText(record, appCard.title.ref, snapshot.form, displayCtx)
        : record.sys.businessNo;
      labels[record.id] = text || `记录 ${record.id}`;
    }
    return labels;
  }, [rows, appCard, snapshot, displayCtx]);

  const openDetail = (record: LedgerRecord) => {
    navigate(`/lowcode-engine/app/ledger/${code}/record/${record.id}`);
  };

  const toggleSelected = (recordId: ID) => {
    setSelectedIds((previous) =>
      previous.includes(recordId)
        ? previous.filter((id) => id !== recordId)
        : [...previous, recordId],
    );
  };

  const handleDelete = (record: LedgerRecord) => {
    modal.confirm({
      title: '删除记录',
      content: '确定删除这条记录？删除后，本记录及其明细将退出业务查询。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      getContainer: getPhoneContainer,
      onOk: async () => {
        try {
          await ledgerService.deleteRecord(meta?.ledger.id ?? '', record.id);
          message.success('删除成功');
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          if (error.code === 'NOT_FOUND') {
            message.error('记录已删除');
            refresh();
            return;
          }
          if (error.code === 'FORBIDDEN') {
            message.error('当前无权执行此操作，请返回并刷新列表');
            onMetaReload();
            refresh();
            return;
          }
          message.error(error.message);
        }
      },
    });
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

  const emptyText =
    effectiveTodoOnly &&
    category === 'all' &&
    Object.keys(appliedFilters).length === 0
      ? EMPTY_TODO
      : category === 'all' && Object.keys(appliedFilters).length === 0
        ? EMPTY_ALL
        : EMPTY_FILTERED;
  const opsStatusOf = (record: LedgerRecord): string | null =>
    approvalInvolved
      ? (workflowInstances.find(
          (instance) => instance.id === record.sys.workflowInstanceId,
        )?.status ?? null)
      : record.sys.status;
  const selectableIds = rows
    .filter((row) => batchSelectBlockReason(opsStatusOf(row)) === null)
    .map((row) => row.id);
  const batchBar = batchMode ? (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}
    >
      <span style={{ fontSize: 13 }}>{`已选 ${selectedIds.length} 条`}</span>
      <span style={{ flex: 1 }} />
      <Button
        style={TEXT_BUTTON_STYLE}
        onClick={() => setSelectedIds(selectableIds)}
      >
        全选
      </Button>
    </div>
  ) : null;

  const listBody = firstLoading ? (
    <div style={{ padding: '48px 0', textAlign: 'center' }}>
      <Spin />
      <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
        {LOADING_TEXT}
      </div>
    </div>
  ) : firstError ? (
    <div style={{ padding: '40px 0', textAlign: 'center' }}>
      <div style={{ color: '#ff4d4f', marginBottom: 12 }}>
        {FIRST_FAIL_TEXT}
      </div>
      <Button style={TEXT_BUTTON_STYLE} onClick={refresh}>
        重试
      </Button>
    </div>
  ) : rows.length === 0 ? (
    <Empty description={emptyText} style={{ padding: '40px 0' }} />
  ) : (
    <div>
      {rows.map((record) => {
        const titleColumn = appCard.title;
        const titleText = titleColumn
          ? columnText(record, titleColumn.ref, snapshot.form, displayCtx)
          : DASH;
        const opsStatus = opsStatusOf(record);
        const rowOps = appCardRecordOps({
          involveApproval: approvalInvolved,
          status: opsStatus,
          allowedOps,
          configuredRowOps,
        });
        const batchBlockedReason = batchSelectBlockReason(opsStatus);
        const menuItems: Array<{
          key: string;
          label: string;
          danger?: boolean;
        }> = [];
        if (rowOps.edit) {
          menuItems.push({ key: 'edit', label: '编辑' });
        }
        if (rowOps.delete) {
          menuItems.push({ key: 'delete', label: '删除', danger: true });
        }
        return (
          <Card
            key={record.id}
            size="small"
            style={{ marginBottom: 8, position: 'relative' }}
            styles={{ body: { padding: 12 } }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              {batchMode ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minWidth: 32,
                    minHeight: 32,
                  }}
                  title={batchBlockedReason ?? undefined}
                >
                  <Checkbox
                    checked={selectedIds.includes(record.id)}
                    disabled={Boolean(batchBlockedReason)}
                    aria-label={`选择 ${titleText}`}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggleSelected(record.id)}
                  />
                </span>
              ) : null}
              {/* A-04：卡片主体是原生按钮，键盘 Enter / 空格与点击等价 */}
              <button
                type="button"
                tabIndex={canView || batchMode ? 0 : -1}
                aria-label={
                  batchMode ? `选择 ${titleText}` : `查看 ${titleText}`
                }
                aria-pressed={
                  batchMode ? selectedIds.includes(record.id) : undefined
                }
                onClick={() => {
                  if (batchMode) {
                    if (!batchBlockedReason) {
                      toggleSelected(record.id);
                    }
                    return;
                  }
                  if (canView) {
                    openDetail(record);
                  }
                }}
                className="lc-app-card-button"
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'block',
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  font: 'inherit',
                  textAlign: 'left',
                  cursor: canView || batchMode ? 'pointer' : 'default',
                  paddingRight:
                    !batchMode && menuItems.length > 0 ? 36 : undefined,
                  transition: 'background-color 120ms ease',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 15,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {titleText}
                  </div>
                </div>
                {appCard.subtitles.map((column) => {
                  const key = refKey(column.ref);
                  const label = fieldName(column.ref, snapshot.form);
                  const isVersion =
                    column.ref.kind === 'system' &&
                    column.ref.key === 'version';
                  const isStatus = isStatusColumnRef(column.ref);
                  const text = isStatus
                    ? ''
                    : columnText(record, column.ref, snapshot.form, displayCtx);
                  const expandKey = `${record.id}:${key}`;
                  const chars = Array.from(text);
                  const long = chars.length > 20;
                  const open = expanded[expandKey] ?? false;
                  return (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 13,
                        lineHeight: '20px',
                        color: 'rgba(0,0,0,0.65)',
                        marginTop: 2,
                      }}
                    >
                      <span style={{ flex: '0 0 auto' }}>{`${label}：`}</span>
                      {isStatus ? (
                        <StatusTag
                          status={record.sys.status}
                          info={displayStatus(
                            record,
                            workflowInstances.find(
                              (instance) =>
                                instance.id === record.sys.workflowInstanceId,
                            ) ?? null,
                            optionSources,
                          )}
                          optionSources={optionSources}
                          statusSourceId={snapshot.workflow.statusSourceId}
                        />
                      ) : isVersion ? (
                        record.sys.version === null ||
                        record.sys.version === undefined ? (
                          <span>{text}</span>
                        ) : (
                          <Tag
                            color={
                              record.sys.version === displayCtx.currentVersion
                                ? 'blue'
                                : undefined
                            }
                            style={{ marginInlineEnd: 0 }}
                          >
                            {text}
                          </Tag>
                        )
                      ) : long && !open ? (
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            setExpanded((previous) => ({
                              ...previous,
                              [expandKey]: true,
                            }));
                          }}
                        >
                          {`${chars.slice(0, 20).join('')}…`}
                        </span>
                      ) : (
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            wordBreak: 'break-all',
                          }}
                        >
                          {text}
                        </span>
                      )}
                    </div>
                  );
                })}
              </button>
            </div>
            {/* A-05：批量模式下隐藏行操作，只能勾选，避免误编辑／删除 */}
            {!batchMode && menuItems.length > 0 ? (
              <Dropdown
                trigger={['click']}
                menu={{
                  items: menuItems,
                  onClick: ({ key, domEvent }) => {
                    domEvent.stopPropagation();
                    if (key === 'edit') {
                      setFormOverlay({ mode: 'edit', record });
                    }
                    if (key === 'delete') {
                      handleDelete(record);
                    }
                  },
                }}
              >
                <Tooltip title="更多操作">
                  <Button
                    type="text"
                    icon={<MoreOutlined />}
                    aria-label="更多操作"
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      ...ICON_BUTTON_STYLE,
                    }}
                    onClick={(event) => event.stopPropagation()}
                  />
                </Tooltip>
              </Dropdown>
            ) : null}
          </Card>
        );
      })}
      {appendError ? (
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <Button type="link" style={TEXT_BUTTON_STYLE} onClick={loadMore}>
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
            color: 'rgba(0,0,0,0.35)',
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
        title={snapshot.menu.name}
        onBack={() => navigate('/lowcode-engine/app')}
        onContentScroll={handleScroll}
        extra={
          batchMode ? null : (
            <Space size={4}>
              {approvalInvolved ? (
                <Button
                  type="text"
                  aria-pressed={effectiveTodoOnly}
                  style={{
                    ...TEXT_BUTTON_STYLE,
                    paddingInline: 8,
                    background: effectiveTodoOnly
                      ? 'rgba(255,255,255,0.24)'
                      : undefined,
                  }}
                  onClick={() => {
                    setTodoOnly((value) => !value);
                    clearSelection();
                  }}
                >
                  待我审批
                </Button>
              ) : null}
              {showFilter ? (
                <Tooltip title="筛选">
                  <Badge count={filterChips.length} size="small">
                    <Button
                      type="text"
                      icon={<FilterOutlined />}
                      aria-label={
                        filterActive
                          ? `筛选，已选 ${filterChips.length} 项`
                          : '筛选'
                      }
                      aria-pressed={filterActive}
                      style={{
                        ...ICON_BUTTON_STYLE,
                        background: filterActive
                          ? token.colorBgContainer
                          : undefined,
                        color: filterActive ? token.colorPrimary : undefined,
                      }}
                      onClick={() => setFilterOpen(true)}
                    />
                  </Badge>
                </Tooltip>
              ) : null}
              {canBatch ? (
                <Button
                  style={TEXT_BUTTON_STYLE}
                  onClick={() => setBatchMode(true)}
                >
                  批量
                </Button>
              ) : null}
            </Space>
          )
        }
        footer={
          batchMode ? (
            <div
              style={{
                display: 'flex',
                gap: 8,
                padding: 12,
                background: '#fff',
                borderTop: '1px solid #f0f0f0',
              }}
            >
              <Button block style={BLOCK_BUTTON_STYLE} onClick={exitBatch}>
                取消
              </Button>
              <Button
                block
                type="primary"
                style={BLOCK_BUTTON_STYLE}
                onClick={() => {
                  if (selectedIds.length === 0) {
                    message.warning('请先选择记录');
                    return;
                  }
                  setBatchOpen(true);
                }}
              >
                批量修改
              </Button>
            </div>
          ) : null
        }
        overlay={
          formOverlay ? (
            <AppRecordForm
              key={`${formOverlay.mode}:${formOverlay.record?.id ?? 'new'}`}
              mode={formOverlay.mode}
              ledgerCode={code}
              record={formOverlay.record}
              meta={meta}
              optionSources={optionSources}
              displayCtx={displayCtx}
              onClose={() => setFormOverlay(null)}
              onSaved={() => {
                setFormOverlay(null);
                refresh();
              }}
              onRefresh={() => {
                onMetaReload();
                refresh();
              }}
            />
          ) : batchOpen ? (
            <AppBatchPanel
              ledgerId={meta.ledger.id}
              form={snapshot.form}
              list={snapshot.list}
              recordIds={selectedIds}
              recordLabels={recordLabels}
              optionSources={optionSources}
              ctx={displayCtx}
              onCancel={() => setBatchOpen(false)}
              onDone={() => {
                exitBatch();
                refresh();
              }}
            />
          ) : canAdd && !batchMode && !firstLoading && !firstError ? (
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
                  onClick={() =>
                    setFormOverlay({ mode: 'create', record: null })
                  }
                />
              </Tooltip>
            </div>
          ) : null
        }
      >
        <AppFilterChips
          chips={filterChips}
          onRemove={(key) => {
            const next = removeLedgerFilter(
              { category, filters: appliedFilters },
              key,
            );
            setCategory(next.category);
            setAppliedFilters(next.filters);
            clearSelection();
          }}
        />
        <div
          data-testid="app-ledger-list"
          style={{
            paddingTop: 12,
            paddingLeft: 12,
            // A-07 / UX9：为右下角「+」预留底部与右侧安全区，
            // 避免压住最后一张卡片、「更多操作」或「加载更多」。
            paddingBottom: canAdd && !batchMode ? 88 : 12,
            paddingRight: canAdd && !batchMode ? 72 : 12,
          }}
        >
          {batchBar}
          {listBody}
        </div>
      </PhoneFrame>
      <AppFilterDrawer
        open={filterOpen}
        form={snapshot.form}
        entries={filterEntries}
        resolved={resolved}
        value={{ category, filters: appliedFilters }}
        onApply={(next) => {
          setCategory(next.category);
          setAppliedFilters(next.filters);
          setFilterOpen(false);
          clearSelection();
        }}
        onClose={() => setFilterOpen(false)}
      />
    </PageContainer>
  );
}

/**
 * 涉及审批的 APP 台账页（契约 v2.4）：
 * 顶部带数量页签（默认我的待办、可横向滚动）、右上「筛选」合并台账筛选项与流程筛选三项；
 * 卡片标题取台账配置的卡片标题，右上当前节点（蓝）+ 流程状态（状态色），下面是配置的卡片字段；
 * 点击卡片进详情（详情底部操作按 ops 显示）；右下角悬浮「+」按新增权限显示。
 */
function AppApprovalLedgerPage({
  code,
  meta,
  onMetaReload,
}: {
  code: string;
  meta: RuntimeMeta;
  onMetaReload: () => void;
}) {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const snapshot = meta.version.snapshot;

  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);

  const [activeTab, setActiveTab] = useState<WorkflowDocTab>('todo');
  const [flowFilters, setFlowFilters] = useState<WorkflowFlowFilters>(
    EMPTY_WORKFLOW_FLOW_FILTERS,
  );
  const [category, setCategory] = useState('all');
  const [ledgerFilters, setLedgerFilters] = useState<
    Record<string, FilterValue>
  >({});
  const [rows, setRows] = useState<WorkflowDocRow[]>([]);
  const [tabCounts, setTabCounts] =
    useState<WorkflowDocPage['tabCounts']>(EMPTY_TAB_COUNTS);
  const [total, setTotal] = useState(0);
  const [loadedPage, setLoadedPage] = useState(0);
  const [firstLoading, setFirstLoading] = useState(true);
  const [firstError, setFirstError] = useState<ServiceError>();
  const [appendLoading, setAppendLoading] = useState(false);
  const [appendError, setAppendError] = useState<ServiceError>();
  const [refreshTick, setRefreshTick] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [formOverlay, setFormOverlay] = useState<FormOverlay | null>(null);
  const requestSeq = useRef(0);
  const appendBusy = useRef(false);

  const optionSources = sourcesReq.data ?? [];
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
  const filterEntries = useMemo(
    () => buildAppFilterEntries(snapshot),
    [snapshot],
  );
  const resolved = useMemo(
    () => resolveCategoryNodes(snapshot, optionSources),
    [snapshot, optionSources],
  );
  const sort = useMemo(
    () => ({
      refKey: refKey(snapshot.list.defaultSort.ref),
      order: snapshot.list.defaultSort.order,
    }),
    [snapshot],
  );
  const ledgerFiltersKey = JSON.stringify(ledgerFilters);
  const flowKey = JSON.stringify(flowFilters);
  const flowChips = useMemo(
    () =>
      workflowFilterChips(
        {
          keyword: flowFilters.keyword ?? '',
          initiatorId: flowFilters.initiatorId,
          nodeName: flowFilters.nodeName,
          statusOptionIds: flowFilters.statusOptionIds,
        },
        { users: usersReq.data ?? [], optionSources },
      ),
    [flowFilters, usersReq.data, optionSources],
  );
  const ledgerChips = useMemo(
    () =>
      ledgerFilterChips(
        category,
        ledgerFilters,
        filterEntries,
        {
          form: snapshot.form,
          optionSources,
          users: usersReq.data ?? [],
          depts: deptsReq.data ?? [],
        },
        resolved,
      ),
    [
      category,
      ledgerFilters,
      filterEntries,
      snapshot.form,
      optionSources,
      usersReq.data,
      deptsReq.data,
      resolved,
    ],
  );
  const filterChips = [...flowChips, ...ledgerChips];
  const filterActive = filterChips.length > 0;

  useEffect(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    appendBusy.current = false;
    setFirstLoading(true);
    setFirstError(undefined);
    setAppendLoading(false);
    setAppendError(undefined);
    setRows([]);
    setTotal(0);
    setLoadedPage(0);
    setTabCounts(EMPTY_TAB_COUNTS);
    ledgerService
      .listWorkflowDocs(
        buildWorkflowLedgerQuery({
          tab: activeTab,
          terminal: 'app',
          ledgerId: meta.ledger.id,
          category,
          filters: ledgerFilters,
          sort,
          flowFilters,
          page: 1,
          pageSize: APP_BATCH_SIZE,
        }),
      )
      .then(
        (page) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setRows(page.rows);
          setTotal(page.total);
          setTabCounts(page.tabCounts);
          setLoadedPage(1);
          setFirstLoading(false);
        },
        (failure: ServiceError) => {
          if (requestSeq.current !== seq) {
            return;
          }
          setFirstError(failure);
          setFirstLoading(false);
        },
      );
  }, [
    activeTab,
    meta.ledger.id,
    category,
    ledgerFiltersKey,
    flowKey,
    sort.refKey,
    sort.order,
    refreshTick,
    currentUserId,
  ]);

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
        buildWorkflowLedgerQuery({
          tab: activeTab,
          terminal: 'app',
          ledgerId: meta.ledger.id,
          category,
          filters: ledgerFilters,
          sort,
          flowFilters,
          page: nextPage,
          pageSize: APP_BATCH_SIZE,
        }),
      )
      .then(
        (page) => {
          if (requestSeq.current !== seq) {
            return;
          }
          appendBusy.current = false;
          setRows((previous) => [...previous, ...page.rows]);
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
    meta.ledger.id,
    category,
    ledgerFiltersKey,
    flowKey,
    sort.refKey,
    sort.order,
    firstLoading,
    hasMore,
    loadedPage,
  ]);

  const refresh = () => setRefreshTick((value) => value + 1);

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
  };

  const openCard = (row: WorkflowDocRow) => {
    navigate(`/lowcode-engine/app/ledger/${code}/record/${row.recordId}`);
  };

  const cards = useMemo(
    () =>
      rows.map((row) => ({
        row,
        model: buildWorkflowCardModel({
          row,
          snapshot,
          record: row.record ?? null,
          ctx: displayCtx,
        }),
      })),
    [rows, snapshot, displayCtx],
  );

  const canAdd = meta.allowedOps.includes('add');
  const hasActiveFilters =
    category !== 'all' ||
    hasWorkflowFlowFilters(flowFilters) ||
    Object.keys(ledgerFilters).length > 0;
  const emptyText = hasActiveFilters
    ? APPROVAL_EMPTY_FILTERED
    : activeTab === 'todo'
      ? '暂无待办任务'
      : activeTab === 'done'
        ? '暂无已办任务'
        : '当前页签暂无单据';

  const body = firstLoading ? (
    <div style={{ padding: '32px 0', textAlign: 'center' }}>
      <Spin />
      <div
        style={{
          marginTop: 12,
          fontSize: 13,
          color: token.colorTextTertiary,
        }}
      >
        {APPROVAL_LOADING_TEXT}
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
        {APPROVAL_FAIL_TEXT}
      </div>
      <Button style={TEXT_BUTTON_STYLE} onClick={refresh}>
        重新加载
      </Button>
    </div>
  ) : cards.length === 0 ? (
    <Empty description={emptyText} style={{ padding: '32px 0' }} />
  ) : (
    <div
      data-testid="app-approval-list"
      style={{
        paddingTop: 12,
        paddingLeft: 12,
        paddingBottom: canAdd ? 88 : 16,
        paddingRight: canAdd ? 72 : 12,
      }}
    >
      {cards.map(({ row, model }) => (
        <WorkflowDocCard
          key={`${row.ledgerId}:${row.recordId}`}
          model={model}
          currentNodeName={row.currentNodeName}
          status={row.status}
          pendingOperationKey={row.pendingOperationKey}
          onOpen={() => openCard(row)}
          ariaVerb="查看"
        />
      ))}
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
        title={snapshot.menu.name}
        onBack={() => navigate('/lowcode-engine/app')}
        onContentScroll={handleScroll}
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
          <>
            {canAdd && !firstLoading && !firstError ? (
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
                    onClick={() =>
                      setFormOverlay({ mode: 'create', record: null })
                    }
                  />
                </Tooltip>
              </div>
            ) : null}
            {formOverlay ? (
              <AppRecordForm
                key={`${formOverlay.mode}:${formOverlay.record?.id ?? 'new'}`}
                mode={formOverlay.mode}
                ledgerCode={code}
                record={formOverlay.record}
                meta={meta}
                optionSources={optionSources}
                displayCtx={displayCtx}
                onClose={() => setFormOverlay(null)}
                onSaved={() => {
                  setFormOverlay(null);
                  refresh();
                }}
                onRefresh={() => {
                  onMetaReload();
                  refresh();
                }}
              />
            ) : null}
          </>
        }
      >
        <AppWorkflowTabs
          activeKey={activeTab}
          tabCounts={tabCounts}
          onChange={handleTabChange}
        />
        <AppFilterChips
          chips={filterChips}
          onRemove={(key) => {
            if (key === 'category' || key.startsWith('filter:')) {
              const next = removeLedgerFilter(
                { category, filters: ledgerFilters },
                key,
              );
              setCategory(next.category);
              setLedgerFilters(next.filters);
              return;
            }
            const current: AppWorkflowFilters = {
              keyword: flowFilters.keyword ?? '',
              initiatorId: flowFilters.initiatorId,
              nodeName: flowFilters.nodeName,
              statusOptionIds: flowFilters.statusOptionIds,
            };
            const next = removeWorkflowFilter(current, key);
            setFlowFilters({
              keyword: next.keyword,
              initiatorId: next.initiatorId,
              nodeName: next.nodeName,
              statusOptionIds: next.statusOptionIds,
            });
          }}
        />
        {body}
      </PhoneFrame>
      <AppWorkflowFilterDrawer
        open={filterOpen}
        value={{
          keyword: flowFilters.keyword ?? '',
          initiatorId: flowFilters.initiatorId,
          nodeName: flowFilters.nodeName,
          statusOptionIds: flowFilters.statusOptionIds,
        }}
        onApply={(next) => {
          setFlowFilters({
            keyword: next.keyword,
            initiatorId: next.initiatorId,
            nodeName: next.nodeName,
            statusOptionIds: next.statusOptionIds,
          });
          setFilterOpen(false);
        }}
        onClose={() => setFilterOpen(false)}
        ledgerId={meta.ledger.id}
        hideNode={filterableRefs(snapshot.list).some(
          (ref) => ref.kind === 'system' && ref.key === 'taskNodeName',
        )}
        hideStatus={filterableRefs(snapshot.list).some(
          (ref) => ref.kind === 'system' && ref.key === 'status',
        )}
        ledger={{
          form: snapshot.form,
          entries: filterEntries,
          resolved,
          value: { category, filters: ledgerFilters },
          onApply: (next) => {
            setCategory(next.category);
            setLedgerFilters(next.filters);
          },
        }}
      />
    </PageContainer>
  );
}
