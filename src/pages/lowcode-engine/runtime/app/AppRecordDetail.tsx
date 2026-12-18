import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate, useParams } from '@umijs/max';
import { App, Button, Modal, Result, Space, Tag, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { recordWorkflowStage } from '../../engine/rules/dataScope';
import { displayStatus } from '../../engine/rules/displayStatus';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { formatSystemValue } from '../../engine/rules/fieldDisplay';
import { isApprovalInvolved } from '../../engine/rules/workflow';
import { pendingOperationTagLabel } from '../../engine/rules/workflowOperations';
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
import {
  isEditBlockedStatus,
  recordOpLabel,
} from '../../shared/workflow/operations';
import StatusTag from '../../shared/workflow/StatusTag';
import AppRecordForm from './AppRecordForm';
import { type AppDetailOpKey, appDetailOps } from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { getPhoneContainer } from './phoneContainer';
import { BLOCK_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

/**
 * APP 记录详情（PRD 4.2「查看与编辑」）：
 * 按正式表单分组只读展示；启用审批时顶部显示状态、当前节点、当前办理人，
 * 底部固定操作栏按状态与权限显示提交、审批、审批记录、撤回；
 * 审批进入独立的 APP 审批页，审批进度进入独立的 APP 审批进度页。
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
  const [submitSubmitting, setSubmitSubmitting] = useState(false);
  const [autoApprovePending, setAutoApprovePending] = useState(
    () => autoApproveFlag && !queryTaskId,
  );
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);

  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'app'),
    [code, currentUserId],
  );
  const meta = metaReq.data;
  const workflowInstances = useDemoState((state) => state.workflowInstances);
  const workflowStage = useDemoState((state) =>
    meta
      ? recordWorkflowStage(state, {
          id: recordId,
          ledgerId: meta.ledger.id,
        })
      : null,
  );
  const recordReq = useServiceRequest<LedgerRecord | null>(
    () =>
      meta
        ? ledgerService.getRecord(meta.ledger.id, recordId)
        : Promise.resolve(null),
    [meta?.ledger.id, recordId, currentUserId],
  );
  const docReq = useServiceRequest(
    () =>
      meta && isApprovalInvolved(meta.version.snapshot)
        ? ledgerService.listWorkflowDocs({
            tab: 'all',
            terminal: 'app',
            ledgerId: meta.ledger.id,
            page: 1,
            pageSize: 1000,
          })
        : Promise.resolve(null),
    [meta?.ledger.id, currentUserId],
  );
  const pendingOperationKey = useMemo(
    () =>
      (docReq.data?.rows ?? []).find(
        (row) => row.ledgerId === meta?.ledger.id && row.recordId === recordId,
      )?.pendingOperationKey ?? null,
    [docReq.data, meta?.ledger.id, recordId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const todoReq = useServiceRequest(
    () =>
      meta && isApprovalInvolved(meta.version.snapshot)
        ? ledgerService.listWorkflowDocs({
            tab: 'todo',
            terminal: 'app',
            page: 1,
            pageSize: 1000,
          })
        : Promise.resolve(null),
    [meta?.ledger.id, currentUserId],
  );

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta?.ledger.currentVersion ?? 0,
      optionSources: sourcesReq.data,
      statusSourceId: meta?.version.snapshot.workflow.statusSourceId,
    }),
    [
      usersReq.data,
      deptsReq.data,
      meta?.ledger.currentVersion,
      meta?.version.snapshot.workflow.statusSourceId,
      sourcesReq.data,
    ],
  );

  const back = () => navigate(`/lowcode-engine/app/ledger/${code}`);
  const title = meta?.version.snapshot.menu.name ?? '记录详情';

  // 从待办进入时带 taskId，直接转到 APP 审批页；带 approve=1 时等待办数据到达后再转。
  useEffect(() => {
    if (!queryTaskId || !meta) {
      return;
    }
    const ledgerName = meta.version.snapshot.menu.name;
    navigate(
      `/lowcode-engine/app/workflow/approval/${code}/${recordId}?taskId=${encodeURIComponent(
        queryTaskId,
      )}&ledgerName=${encodeURIComponent(ledgerName)}`,
      { replace: true },
    );
  }, [queryTaskId, meta, code, recordId, navigate]);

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
    const item = (todoReq.data?.rows ?? []).find(
      (row) => row.recordId === recordId && row.ledgerId === meta.ledger.id,
    );
    if (item?.taskId) {
      navigate(
        `/lowcode-engine/app/workflow/approval/${code}/${recordId}?taskId=${encodeURIComponent(
          item.taskId,
        )}&ledgerName=${encodeURIComponent(item.ledgerName)}`,
        { replace: true },
      );
    } else {
      message.warning('该记录暂无待办任务');
      navigate(`/lowcode-engine/app/ledger/${code}/record/${recordId}`, {
        replace: true,
      });
    }
  }, [
    autoApprovePending,
    meta,
    message,
    navigate,
    recordReq.data,
    recordId,
    todoReq.data,
    todoReq.error,
    todoReq.loading,
    code,
  ]);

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
  const todoItem = (todoReq.data?.rows ?? []).find(
    (item) => item.recordId === record.id && item.ledgerId === meta.ledger.id,
  );
  const canEdit =
    meta.allowedOps.includes('edit') && !isEditBlockedStatus(workflowStage);
  const detailOps: AppDetailOpKey[] = approvalInvolved
    ? appDetailOps({
        involveApproval: approvalInvolved,
        status: workflowStage,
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

  const openApproval = () => {
    if (todoItem?.taskId) {
      navigate(
        `/lowcode-engine/app/workflow/approval/${code}/${record.id}?taskId=${encodeURIComponent(
          todoItem.taskId,
        )}&ledgerName=${encodeURIComponent(snapshot.menu.name)}`,
      );
      return;
    }
    message.warning('该记录暂无待办任务');
    reloadAfterChange();
  };

  const handleSubmitFieldIssues = (issues: ValidationIssue[]) => {
    const next: Record<ID, string> = {};
    for (const issue of issues) {
      if (issue.tab === 'form' && snapshot.form.fields[issue.target]) {
        next[issue.target] = issue.message;
      }
    }
    if (Object.keys(next).length > 0) {
      setEditingErrors(next);
      setEditing(true);
    }
  };

  const handleSubmitConfirm = async () => {
    if (submitSubmitting) {
      return;
    }
    setSubmitSubmitting(true);
    try {
      await ledgerService.submitRecord({
        ledgerId: meta.ledger.id,
        recordId: record.id,
        terminal: 'app',
      });
      message.success('已提交审批');
      setSubmitOpen(false);
      reloadAfterChange();
    } catch (failure) {
      const error = failure as ServiceError;
      if (error.code === 'VALIDATION') {
        message.error(error.message);
        setSubmitOpen(false);
        handleSubmitFieldIssues(error.issues ?? []);
        return;
      }
      message.error(error.message);
      setSubmitOpen(false);
      if (
        error.code === 'CONFLICT' ||
        error.code === 'FORBIDDEN' ||
        error.code === 'NOT_FOUND'
      ) {
        metaReq.reload();
      }
      reloadAfterChange();
    } finally {
      setSubmitSubmitting(false);
    }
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
        openApproval();
        break;
      case 'approvalRecord':
        navigate(
          `/lowcode-engine/app/workflow/progress/${meta.ledger.id}/${record.id}`,
        );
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
  ) : null;

  const submitLabel = recordLabel(record, snapshot, displayCtx);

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
                  <StatusTag
                    status={record.sys.status}
                    info={displayStatus(
                      record,
                      workflowInstances.find(
                        (instance) =>
                          instance.id === record.sys.workflowInstanceId,
                      ) ?? null,
                      sourcesReq.data ?? [],
                    )}
                    optionSources={sourcesReq.data}
                    statusSourceId={snapshot.workflow.statusSourceId}
                  />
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
                    {pendingOperationKey ? (
                      <Tag color="processing" style={{ marginInlineStart: 4 }}>
                        {pendingOperationTagLabel(pendingOperationKey)}
                      </Tag>
                    ) : null}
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

      <Modal
        open={submitOpen}
        title="提交审批"
        getContainer={getPhoneContainer}
        onCancel={() => {
          if (!submitSubmitting) {
            setSubmitOpen(false);
          }
        }}
        mask={{ closable: false }}
        closable={!submitSubmitting}
        keyboard={!submitSubmitting}
        footer={
          <Space style={{ float: 'right' }}>
            <Button
              disabled={submitSubmitting}
              onClick={() => setSubmitOpen(false)}
            >
              取消
            </Button>
            <Button
              type="primary"
              loading={submitSubmitting}
              onClick={() => void handleSubmitConfirm()}
            >
              {submitSubmitting ? '处理中…' : '确认提交'}
            </Button>
          </Space>
        }
      >
        <div>
          {submitLabel
            ? `确认提交「${submitLabel}」进入审批流程？`
            : '确认提交该记录进入审批流程？'}
        </div>
      </Modal>

      <Modal
        open={withdrawOpen}
        title="撤回流程"
        getContainer={getPhoneContainer}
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
