import {
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  type TableColumnsType,
  Tabs,
} from 'antd';
import { type ReactNode, useState } from 'react';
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
import { DASH, fmtDateTime } from '../shared/format';
import { useServiceRequest } from '../shared/useServiceRequest';
import ApprovalModal from '../shared/workflow/ApprovalModal';
import {
  docRowInstanceId,
  docRowLedgerCode,
  docRowTaskId,
  WORKFLOW_DOC_OP_LABELS,
} from '../shared/workflow/docRow';
import ProgressView from '../shared/workflow/ProgressView';
import StatusTag from '../shared/workflow/StatusTag';
import {
  buildWorkflowDocQuery,
  EMPTY_WORKFLOW_CENTER_FILTERS,
  WORKFLOW_TABS,
  type WorkflowCenterFilters,
} from './query';

interface AddableLedger {
  code: string;
  ledgerId: ID;
  name: string;
}

interface DrawerState {
  open: boolean;
  mode: RecordFormMode;
  code: string;
  meta: RuntimeMeta;
  record: LedgerRecord | null;
  errors?: Record<ID, string>;
}

function QueryField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div style={{ flex: '1 1 220px', minWidth: 190, maxWidth: 340 }}>
      <label
        htmlFor={htmlFor}
        style={{
          display: 'block',
          marginBottom: 6,
          fontWeight: 600,
          color: 'rgba(0,0,0,0.85)',
        }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * 流程审批集中页（Q04 第 3 节）：
 * 查询区 + 列表数据（五个页签、+ 新增、分页）；
 * 审批/进度/编辑/查看/提交/撤回/删除按 row.ops 展示。
 */
export default function WorkflowCenterPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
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
  const [approvalTarget, setApprovalTarget] = useState<{
    taskId: ID;
    ledgerName: string;
  } | null>(null);
  const [progressTarget, setProgressTarget] = useState<{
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
    const docs = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 1000,
    });
    const unique = new Map<string, AddableLedger>();
    for (const row of docs.rows) {
      const code = docRowLedgerCode(row);
      if (code && !unique.has(code)) {
        unique.set(code, {
          code,
          ledgerId: row.ledgerId,
          name: row.ledgerName,
        });
      }
    }
    const checked = await Promise.all(
      [...unique.values()].map(async (item) => {
        try {
          const meta = await ledgerService.getRuntimeMeta(item.code, 'web');
          return meta.allowedOps.includes('add') ? item : null;
        } catch {
          return null;
        }
      }),
    );
    return checked.filter((item): item is AddableLedger => item !== null);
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
    const code = docRowLedgerCode(row);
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

  const handleWithdrawRow = (row: WorkflowDocRow) => {
    const instanceId = docRowInstanceId(row);
    if (!instanceId) {
      message.error('流程实例不存在');
      refresh();
      return;
    }
    modal.confirm({
      title: '撤回流程',
      content:
        '撤回后记录状态变为「已撤回」，可修改后重新提交。确定撤回该流程？',
      okText: '确认撤回',
      cancelText: '取消',
      onOk: async () => {
        try {
          await ledgerService.withdrawInstance({
            instanceId,
            terminal: 'web',
            comment: '',
          });
          message.success('已撤回');
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          message.error(error.message);
          refresh();
        }
      },
    });
  };

  const handleDeleteRow = (row: WorkflowDocRow) => {
    modal.confirm({
      title: '删除记录',
      content: '确定删除这条记录？删除后，本记录及其明细将退出业务查询。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await ledgerService.deleteRecord(row.ledgerId, row.recordId);
          message.success('删除成功');
          if ((rowData?.rows.length ?? 0) === 1 && page > 1) {
            setPage(page - 1);
          }
          refresh();
        } catch (failure) {
          const error = failure as ServiceError;
          message.error(error.message);
          if (error.code === 'NOT_FOUND' || error.code === 'FORBIDDEN') {
            refresh();
          }
        }
      },
    });
  };

  const handleApproveRow = (row: WorkflowDocRow) => {
    const taskId = docRowTaskId(row);
    if (!taskId) {
      message.warning('该记录暂无待办任务');
      refresh();
      return;
    }
    setApprovalTarget({ taskId, ledgerName: row.ledgerName });
  };

  const handleOp = (op: WorkflowDocRow['ops'][number], row: WorkflowDocRow) => {
    switch (op) {
      case 'view': {
        const code = docRowLedgerCode(row);
        if (code) {
          navigate(`/lowcode-engine/ledger/${code}/record/${row.recordId}`);
        } else {
          message.error('缺少台账编码，无法打开详情');
        }
        break;
      }
      case 'edit':
        void openEdit(row);
        break;
      case 'submit':
        handleSubmitRow(row);
        break;
      case 'approve':
        handleApproveRow(row);
        break;
      case 'progress':
        setProgressTarget({
          ledgerId: row.ledgerId,
          recordId: row.recordId,
        });
        break;
      case 'withdraw':
        handleWithdrawRow(row);
        break;
      case 'delete':
        handleDeleteRow(row);
        break;
    }
  };

  const handleSelectLedger = async () => {
    if (!selectedLedgerCode || adding) {
      return;
    }
    const target = (addLedgersReq.data ?? []).find(
      (item) => item.code === selectedLedgerCode,
    );
    if (!target) {
      message.warning('请选择台账');
      return;
    }
    setAdding(true);
    try {
      const meta = await ledgerMeta(target.code);
      if (!meta.allowedOps.includes('add')) {
        message.error('当前用户没有该台账的新增权限');
        return;
      }
      setDrawer({
        open: true,
        mode: 'create',
        code: target.code,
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
      width: 230,
      render: (_value, row) => (
        <a
          href={`/lowcode-engine/ledger/${docRowLedgerCode(row) ?? ''}/record/${row.recordId}`}
          onClick={(event) => {
            event.preventDefault();
            handleOp('view', row);
          }}
          style={{ color: '#1677ff', fontWeight: 500 }}
        >
          {row.code ? `${row.title} ${row.code}` : row.title}
        </a>
      ),
    },
    {
      key: 'initiatorName',
      title: '发起人',
      width: 90,
      render: (_value, row) => row.initiatorName,
    },
    {
      key: 'deptName',
      title: '所属部门/区域',
      width: 150,
      render: (_value, row) => row.deptName || DASH,
    },
    {
      key: 'currentNodeName',
      title: '当前节点',
      width: 140,
      render: (_value, row) => row.currentNodeName ?? DASH,
    },
    {
      key: 'status',
      title: '流程状态',
      width: 104,
      render: (_value, row) => (
        <StatusTag
          status={row.status?.optionId}
          info={
            row.status
              ? { label: row.status.label, color: row.status.color }
              : null
          }
        />
      ),
    },
    {
      key: 'startedAt',
      title: '发起时间',
      width: 148,
      render: (_value, row) =>
        row.startedAt ? fmtDateTime(row.startedAt) : DASH,
    },
    {
      key: 'updatedAt',
      title: '更新时间',
      width: 148,
      render: (_value, row) => fmtDateTime(row.updatedAt),
    },
    {
      key: 'ops',
      title: '操作',
      width: 210,
      fixed: 'right',
      render: (_value, row) => (
        <Space size={0} wrap>
          {row.ops.map((op) => (
            <Button
              key={op}
              type="link"
              size="small"
              style={{ paddingInline: 4 }}
              danger={op === 'delete'}
              onClick={() => handleOp(op, row)}
            >
              {WORKFLOW_DOC_OP_LABELS[op]}
            </Button>
          ))}
        </Space>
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
      childrenContentStyle={{ padding: '12px 24px 16px' }}
    >
      <Card
        aria-label="流程审批查询"
        style={{ marginBottom: 12 }}
        styles={{ body: { padding: '16px 20px' } }}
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
              gap: '16px 20px',
            }}
          >
            <QueryField label="单据名称/编号" htmlFor="wf-query-keyword">
              <Input
                id="wf-query-keyword"
                allowClear
                placeholder="请输入单据名称、编号"
                value={formFilters.keyword}
                onChange={(event) =>
                  setFormFilters((previous) => ({
                    ...previous,
                    keyword: event.target.value,
                  }))
                }
              />
            </QueryField>
            <QueryField label="发起人" htmlFor="wf-query-initiator">
              <Select<ID>
                id="wf-query-initiator"
                allowClear
                showSearch={{ optionFilterProp: 'label' }}
                style={{ width: '100%' }}
                placeholder="请选择发起人"
                loading={filtersReq.loading}
                options={(filterOptions?.initiators ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                value={formFilters.initiatorId}
                onChange={(value) =>
                  setFormFilters((previous) => ({
                    ...previous,
                    initiatorId: value,
                  }))
                }
              />
            </QueryField>
            <QueryField label="当前节点" htmlFor="wf-query-node">
              <Select<string>
                id="wf-query-node"
                allowClear
                style={{ width: '100%' }}
                placeholder="请选择当前节点"
                loading={filtersReq.loading}
                options={(filterOptions?.nodeNames ?? []).map((name) => ({
                  value: name,
                  label: name,
                }))}
                value={formFilters.nodeName}
                onChange={(value) =>
                  setFormFilters((previous) => ({
                    ...previous,
                    nodeName: value,
                  }))
                }
              />
            </QueryField>
            <QueryField label="流程状态" htmlFor="wf-query-status">
              <Select<ID[]>
                id="wf-query-status"
                mode="multiple"
                allowClear
                showSearch={{ optionFilterProp: 'label' }}
                style={{ width: '100%' }}
                placeholder="请选择流程状态"
                loading={filtersReq.loading}
                options={(filterOptions?.statuses ?? []).map((item) => ({
                  value: item.optionId,
                  label: item.label,
                }))}
                value={formFilters.statusOptionIds}
                onChange={(value) =>
                  setFormFilters((previous) => ({
                    ...previous,
                    statusOptionIds: value,
                  }))
                }
              />
            </QueryField>
            <div
              style={{
                marginInlineStart: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingBottom: 1,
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

      <Card aria-label="列表数据" styles={{ body: { padding: '16px 20px' } }}>
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            marginBottom: 4,
            color: 'rgba(0,0,0,0.85)',
          }}
        >
          列表数据
        </div>
        <Tabs
          activeKey={activeTab}
          onChange={(key) => {
            setActiveTab(key as WorkflowDocTab);
            setPage(1);
          }}
          items={WORKFLOW_TABS.map((tab) => ({
            key: tab.key,
            label: `${tab.label} (${tabCounts[tab.key] ?? 0})`,
          }))}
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
            scroll={{ x: 1220 }}
            locale={{ emptyText: <Empty description="暂无数据" /> }}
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
        width={480}
        onCancel={() => {
          if (!adding) {
            setAddOpen(false);
          }
        }}
        mask={{ closable: false }}
        closable={!adding}
        keyboard={!adding}
        footer={
          <Space style={{ float: 'right' }}>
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
          </Space>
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
          <div style={{ padding: 24, textAlign: 'center' }}>
            <Spin />
            <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
              正在加载可选台账…
            </div>
          </div>
        ) : (addLedgersReq.data ?? []).length === 0 ? (
          <Empty description="暂无可新增的审批台账" />
        ) : (
          <div>
            <label
              htmlFor="workflow-add-ledger"
              style={{ display: 'block', marginBottom: 6 }}
            >
              台账
            </label>
            <Select<string>
              id="workflow-add-ledger"
              style={{ width: '100%' }}
              showSearch={{ optionFilterProp: 'label' }}
              placeholder="请选择台账"
              options={(addLedgersReq.data ?? []).map((item) => ({
                value: item.code,
                label: item.name,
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

      <ApprovalModal
        open={approvalTarget !== null}
        taskId={approvalTarget?.taskId ?? null}
        ledgerName={approvalTarget?.ledgerName ?? ''}
        terminal="web"
        onCancel={() => setApprovalTarget(null)}
        onDone={() => {
          setApprovalTarget(null);
          refresh();
        }}
        onRefresh={refresh}
      />

      {progressTarget ? (
        <ProgressView
          open
          ledgerId={progressTarget.ledgerId}
          recordId={progressTarget.recordId}
          terminal="web"
          refreshKey={refreshTick}
          onCancel={() => setProgressTarget(null)}
        />
      ) : null}
    </PageContainer>
  );
}
