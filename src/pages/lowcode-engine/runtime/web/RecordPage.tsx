import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { App, Button, Card, Drawer, Modal, Result, Space } from 'antd';
import { useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type {
  RuntimeMeta,
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { ID } from '../../engine/types';
import { useBackButtonLabel } from '../../shared/a11y';
import FormRenderer from '../../shared/FormRenderer';
import { DASH } from '../../shared/format';
import { recordLabel } from '../../shared/recordLabel';
import { useServiceRequest } from '../../shared/useServiceRequest';
import ApprovalPanel from '../../shared/workflow/ApprovalPanel';
import {
  type RecordOpKey,
  recordOpLabel,
  visibleRecordOps,
} from '../../shared/workflow/operations';
import StatusTag from '../../shared/workflow/StatusTag';
import SubmitDialog from '../../shared/workflow/SubmitDialog';
import WorkflowTimeline from '../../shared/workflow/WorkflowTimeline';
import RecordFormDrawer from './RecordFormDrawer';

interface RecordDetailProps {
  code: string;
  recordId: string;
  meta: RuntimeMeta;
  onMetaReload?: () => void;
}

function RecordDetail({
  code,
  recordId,
  meta,
  onMetaReload,
}: RecordDetailProps) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingErrors, setEditingErrors] = useState<Record<ID, string>>({});
  const [submitOpen, setSubmitOpen] = useState(false);
  const [approvalTaskId, setApprovalTaskId] = useState<ID | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const recordReq = useServiceRequest(
    () => ledgerService.getRecord(meta.ledger.id, recordId),
    [meta.ledger.id, recordId, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const todoReq = useServiceRequest(
    () => ledgerService.listTodo({ ledgerId: meta.ledger.id, terminal: 'web' }),
    [meta.ledger.id, currentUserId],
  );
  const todoItem = todoReq.data?.find((item) => item.recordId === recordId);
  const snapshot = meta.version.snapshot;
  const approvalInvolved = isApprovalInvolved(snapshot);
  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta.ledger.currentVersion,
    }),
    [usersReq.data, deptsReq.data, meta.ledger.currentVersion],
  );

  const back = () => navigate(`/lowcode-engine/ledger/${code}`);
  useBackButtonLabel('返回台账列表');

  if (recordReq.error) {
    // 已删除记录给「返回列表」；其他失败才重试（PRD 4.1「维护时记录已被删除」、R-13）。
    const notFound = recordReq.error.code === 'NOT_FOUND';
    return (
      <PageContainer title={`${snapshot.menu.name}详情`} onBack={back}>
        <Result
          status={notFound ? 'info' : 'error'}
          title={notFound ? '记录已删除' : '记录加载失败，请重新加载'}
          subTitle={
            notFound
              ? '该记录已删除，已退出业务查询。'
              : recordReq.error.message
          }
          extra={
            notFound ? (
              <Button type="primary" onClick={back}>
                返回列表
              </Button>
            ) : (
              <Space>
                <Button onClick={back}>返回</Button>
                <Button type="primary" onClick={recordReq.reload}>
                  重新加载
                </Button>
              </Space>
            )
          }
        />
      </PageContainer>
    );
  }
  if (!recordReq.data) {
    return (
      <PageContainer
        title={`${snapshot.menu.name}详情`}
        loading
        onBack={back}
      />
    );
  }
  const record = recordReq.data;
  const optionFailed = Boolean(
    sourcesReq.error || usersReq.error || deptsReq.error,
  );
  const hasTodo = Boolean(todoItem);
  const isAssignee =
    hasTodo || (record.sys.taskAssignee?.includes(currentUserId) ?? false);
  const detailOps: RecordOpKey[] = visibleRecordOps({
    involveApproval: approvalInvolved,
    status: record.sys.status,
    allowedOps: meta.allowedOps,
    isInitiator: record.sys.createBy === currentUserId,
    hasTodo,
    isAssignee,
  }).filter((op) => op !== 'view' && op !== 'delete');

  const reloadAfterChange = () => {
    recordReq.reload();
    todoReq.reload();
  };

  const openApproval = async () => {
    if (todoItem) {
      setApprovalTaskId(todoItem.task.id);
      return;
    }
    try {
      const fresh = await ledgerService.listTodo({
        ledgerId: meta.ledger.id,
        terminal: 'web',
      });
      const item = fresh.find((entry) => entry.recordId === recordId);
      if (!item) {
        message.warning('该记录暂无待办任务');
        reloadAfterChange();
        return;
      }
      setApprovalTaskId(item.task.id);
    } catch (failure) {
      const error = failure as ServiceError;
      message.error(error.message);
      if (error.code === 'FORBIDDEN') {
        onMetaReload?.();
      }
      reloadAfterChange();
    }
  };

  const handleSubmitFieldIssues = (issues: ValidationIssue[]) => {
    const next: Record<ID, string> = {};
    for (const issue of issues) {
      if (issue.tab === 'form' && snapshot.form.fields[issue.target]) {
        next[issue.target] = issue.message;
      }
    }
    setSubmitOpen(false);
    if (Object.keys(next).length === 0) {
      reloadAfterChange();
      return;
    }
    setEditingErrors(next);
    setDrawerOpen(true);
  };

  const handleWithdrawConfirm = async () => {
    if (withdrawSubmitting) {
      return;
    }
    const instanceId = record.sys.workflowInstanceId;
    if (!instanceId) {
      message.error('流程实例不存在');
      setWithdrawOpen(false);
      reloadAfterChange();
      return;
    }
    setWithdrawSubmitting(true);
    try {
      await ledgerService.withdrawInstance({
        instanceId,
        terminal: 'web',
        comment: '',
      });
      message.success('已撤回');
      setWithdrawOpen(false);
      reloadAfterChange();
    } catch (failure) {
      const error = failure as ServiceError;
      message.error(error.message);
      setWithdrawOpen(false);
      if (error.code === 'FORBIDDEN') {
        onMetaReload?.();
      }
      reloadAfterChange();
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleOp = (op: RecordOpKey) => {
    switch (op) {
      case 'submit':
        setSubmitOpen(true);
        break;
      case 'approve':
        void openApproval();
        break;
      case 'approvalRecord':
        setTimelineOpen(true);
        break;
      case 'withdraw':
        setWithdrawOpen(true);
        break;
      case 'edit':
        setEditingErrors({});
        setDrawerOpen(true);
        break;
      default:
        break;
    }
  };

  return (
    <PageContainer title={`${snapshot.menu.name}详情`} onBack={back}>
      <Card size="small" style={{ marginBottom: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Space size={16} wrap>
            <span>
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>状态：</span>
              <StatusTag status={record.sys.status} />
            </span>
            <span>
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>当前节点：</span>
              {record.sys.taskNodeName ? record.sys.taskNodeName : DASH}
            </span>
            <span>
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>当前办理人：</span>
              {formatSystemValue('taskAssignee', record, displayCtx)}
            </span>
          </Space>
          {detailOps.length > 0 ? (
            <Space size={8} wrap>
              {detailOps.map((op) => (
                <Button
                  key={op}
                  size="small"
                  type={op === 'approve' ? 'primary' : 'default'}
                  onClick={() => handleOp(op)}
                >
                  {recordOpLabel(op)}
                </Button>
              ))}
            </Space>
          ) : null}
        </div>
      </Card>
      {optionFailed ? (
        <Result
          status="warning"
          title="选项来源或人员、部门数据加载失败，部分字段显示可能不完整"
          extra={
            <Button
              onClick={() => {
                if (sourcesReq.error) {
                  sourcesReq.reload();
                }
                if (usersReq.error) {
                  usersReq.reload();
                }
                if (deptsReq.error) {
                  deptsReq.reload();
                }
              }}
            >
              重新加载
            </Button>
          }
        />
      ) : null}
      <Card size="small">
        <FormRenderer
          form={snapshot.form}
          mode="view"
          values={record.values}
          record={record}
          optionSources={sourcesReq.data ?? []}
          ctx={displayCtx}
        />
      </Card>
      <RecordFormDrawer
        open={drawerOpen}
        mode="edit"
        ledgerCode={code}
        record={record}
        meta={meta}
        optionSources={sourcesReq.data ?? []}
        displayCtx={displayCtx}
        initialErrors={editingErrors}
        onCancel={() => {
          setDrawerOpen(false);
          setEditingErrors({});
        }}
        onSaved={() => {
          setDrawerOpen(false);
          setEditingErrors({});
          reloadAfterChange();
        }}
        onMetaUpdated={() => onMetaReload?.()}
        onRefresh={() => {
          reloadAfterChange();
          onMetaReload?.();
        }}
      />
      {submitOpen ? (
        <SubmitDialog
          open
          ledgerId={meta.ledger.id}
          recordId={record.id}
          workflow={snapshot.workflow}
          terminal="web"
          recordLabel={recordLabel(record, snapshot, displayCtx)}
          onCancel={() => setSubmitOpen(false)}
          onSubmitted={() => {
            setSubmitOpen(false);
            reloadAfterChange();
          }}
          onRefresh={() => {
            reloadAfterChange();
            onMetaReload?.();
          }}
          onFieldIssues={handleSubmitFieldIssues}
        />
      ) : null}
      <Drawer
        open={approvalTaskId !== null}
        title="审批"
        size={760}
        onClose={() => setApprovalTaskId(null)}
        mask={{ closable: false }}
      >
        {approvalTaskId ? (
          <ApprovalPanel
            taskId={approvalTaskId}
            terminal="web"
            onDone={() => {
              setApprovalTaskId(null);
              reloadAfterChange();
            }}
            onRefresh={() => {
              reloadAfterChange();
              onMetaReload?.();
            }}
            onClose={() => setApprovalTaskId(null)}
          />
        ) : null}
      </Drawer>
      <Drawer
        open={timelineOpen}
        title="审批记录"
        size={900}
        onClose={() => setTimelineOpen(false)}
      >
        {timelineOpen ? (
          <WorkflowTimeline
            ledgerId={meta.ledger.id}
            recordId={record.id}
            terminal="web"
          />
        ) : null}
      </Drawer>
      <Modal
        open={withdrawOpen}
        title="撤回流程"
        width={480}
        onCancel={() => {
          if (!withdrawSubmitting) {
            setWithdrawOpen(false);
          }
        }}
        mask={{ closable: false }}
        closable={!withdrawSubmitting}
        keyboard={!withdrawSubmitting}
        footer={
          <Space style={{ float: 'right' }}>
            <Button
              disabled={withdrawSubmitting}
              onClick={() => setWithdrawOpen(false)}
            >
              取消
            </Button>
            <Button
              type="primary"
              loading={withdrawSubmitting}
              onClick={() => void handleWithdrawConfirm()}
            >
              {withdrawSubmitting ? '处理中…' : '确认撤回'}
            </Button>
          </Space>
        }
      >
        <div>
          撤回后记录状态变为「已撤回」，可修改后重新提交。确定撤回该流程？
        </div>
      </Modal>
    </PageContainer>
  );
}

export default function RecordPage() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const navigate = useNavigate();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'web'),
    [code, currentUserId],
  );
  // PageContainer 自带的返回按钮 aria-label 是英文 "back"，这里改成中文（R2-C 重点 3）。
  useBackButtonLabel();

  if (metaReq.error) {
    const error = metaReq.error as ServiceError;
    return (
      <PageContainer title="记录详情">
        <Result
          status="error"
          title={error.message}
          subTitle="请重新加载；若仍失败，请联系台账配置人员核对入口与授权。"
          extra={
            <Space>
              <Button onClick={() => navigate('/lowcode-engine/console')}>
                返回
              </Button>
              <Button type="primary" onClick={metaReq.reload}>
                重新加载
              </Button>
            </Space>
          }
        />
      </PageContainer>
    );
  }
  if (!metaReq.data) {
    return <PageContainer title="记录详情" loading />;
  }
  return (
    <RecordDetail
      code={code}
      recordId={recordId}
      meta={metaReq.data}
      onMetaReload={metaReq.reload}
    />
  );
}
