import { InfoCircleOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Result,
  Space,
  Table,
  type TableColumnsType,
  type TableProps,
  Tag,
  Tooltip,
} from 'antd';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { effectiveBatchFields } from '../../engine/rules/batch';
import { resolveCategoryNodes } from '../../engine/rules/category';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  formatFieldValue,
  formatSystemValue,
} from '../../engine/rules/fieldDisplay';
import { fieldName, refKey } from '../../engine/rules/listColumns';
import { ledgerService } from '../../engine/service';
import type { FilterValue, ServiceError } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { FieldConfig, ID, LedgerRecord } from '../../engine/types';
import { FilterControl } from '../../shared/filters/FilterControl';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import { DASH } from '../../shared/format';
import { useServiceRequest } from '../../shared/useServiceRequest';
import BatchEditModal from './BatchEditModal';
import CategorySider from './CategorySider';
import { loadListState, saveListState } from './listState';
import RecordFormDrawer, { type RecordFormMode } from './RecordFormDrawer';

const VERSION_TIP =
  '当前版本：最近一次保存时使用的是当前正式配置；历史版本：配置已更新，该记录尚未按新配置保存。';
const EMPTY_ALL = '暂无台账记录';
const EMPTY_FILTERED = '未找到符合条件的记录';

function textOf(value: string): string {
  return value === DASH ? DASH : value;
}

/** 文本超过 20 字显示前 20 字加「…」，悬浮显示全文（PRD 4.1）。 */
function LongText({ text }: { text: string }) {
  const chars = Array.from(text);
  if (chars.length <= 20) {
    return <>{textOf(text)}</>;
  }
  return (
    <Tooltip title={text}>
      <span>{`${chars.slice(0, 20).join('')}…`}</span>
    </Tooltip>
  );
}

export default function LedgerPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();

  const restored = useMemo(() => loadListState(code), [code]);
  const [category, setCategory] = useState<string>(restored?.category ?? 'all');
  const [formFilters, setFormFilters] = useState<Record<string, FilterValue>>(
    restored?.filters ?? {},
  );
  const [appliedFilters, setAppliedFilters] = useState<
    Record<string, FilterValue>
  >(restored?.filters ?? {});
  const [sort, setSort] = useState({
    refKey: restored?.sort.refKey ?? 'sys:updateTime',
    order: restored?.sort.order ?? ('desc' as const),
  });
  const [page, setPage] = useState(restored?.page ?? 1);
  const [pageSize, setPageSize] = useState(restored?.pageSize ?? 50);
  const [filterErrors, setFilterErrors] = useState<Record<string, string>>({});
  const [refreshTick, setRefreshTick] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<RecordFormMode>('create');
  const [editing, setEditing] = useState<LedgerRecord | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ID[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  // 演示身份切换后，入口、数据范围与操作权限都要重新读取。
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'web'),
    [code, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);

  const meta = metaReq.data;
  const snapshot = meta?.version.snapshot;
  const optionSources = sourcesReq.data ?? [];

  useEffect(() => {
    if (!snapshot || initialized) {
      return;
    }
    if (!restored?.sort) {
      setSort({
        refKey: refKey(snapshot.list.defaultSort.ref),
        order: snapshot.list.defaultSort.order,
      });
    }
    if (!restored) {
      setPageSize(snapshot.list.pageSize);
    }
    setInitialized(true);
  }, [snapshot, initialized, restored]);

  const filtersKey = JSON.stringify(appliedFilters);
  const queryReq = useServiceRequest(
    () =>
      snapshot
        ? ledgerService.queryRecords({
            ledgerId: meta?.ledger.id ?? '',
            terminal: 'web',
            category,
            filters: appliedFilters,
            sort,
            page,
            pageSize,
          })
        : Promise.resolve({ rows: [], total: 0 }),
    [
      snapshot,
      meta?.ledger.id,
      category,
      filtersKey,
      sort.refKey,
      sort.order,
      page,
      pageSize,
      refreshTick,
    ],
  );
  const countsReq = useServiceRequest(
    () =>
      snapshot
        ? ledgerService.getCategoryCounts({
            ledgerId: meta?.ledger.id ?? '',
            terminal: 'web',
          })
        : Promise.resolve([]),
    [snapshot, meta?.ledger.id, refreshTick],
  );

  const resolved = useMemo(
    () => (snapshot ? resolveCategoryNodes(snapshot, optionSources) : null),
    [snapshot, optionSources],
  );
  const categoryConfig = snapshot?.list.category ?? null;

  // 刷新后已选节点不存在：选回「全部」并提示（PRD 5.5）。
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

  // 列表状态存入 sessionStorage，从详情返回时恢复（PRD 4.1）。
  useEffect(() => {
    if (!initialized) {
      return;
    }
    saveListState(code, {
      category,
      filters: appliedFilters,
      sort,
      page,
      pageSize,
    });
  }, [code, initialized, category, appliedFilters, sort, page, pageSize]);

  const refresh = () => {
    setRefreshTick((value) => value + 1);
  };

  const filterEntries = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return snapshot.list.columns
      .filter((column) => column.filterable)
      .map((column) => ({
        key: refKey(column.ref),
        spec: filterSpecOf(column.ref, snapshot.form),
      }))
      .filter((entry) => entry.spec.kind !== 'none');
  }, [snapshot]);

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta?.ledger.currentVersion ?? 0,
    }),
    [usersReq.data, deptsReq.data, meta?.ledger.currentVersion],
  );

  // 运行端有效批量字段（PRD 5.7）：无有效字段时隐藏入口。
  const batchFields = useMemo(
    () =>
      snapshot ? effectiveBatchFields(snapshot.form, snapshot.list, 'web') : [],
    [snapshot],
  );
  const allowedOpKeys = meta?.allowedOps ?? [];
  const canBatch =
    allowedOpKeys.includes('batchEdit') &&
    allowedOpKeys.includes('edit') &&
    batchFields.length > 0;

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const validateFilters = (): boolean => {
    const errors: Record<string, string> = {};
    for (const entry of filterEntries) {
      const value = formFilters[entry.key];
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
    setAppliedFilters({ ...formFilters });
    setPage(1);
    clearSelection();
  };

  const handleReset = () => {
    setFilterErrors({});
    setFormFilters({});
    setAppliedFilters({});
    setPage(1);
    clearSelection();
  };

  const openCreate = () => {
    setDrawerMode('create');
    setEditing(null);
    setDrawerOpen(true);
  };

  const openEdit = (record: LedgerRecord) => {
    setDrawerMode('edit');
    setEditing(record);
    setDrawerOpen(true);
  };

  const handleDelete = (record: LedgerRecord) => {
    modal.confirm({
      title: '删除记录',
      content: '确定删除这条记录？删除后，本记录及其明细将退出业务查询。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await ledgerService.deleteRecord(meta?.ledger.id ?? '', record.id);
          message.success('删除成功');
          if ((queryReq.data?.rows.length ?? 0) === 1 && page > 1) {
            setPage(page - 1);
          }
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
            metaReq.reload();
            refresh();
            return;
          }
          message.error(error.message);
        }
      },
    });
  };

  const openBatchEdit = () => {
    if (selectedIds.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setBatchOpen(true);
  };

  const columns: TableColumnsType<LedgerRecord> = [];
  if (snapshot) {
    snapshot.list.columns.forEach((column, index) => {
      const key = refKey(column.ref);
      let name = '—';
      let isTime = false;
      let render: (record: LedgerRecord) => ReactNode;
      if (column.ref.kind === 'system') {
        const systemKey = column.ref.key;
        name = fieldName(column.ref, snapshot.form);
        isTime = systemKey === 'createTime' || systemKey === 'updateTime';
        render = (record) => {
          if (systemKey === 'version') {
            const text = formatSystemValue(systemKey, record, displayCtx);
            if (
              record.sys.version === null ||
              record.sys.version === undefined
            ) {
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
          // 来源字段停用或已不存在的列不展示（PRD 5.1）。
          return;
        }
        name = field.name;
        isTime = field.type === 'datetime';
        render = (record) => (
          <LongText
            text={formatFieldValue(field, record.values[field.id], displayCtx)}
          />
        );
      }
      const columnConfig = column;
      columns.push({
        key,
        title:
          key === 'sys:version' ? (
            <span>
              {name}
              <Tooltip title={VERSION_TIP}>
                <InfoCircleOutlined
                  style={{ marginInlineStart: 4, cursor: 'help' }}
                />
              </Tooltip>
            </span>
          ) : (
            name
          ),
        width: columnConfig.width,
        fixed: index === 0 && snapshot.list.fixFirstColumn ? 'left' : undefined,
        sorter: isTime,
        sortOrder:
          isTime && sort.refKey === key
            ? sort.order === 'asc'
              ? 'ascend'
              : 'descend'
            : null,
        render: (_value, record) => render(record),
      });
    });

    const allowed = new Set(meta?.allowedOps ?? []);
    const rowOps = snapshot.list.rowOps.filter(
      (item) =>
        item.enabled &&
        allowed.has(item.key) &&
        (item.key === 'view' || item.key === 'edit' || item.key === 'delete'),
    );
    columns.push({
      key: 'ops',
      title: '操作',
      width: 180,
      fixed: 'right',
      render: (_value, record) => (
        <Space size={4}>
          {rowOps.map((item) =>
            item.key === 'view' ? (
              <Button
                key="view"
                type="link"
                size="small"
                onClick={() =>
                  navigate(`/lowcode-engine/ledger/${code}/record/${record.id}`)
                }
              >
                查看
              </Button>
            ) : item.key === 'edit' ? (
              <Button
                key="edit"
                type="link"
                size="small"
                onClick={() => openEdit(record)}
              >
                编辑
              </Button>
            ) : (
              <Button
                key="delete"
                type="link"
                size="small"
                danger
                onClick={() => handleDelete(record)}
              >
                删除
              </Button>
            ),
          )}
        </Space>
      ),
    });
  }

  const handleTableChange: TableProps<LedgerRecord>['onChange'] = (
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
          // 时间列只在升序、降序之间切换，不出现「取消排序」。
          order:
            key === previous.refKey && previous.order === 'asc'
              ? 'desc'
              : 'asc',
        }));
        setPage(1);
      } else {
        // antd 点第三次会给出空 sorter（取消排序）；本页改为在升序、降序间切换。
        setSort((previous) => ({
          ...previous,
          order: previous.order === 'asc' ? 'desc' : 'asc',
        }));
        setPage(1);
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

  if (metaReq.error) {
    return (
      <PageContainer title="台账">
        <Result
          status="error"
          title={metaReq.error.message}
          extra={
            <Button onClick={() => navigate('/lowcode-engine/console')}>
              返回
            </Button>
          }
        />
      </PageContainer>
    );
  }
  if (!meta || !snapshot) {
    return <PageContainer title="台账" loading />;
  }

  const emptyText =
    category === 'all' && Object.keys(appliedFilters).length === 0
      ? EMPTY_ALL
      : EMPTY_FILTERED;
  const totalWidth = columns.reduce(
    (sum, column) =>
      sum + (typeof column.width === 'number' ? column.width : 160),
    0,
  );

  return (
    <PageContainer title={snapshot.menu.name}>
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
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
        <div style={{ flex: 1, minWidth: 0 }}>
          {filterEntries.length > 0 ? (
            <Card size="small" style={{ marginBottom: 16 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 16,
                  alignItems: 'flex-start',
                }}
              >
                {filterEntries.map((entry) => (
                  <div key={entry.key} style={{ width: 240 }}>
                    <div
                      style={{
                        marginBottom: 4,
                        color: 'rgba(0,0,0,0.65)',
                        fontSize: 13,
                      }}
                    >
                      {entry.spec.label}
                    </div>
                    <FilterControl
                      spec={entry.spec}
                      value={formFilters[entry.key]}
                      form={snapshot.form}
                      onChange={(value) => {
                        setFormFilters((previous) => {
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
                    {filterErrors[entry.key] ? (
                      <div
                        style={{
                          color: '#ff4d4f',
                          fontSize: 12,
                          marginTop: 4,
                        }}
                      >
                        {filterErrors[entry.key]}
                      </div>
                    ) : null}
                  </div>
                ))}
                <Space style={{ paddingTop: 24 }}>
                  <Button type="primary" onClick={handleQuery}>
                    查询
                  </Button>
                  <Button onClick={handleReset}>重置</Button>
                </Space>
              </div>
            </Card>
          ) : null}

          <Card size="small">
            <div
              style={{
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {!batchMode && allowedOpKeys.includes('add') ? (
                <Button type="primary" onClick={openCreate}>
                  新增
                </Button>
              ) : null}
              {!batchMode && canBatch ? (
                <Button
                  onClick={() => {
                    setBatchMode(true);
                    setSelectedIds([]);
                  }}
                >
                  表单批量操作
                </Button>
              ) : null}
              {batchMode ? (
                <>
                  <span>{`已选 ${selectedIds.length} 条`}</span>
                  <Button
                    onClick={() =>
                      setSelectedIds(
                        (queryReq.data?.rows ?? []).map((row) => row.id),
                      )
                    }
                  >
                    全选本页
                  </Button>
                  <Button
                    onClick={() => {
                      setBatchMode(false);
                      setSelectedIds([]);
                    }}
                  >
                    取消批量
                  </Button>
                  <Button type="primary" onClick={openBatchEdit}>
                    批量修改
                  </Button>
                </>
              ) : null}
            </div>
            {queryReq.error ? (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                title="台账加载失败，请重新查询"
                action={
                  <Button size="small" onClick={refresh}>
                    重新查询
                  </Button>
                }
              />
            ) : null}
            <Table<LedgerRecord>
              rowKey="id"
              columns={columns}
              dataSource={queryReq.data?.rows ?? []}
              rowSelection={
                batchMode
                  ? {
                      selectedRowKeys: selectedIds,
                      onChange: (keys) =>
                        setSelectedIds(keys.map((key) => String(key))),
                    }
                  : undefined
              }
              loading={
                queryReq.loading
                  ? { spinning: true, description: '正在加载台账…' }
                  : false
              }
              onChange={handleTableChange}
              scroll={{
                x: Math.max(totalWidth, 800),
                y: 'calc(100vh - 380px)',
              }}
              locale={{ emptyText }}
              pagination={{
                current: page,
                pageSize,
                total: queryReq.data?.total ?? 0,
                showSizeChanger: true,
                pageSizeOptions: [10, 20, 50, 100],
              }}
            />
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
        onCancel={() => setDrawerOpen(false)}
        onSaved={() => {
          setDrawerOpen(false);
          refresh();
        }}
        onMetaUpdated={() => metaReq.reload()}
        onRefresh={() => {
          metaReq.reload();
          refresh();
        }}
      />
      <BatchEditModal
        open={batchOpen}
        ledgerId={meta.ledger.id}
        form={snapshot.form}
        list={snapshot.list}
        recordIds={selectedIds}
        optionSources={optionSources}
        ctx={displayCtx}
        onCancel={() => setBatchOpen(false)}
        onDone={() => {
          setBatchOpen(false);
          setBatchMode(false);
          setSelectedIds([]);
          refresh();
        }}
      />
    </PageContainer>
  );
}
