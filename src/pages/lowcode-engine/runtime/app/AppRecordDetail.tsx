import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate, useParams } from '@umijs/max';
import { App, Button, Modal, Result, Space, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type {
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import type { ID, LedgerRecord } from '../../engine/types';
import { APP_PHONE_CONTENT_ID } from '../../shared/detail/DetailTableDrawer';
import FormRenderer from '../../shared/FormRenderer';
import { DASH } from '../../shared/format';
import { recordLabel } from '../../shared/recordLabel';
import { useServiceRequest } from '../../shared/useServiceRequest';
import ApprovalPanel from '../../shared/workflow/ApprovalPanel';
import {
  isEditBlockedStatus,
  recordOpLabel,
} from '../../shared/workflow/operations';
import StatusTag from '../../shared/workflow/StatusTag';
import SubmitDialog from '../../shared/workflow/SubmitDialog';
import WorkflowTimeline from '../../shared/workflow/WorkflowTimeline';
import AppOverlay from './AppOverlay';
import AppRecordForm from './AppRecordForm';
import { type AppDetailOpKey, appDetailOps } from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { BLOCK_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

/** APP 弹窗留在手机外框内：与 FX2 详情抽屉使用同一个手机外框内容容器。 */
function appPhoneContainer(): HTMLElement {
  return document.getElementById(APP_PHONE_CONTENT_ID) ?? document.body;
}

/**
 * APP 记录详情（PRD 4.2「查看与编辑」+ P06 审批）：
 * 按正式表单分组只读展示；启用审批时顶部显示状态、当前节点、当前办理人，
 * 底部固定操作栏按状态与权限显示提交、审批、审批记录、撤回；
 * 审批与审批记录在手机外框内整页打开。
 */
export default function AppRecordDetail() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const searchParams = new URLSearchParams(location.search);
  const queryTaskId = searchParams.get('taskId');
  const autoApproveFlag = searchParams.get('approve') === '1';

  const [editing, setEditing] = useState(false);
  const [editingErrors, setEditingErrors] = useState<Record<ID, string>>({});
  const [submitOpen, setSubmitOpen] = useState(false);
  const [approvalTaskId, setApprovalTaskId] = useState<ID | null>(
    () => queryTaskId,
  );
  const [autoApprovePending, setAutoApprovePending] = useState(
    () => autoApproveFlag && !queryTaskId,
  );
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'app'),
    [code, currentUserId],
  );
  const meta = metaReq.data;
  const recordReq = useServiceRequest<LedgerRecord | null>(
    () =>
      meta
        ? ledgerService.getRecord(meta.ledger.id, recordId)
        : Promise.resolve(null),
    [meta?.ledger.id, recordId, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const todoReq = useServiceRequest(
    () =>
      meta
        ? ledgerService.listTodo({ ledgerId: meta.ledger.id, terminal: 'app' })
        : Promise.resolve([]),
    [meta?.ledger.id, currentUserId],
  );

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta?.ledger.currentVersion ?? 0,
    }),
    [usersReq.data, deptsReq.data, meta?.ledger.currentVersion],
  );

  // 从待办进入时带 taskId 直接打开审批；从待办之外的「审批」入口只带 approve=1，
  // 等待办数据到达后再打开。打开后清掉查询参数，避免刷新后重复打开。
  useEffect(() => {
    if (!queryTaskId && !autoApproveFlag) {
      return;
    }
    if (queryTaskId) {
      setApprovalTaskId(queryTaskId);
    }
    navigate(`/lowcode-engine/app/ledger/${code}/record/${recordId}`, {
      replace: true,
    });
  }, [autoApproveFlag, code, navigate, queryTaskId, recordId]);

  useEffect(() => {
    if (!autoApprovePending) {
      return;
    }
    if (!meta || !recordReq.data || todoReq.loading) {
      return;
    }
    if (todoReq.error) {
      setAutoApprovePending(false);
      message.error('待办加载失败，请重新加载');
      return;
    }
    setAutoApprovePending(false);
    const item = todoReq.data?.find((entry) => entry.recordId === recordId);
    if (item) {
      setApprovalTaskId(item.task.id);
    } else {
      message.warning('该记录暂无待办任务');
    }
  }, [
    autoApprovePending,
    meta,
    message,
    recordReq.data,
    recordId,
    todoReq.data,
    todoReq.error,
    todoReq.loading,
  ]);

  const back = () => navigate(`/lowcode-engine/app/ledger/${code}`);
  const title = meta?.version.snapshot.menu.name ?? '记录详情';

  // A-10：记录已被删除时不再给必然失败的「重新加载」，提示后回到列表（PRD 2.5「记录已删除」）。
  useEffect(() => {
    if (recordReq.error?.code !== 'NOT_FOUND') {
      return;
    }
    message.error('记录已删除');
    navigate(`/lowcode-engine/app/ledger/${code}`, { replace: true });
  }, [recordReq.error, message, navigate, code]);

  if (metaReq.error) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title="记录详情" onBack={back}>
          <Result
            status="warning"
            title={metaReq.error.message}
            extra={
              <Button style={TEXT_BUTTON_STYLE} onClick={back}>
                返回
              </Button>
            }
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (!meta || recordReq.loading || sourcesReq.loading) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={back}>
          <div
            style={{
              padding: '64px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            正在加载…
          </div>
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (recordReq.error?.code === 'NOT_FOUND') {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={back}>
          <div
            style={{
              padding: '64px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            记录已删除，正在返回台账列表…
          </div>
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (recordReq.error || !recordReq.data) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={back}>
          <Result
            status="error"
            title="记录加载失败，请重新加载"
            extra={
              <Space>
                <Button
                  type="primary"
                  style={TEXT_BUTTON_STYLE}
                  onClick={recordReq.reload}
                >
                  重新加载
                </Button>
                <Button style={TEXT_BUTTON_STYLE} onClick={back}>
                  返回
                </Button>
              </Space>
            }
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  const record = recordReq.data;
  const snapshot = meta.version.snapshot;
  const approvalInvolved = isApprovalInvolved(snapshot);
  const todoItem = todoReq.data?.find((item) => item.recordId === record.id);
  const canEdit =
    meta.allowedOps.includes('edit') && !isEditBlockedStatus(record.sys.status);
  const detailOps: AppDetailOpKey[] = approvalInvolved
    ? appDetailOps({
        involveApproval: approvalInvolved,
        status: record.sys.status,
        allowedOps: meta.allowedOps,
        isInitiator: record.sys.createBy === currentUserId,
        hasTodo: Boolean(todoItem),
        isAssignee:
          Boolean(todoItem) ||
          (record.sys.taskAssignee?.includes(currentUserId) ?? false),
      })
    : [];

  const reloadAfterChange = () => {
    recordReq.reload();
    todoReq.reload();
  };

  const handleSaved = () => {
    setEditing(false);
    setEditingErrors({});
    reloadAfterChange();
  };

  const openApproval = async () => {
    if (todoItem) {
      setApprovalTaskId(todoItem.task.id);
      return;
    }
    try {
      const fresh = await ledgerService.listTodo({
        ledgerId: meta.ledger.id,
        terminal: 'app',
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
        metaReq.reload();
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
    setEditing(true);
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
        terminal: 'app',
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
        metaReq.reload();
      }
      reloadAfterChange();
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleOp = (op: AppDetailOpKey) => {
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
    }
  };

  const overlay = editing ? (
    <AppRecordForm
      mode="edit"
      ledgerCode={code}
      record={record}
      meta={meta}
      optionSources={sourcesReq.data ?? []}
      displayCtx={displayCtx}
      initialErrors={editingErrors}
      onClose={() => {
        setEditing(false);
        setEditingErrors({});
      }}
      onSaved={handleSaved}
      onRefresh={() => {
        metaReq.reload();
        reloadAfterChange();
      }}
    />
  ) : approvalTaskId ? (
    <AppOverlay
      title="审批"
      contentClassName="lc-app-approval"
      onBack={() => setApprovalTaskId(null)}
    >
      <ApprovalPanel
        taskId={approvalTaskId}
        terminal="app"
        getContainer={appPhoneContainer}
        onDone={() => {
          setApprovalTaskId(null);
          reloadAfterChange();
        }}
        onRefresh={() => {
          reloadAfterChange();
          metaReq.reload();
        }}
        onClose={() => setApprovalTaskId(null)}
      />
    </AppOverlay>
  ) : timelineOpen ? (
    <AppOverlay
      title="审批记录"
      contentClassName="lc-app-timeline"
      onBack={() => setTimelineOpen(false)}
    >
      <WorkflowTimeline
        ledgerId={meta.ledger.id}
        recordId={record.id}
        terminal="app"
      />
    </AppOverlay>
  ) : null;

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title={title}
        onBack={back}
        extra={
          canEdit ? (
            <Tooltip title="编辑记录">
              <Button
                type="primary"
                style={TEXT_BUTTON_STYLE}
                onClick={() => {
                  setEditingErrors({});
                  setEditing(true);
                }}
              >
                编辑
              </Button>
            </Tooltip>
          ) : null
        }
        footer={
          detailOps.length > 0 ? (
            <div
              style={{
                display: 'flex',
                gap: 8,
                padding: 12,
                background: '#fff',
                borderTop: '1px solid #f0f0f0',
              }}
            >
              {detailOps.map((op) => (
                <Button
                  key={op}
                  type={
                    op === 'submit' || op === 'approve' ? 'primary' : 'default'
                  }
                  style={{
                    ...BLOCK_BUTTON_STYLE,
                    flex: 1,
                    minWidth: 0,
                    paddingInline: 8,
                  }}
                  onClick={() => handleOp(op)}
                >
                  {recordOpLabel(op)}
                </Button>
              ))}
            </div>
          ) : null
        }
        overlay={overlay}
      >
        <div
          id={APP_PHONE_CONTENT_ID}
          style={{ position: 'relative', height: '100%' }}
        >
          <div style={{ padding: 12 }}>
            {approvalInvolved ? (
              <div
                style={{
                  background: '#fff',
                  borderRadius: 6,
                  padding: 12,
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ color: 'rgba(0,0,0,0.65)' }}>状态：</span>
                  <StatusTag status={record.sys.status} />
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    lineHeight: '20px',
                    color: 'rgba(0,0,0,0.65)',
                  }}
                >
                  {'当前节点：'}
                  <span style={{ color: 'rgba(0,0,0,0.85)' }}>
                    {record.sys.taskNodeName ? record.sys.taskNodeName : DASH}
                  </span>
                </div>
                <div
                  style={{
                    marginTop: 2,
                    fontSize: 13,
                    lineHeight: '20px',
                    color: 'rgba(0,0,0,0.65)',
                  }}
                >
                  {'当前办理人：'}
                  <span style={{ color: 'rgba(0,0,0,0.85)' }}>
                    {formatSystemValue('taskAssignee', record, displayCtx)}
                  </span>
                </div>
              </div>
            ) : null}
            <FormRenderer
              form={snapshot.form}
              mode="view"
              values={record.values}
              record={record}
              optionSources={sourcesReq.data ?? []}
              ctx={displayCtx}
              layout="app"
              terminal="app"
            />
          </div>
        </div>
      </PhoneFrame>
      {submitOpen ? (
        <SubmitDialog
          open
          ledgerId={meta.ledger.id}
          recordId={record.id}
          workflow={snapshot.workflow}
          terminal="app"
          recordLabel={recordLabel(record, snapshot, displayCtx)}
          onCancel={() => setSubmitOpen(false)}
          onSubmitted={() => {
            setSubmitOpen(false);
            reloadAfterChange();
          }}
          onRefresh={() => {
            reloadAfterChange();
            metaReq.reload();
          }}
          onFieldIssues={handleSubmitFieldIssues}
          getContainer={appPhoneContainer}
        />
      ) : null}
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
