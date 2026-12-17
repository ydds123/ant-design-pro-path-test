import {
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Modal,
  Select,
  Spin,
  Table,
  type TableColumnsType,
  theme,
} from 'antd';
import { useState } from 'react';
import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import { ledgerService } from '../engine/service';
import type {
  RuntimeMeta,
  ServiceError,
  ValidationIssue,
  WorkflowDocRow,
  WorkflowDocTab,
} from '../engine/serviceContract';
import { useDemoState } from '../engine/store';
import type { ID, LedgerRecord } from '../engine/types';
import type { RecordFormMode } from '../runtime/web/RecordFormDrawer';
import RecordFormDrawer from '../runtime/web/RecordFormDrawer';
import { buildStatusFilterOptions } from '../shared/filters/statusOptions';
import { useServiceRequest } from '../shared/useServiceRequest';
import WorkflowFilters from '../shared/workflowList/WorkflowFilters';
import WorkflowRowActions from '../shared/workflowList/WorkflowRowActions';
import WorkflowTabs from '../shared/workflowList/WorkflowTabs';
import { workflowColumns } from '../shared/workflowList/workflowColumns';
import {
  buildWorkflowDocQuery,
  EMPTY_WORKFLOW_CENTER_FILTERS,
  type WorkflowCenterFilters,
} from './query';
import RecordViewModal from './RecordViewModal';

interface AddableLedger {
  ledgerId: ID;
  ledgerCode: string;
  ledgerName: string;
}

interface DrawerState {
  open: boolean;
  mode: RecordFormMode;
  code: string;
  meta: RuntimeMeta;
  record: LedgerRecord | null;
  errors?: Record<ID, string>;
}

/**
 * 流程审批集中页（Q04 第 3 节）：
 * 查询区 + 列表数据（五个页签、+ 新增、分页）；
 * 审批/进度/编辑/查看/提交/撤回/删除按 row.ops 展示。
 */
export default function WorkflowCenterPage() {
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const workflowInstances = useDemoState((state) => state.workflowInstances);
  const [activeTab, setActiveTab] = useState<WorkflowDocTab>('todo');
  const [formFilters, setFormFilters] = useState<WorkflowCenterFilters>(
    EMPTY_WORKFLOW_CENTER_FILTERS,
  );
  const [appliedFilters, setAppliedFilters] = useState<WorkflowCenterFilters>(
    EMPTY_WORKFLOW_CENTER_FILTERS,
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [selectedLedgerCode, setSelectedLedgerCode] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [viewTarget, setViewTarget] = useState<{
    ledgerId: ID;
    recordId: ID;
  } | null>(null);

  const filtersKey = JSON.stringify(appliedFilters);
  const listReq = useServiceRequest(
    () =>
      ledgerService.listWorkflowDocs(
        buildWorkflowDocQuery({
          tab: activeTab,
          page,
          pageSize,
          filters: appliedFilters,
        }),
      ),
    [activeTab, page, pageSize, filtersKey, currentUserId, refreshTick],
  );
  const filtersReq = useServiceRequest(
    () => ledgerService.listWorkflowDocFilters('web'),
    [currentUserId, refreshTick],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const addLedgersReq = useServiceRequest<AddableLedger[]>(async () => {
    if (!addOpen) {
      return [];
    }
    return ledgerService.listAddableWorkflowLedgers('web');
  }, [addOpen, currentUserId, refreshTick]);

  const rowData = listReq.data;
  const tabCounts = rowData?.tabCounts ?? {
    draft: 0,
    started: 0,
    todo: 0,
    done: 0,
    all: 0,
  };
  const optionSources = sourcesReq.data ?? [];
  const users = usersReq.data ?? [];
  const depts = deptsReq.data ?? [];

  const refresh = () => {
    setRefreshTick((value) => value + 1);
  };

  const handleSearch = () => {
    setAppliedFilters({ ...formFilters });
    setPage(1);
    refresh();
  };

  const handleReset = () => {
    setFormFilters(EMPTY_WORKFLOW_CENTER_FILTERS);
    setAppliedFilters(EMPTY_WORKFLOW_CENTER_FILTERS);
    setPage(1);
    refresh();
  };

  const ledgerMeta = async (code: string): Promise<RuntimeMeta> =>
    ledgerService.getRuntimeMeta(code, 'web');

  const openEdit = async (row: WorkflowDocRow, errors?: Record<ID, string>) => {
    const code = row.ledgerCode;
    if (!code) {
      message.error('缺少台账编码，无法打开编辑');
      return;
    }
    try {
      const [meta, record] = await Promise.all([
        ledgerMeta(code),
        ledgerService.getRecord(row.ledgerId, row.recordId),
      ]);
      setDrawer({
        open: true,
        mode: 'edit',
        code,
        meta,
        record,
        errors,
      });
    } catch (failure) {
      const error = failure as ServiceError;
      message.error(error.message);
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
    modal.confirm({
      title: '提交审批',
      content: '确认提交该记录进入审批流程？',
      okText: '确认提交',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.submitRecord({
            ledgerId: row.ledgerId,
            recordId: row.recordId,
            terminal: 'web',
          });
          message.success('已提交审批');
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          if (error.code === 'VALIDATION') {
            const issues: ValidationIssue[] = error.issues ?? [];
            const formIssues = issues.filter(
              (issue) => issue.tab === 'form' && Boolean(issue.target),
            );
            message.error(error.message);
            if (formIssues.length > 0) {
              const next: Record<ID, string> = {};
              for (const issue of formIssues) {
                next[issue.target] = issue.message;
              }
              await openEdit(row, next);
            }
            return;
          }
          message.error(error.message);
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

  const handleSelectLedger = async () => {
    if (!selectedLedgerCode || adding) {
      return;
    }
    const target = (addLedgersReq.data ?? []).find(
      (item) => item.ledgerCode === selectedLedgerCode,
    );
    if (!target) {
      message.warning('请选择台账');
      return;
    }
    setAdding(true);
    try {
      const meta = await ledgerMeta(target.ledgerCode);
      if (!meta.allowedOps.includes('add')) {
        message.error('当前用户没有该台账的新增权限');
        return;
      }
      setDrawer({
        open: true,
        mode: 'create',
        code: target.ledgerCode,
        meta,
        record: null,
      });
      setAddOpen(false);
      setSelectedLedgerCode(undefined);
    } catch (failure) {
      message.error((failure as ServiceError).message);
    } finally {
      setAdding(false);
    }
  };

  const columns: TableColumnsType<WorkflowDocRow> = [
    {
      key: 'title',
      title: '单据名称',
      width: 240,
      render: (_value, row) => {
        const text = row.code ? `${row.title} ${row.code}` : row.title;
        return (
          <a
            href={`/lowcode-engine/ledger/${row.ledgerCode}/record/${row.recordId}`}
            title={text}
            onClick={(event) => {
              event.preventDefault();
              setViewTarget({
                ledgerId: row.ledgerId,
                recordId: row.recordId,
              });
            }}
            style={{
              display: 'block',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: token.colorLink,
              fontWeight: 500,
            }}
          >
            {text}
          </a>
        );
      },
    },
    ...workflowColumns({
      optionSources,
      workflowInstances,
      variant: 'center',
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
            setViewTarget({
              ledgerId: target.ledgerId,
              recordId: target.recordId,
            })
          }
          onEdit={(target) => void openEdit(target)}
          onSubmit={handleSubmitRow}
          onChanged={refresh}
          onDeleted={() => {
            if ((rowData?.rows.length ?? 0) === 1 && page > 1) {
              setPage(page - 1);
            }
          }}
        />
      ),
    },
  ];

  const displayCtx: DisplayCtx | null = drawer
    ? {
        users,
        depts,
        currentVersion: drawer.meta.ledger.currentVersion,
        optionSources,
        statusSourceId: drawer.meta.version.snapshot.workflow.statusSourceId,
      }
    : null;

  const filterOptions = filtersReq.data;
  const statusFilterOptions = buildStatusFilterOptions(
    filterOptions?.statuses ?? [],
    optionSources,
  );
  const hasActiveFilters =
    appliedFilters.keyword.trim().length > 0 ||
    Boolean(appliedFilters.initiatorId) ||
    Boolean(appliedFilters.nodeName) ||
    appliedFilters.statusOptionIds.length > 0;
  const emptyDescription = hasActiveFilters
    ? '未找到符合条件的单据，可调整筛选条件或重置后重试'
    : '当前页签暂无单据';

  return (
    <PageContainer
      title="流程审批"
      breadcrumb={{
        items: [
          { title: '首页', href: '/' },
          { title: '业务配置' },
          { title: '流程审批' },
        ],
      }}
      childrenContentStyle={{ padding: '12px 16px 16px' }}
    >
      <Card
        aria-label="流程审批查询"
        style={{ marginBottom: 12 }}
        styles={{ body: { padding: 16 } }}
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
          aria-label="流程审批查询"
          onSubmit={(event) => {
            event.preventDefault();
            handleSearch();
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
            <WorkflowFilters
              value={formFilters}
              onChange={(next) =>
                setFormFilters({
                  keyword: next.keyword ?? '',
                  initiatorId: next.initiatorId,
                  nodeName: next.nodeName,
                  statusOptionIds: next.statusOptionIds,
                })
              }
              filters={filterOptions}
              loading={filtersReq.loading}
              statusOptions={statusFilterOptions}
              showKeyword
              variant="center"
              idPrefix="wf-query"
            />
            <div
              style={{
                marginInlineStart: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Button
                type="primary"
                htmlType="submit"
                icon={<SearchOutlined />}
                loading={listReq.loading}
              >
                查询
              </Button>
              <Button
                htmlType="button"
                icon={<ReloadOutlined />}
                onClick={handleReset}
              >
                重置
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card aria-label="列表数据" styles={{ body: { padding: 16 } }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            marginBottom: 8,
            color: token.colorTextHeading,
          }}
        >
          列表数据
        </div>
        <WorkflowTabs
          activeKey={activeTab}
          tabCounts={tabCounts}
          onChange={(key) => {
            setActiveTab(key);
            setPage(1);
          }}
        />
        <div style={{ marginBottom: 12 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setSelectedLedgerCode(undefined);
              setAddOpen(true);
            }}
          >
            新增
          </Button>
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
          <Table<WorkflowDocRow>
            rowKey={(row) => `${row.ledgerId}:${row.recordId}`}
            columns={columns}
            dataSource={rowData?.rows ?? []}
            loading={
              listReq.loading
                ? { spinning: true, description: '正在加载列表…' }
                : false
            }
            scroll={{ x: 1270 }}
            locale={{ emptyText: <Empty description={emptyDescription} /> }}
            pagination={{
              current: page,
              pageSize,
              total: rowData?.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (total) => `共 ${total} 条`,
              showQuickJumper: true,
              locale: {
                items_per_page: '条/页',
                jump_to: '前往',
                page: '页',
              },
            }}
            onChange={(pagination) => {
              const nextSize = pagination.pageSize ?? pageSize;
              if (nextSize !== pageSize) {
                setPageSize(nextSize);
                setPage(1);
                return;
              }
              if (pagination.current && pagination.current !== page) {
                setPage(pagination.current);
              }
            }}
          />
        )}
      </Card>

      <Modal
        open={addOpen}
        title="选择台账"
        width={560}
        styles={{
          body: {
            maxHeight: '60vh',
            overflowX: 'hidden',
            overflowY: 'auto',
          },
        }}
        onCancel={() => {
          if (!adding) {
            setAddOpen(false);
          }
        }}
        mask={{ closable: false }}
        closable={!adding}
        keyboard={!adding}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button disabled={adding} onClick={() => setAddOpen(false)}>
              取消
            </Button>
            <Button
              type="primary"
              loading={adding}
              disabled={!selectedLedgerCode}
              onClick={() => void handleSelectLedger()}
            >
              确定
            </Button>
          </div>
        }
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
          <div>
            <label
              htmlFor="workflow-add-ledger"
              style={{
                display: 'block',
                marginBottom: 4,
                fontSize: 13,
                color: token.colorText,
              }}
            >
              台账
            </label>
            <Select<string>
              id="workflow-add-ledger"
              style={{ width: '100%' }}
              showSearch={{ optionFilterProp: 'label' }}
              placeholder="请选择台账"
              options={(addLedgersReq.data ?? []).map((item) => ({
                value: item.ledgerCode,
                label: item.ledgerName,
              }))}
              value={selectedLedgerCode}
              onChange={(value) => setSelectedLedgerCode(value)}
            />
          </div>
        )}
      </Modal>

      {drawer && displayCtx ? (
        <RecordFormDrawer
          open={drawer.open}
          mode={drawer.mode}
          ledgerCode={drawer.code}
          record={drawer.record}
          meta={drawer.meta}
          optionSources={optionSources}
          displayCtx={displayCtx}
          initialErrors={drawer.errors}
          onCancel={() => setDrawer(null)}
          onSaved={() => {
            setDrawer(null);
            refresh();
          }}
          onMetaUpdated={(meta) =>
            setDrawer((previous) =>
              previous ? { ...previous, meta } : previous,
            )
          }
          onRefresh={refresh}
        />
      ) : null}

      {viewTarget ? (
        <RecordViewModal
          ledgerId={viewTarget.ledgerId}
          recordId={viewTarget.recordId}
          optionSources={optionSources}
          users={users}
          depts={depts}
          onCancel={() => setViewTarget(null)}
        />
      ) : null}
    </PageContainer>
  );
}
