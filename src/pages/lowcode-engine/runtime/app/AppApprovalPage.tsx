import {
  ApartmentOutlined,
  ArrowRightOutlined,
  CheckOutlined,
  CloseOutlined,
  EllipsisOutlined,
  RollbackOutlined,
  SaveOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate, useParams } from '@umijs/max';
import { Alert, Button, Drawer, Empty, Result, Spin, theme } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  approvalActionLayout,
  pendingOperationAlertText,
} from '../../engine/rules/workflowOperations';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import type { ID, NodeOperationKey } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import ApprovalActionDialogs from '../../shared/workflow/ApprovalActionDialogs';
import { useApprovalTask } from '../../shared/workflow/useApprovalTask';
import AppApprovalForm from './AppApprovalForm';
import PhoneFrame from './PhoneFrame';
import { getPhoneContainer } from './phoneContainer';
import {
  BLOCK_BUTTON_STYLE,
  ICON_BUTTON_STYLE,
  TEXT_BUTTON_STYLE,
  TOUCH_SIZE,
} from './touchTargets';

const BACK_HINT = '返回任务列表';

const NODE_OP_META: Record<
  NodeOperationKey,
  { description: string; icon: ReactNode; danger?: boolean }
> = {
  approve: {
    description: '同意当前审批',
    icon: <CheckOutlined />,
  },
  draft: {
    description: '暂存当前节点填写的内容',
    icon: <SaveOutlined />,
  },
  back: {
    description: '把当前任务退回给目标节点重新处理',
    icon: <RollbackOutlined />,
  },
  terminate: {
    description: '终止后流程结束，记录不能再提交',
    icon: <StopOutlined />,
    danger: true,
  },
  transfer: {
    description: '把本人在当前任务中的办理身份交给其他人',
    icon: <SwapOutlined />,
  },
};

/**
 * APP 审批页（Q05 第 2 节）：
 * 标题「{台账名称}审批」，右上角胶囊「审批进度」；按当前节点表单内容渲染可折叠分组表单；
 * 底部「更多」（节点开启的退回/终止/转办）、「暂存」、「审批」（打开审批确认）。
 */
export default function AppApprovalPage() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const search = new URLSearchParams(location.search);
  const queryTaskId = search.get('taskId');
  const queryLedgerName = search.get('ledgerName') ?? '';

  const [moreOpen, setMoreOpen] = useState(false);
  const [ledgerName, setLedgerName] = useState(queryLedgerName);
  const bodyRef = useRef<HTMLDivElement>(null);

  const taskIdReq = useServiceRequest<ID | null>(
    () =>
      queryTaskId
        ? Promise.resolve(queryTaskId)
        : ledgerService
            .listWorkflowDocs({
              tab: 'todo',
              terminal: 'app',
              page: 1,
              pageSize: 1000,
            })
            .then(
              (page) =>
                page.rows.find(
                  (row) => row.ledgerCode === code && row.recordId === recordId,
                )?.taskId ?? null,
            ),
    [queryTaskId, code, recordId, currentUserId],
  );
  const taskId = queryTaskId ?? taskIdReq.data ?? null;

  const backToList = () => {
    navigate('/lowcode-engine/app/workflow/todo?tab=todo', { replace: true });
  };

  const task = useApprovalTask({
    open: Boolean(taskId),
    taskId,
    terminal: 'app',
    bodyRef,
    onCancel: backToList,
    onDone: () => {
      navigate('/lowcode-engine/app/workflow/todo?tab=todo', {
        replace: true,
      });
    },
  });

  const ledgerId = task.approval?.record.ledgerId ?? null;
  const ledgerNameReq = useServiceRequest<string | null>(
    () =>
      queryLedgerName
        ? Promise.resolve(queryLedgerName)
        : ledgerId
          ? ledgerService
              .getWorkflowRecordView(ledgerId, recordId, 'app')
              .then((view) => view.ledgerName)
              .catch(() => null)
          : Promise.resolve(null),
    [queryLedgerName, ledgerId, recordId, currentUserId],
  );
  useEffect(() => {
    if (ledgerNameReq.data) {
      setLedgerName(ledgerNameReq.data);
    }
  }, [ledgerNameReq.data]);

  const title = ledgerName ? `${ledgerName}审批` : '审批';
  const approval = task.approval;
  const permission = task.permission;
  const currentRecord = task.currentRecord;
  const layout = approvalActionLayout(approval?.operations ?? []);
  const otherOperations = layout.other;
  const hasOperations = otherOperations.length > 0;
  const busy = task.busy;

  const handleOperation = (key: NodeOperationKey) => {
    task.setActionError(undefined);
    if (key === 'approve') {
      task.handleApproveClick();
      return;
    }
    if (key === 'draft') {
      void task.handleDraft();
      return;
    }
    setMoreOpen(false);
    task.setOpDialog(key);
  };
  const userNameOf = (userId: ID) =>
    task.users.find((user) => user.id === userId)?.name ?? userId;

  const openProgress = () => {
    if (!approval) {
      return;
    }
    navigate(
      `/lowcode-engine/app/workflow/progress/${approval.record.ledgerId}/${approval.record.id}`,
    );
  };

  const progressButton = (
    <Button
      type="text"
      icon={<ApartmentOutlined />}
      disabled={!approval}
      onClick={openProgress}
      style={{
        ...TEXT_BUTTON_STYLE,
        paddingInline: 12,
        borderRadius: 18,
        color: token.colorPrimary,
        background: token.colorBgContainer,
      }}
    >
      审批进度
      <ArrowRightOutlined style={{ fontSize: 11, marginInlineStart: 2 }} />
    </Button>
  );

  if (taskIdReq.error) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={backToList}>
          <Result
            status="warning"
            title="待办任务加载失败，请重新加载"
            extra={
              <Button
                type="primary"
                style={TEXT_BUTTON_STYLE}
                onClick={taskIdReq.reload}
              >
                重新加载
              </Button>
            }
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (!queryTaskId && taskIdReq.loading) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={backToList} extra={progressButton}>
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            <Spin />
            <div
              style={{
                marginTop: 12,
                fontSize: 13,
                color: token.colorTextTertiary,
              }}
            >
              正在加载待办任务…
            </div>
          </div>
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (!taskId) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={backToList}>
          <Empty description="该记录暂无待办任务" style={{ padding: '40px 0' }}>
            <Button style={TEXT_BUTTON_STYLE} onClick={backToList}>
              {BACK_HINT}
            </Button>
          </Empty>
        </PhoneFrame>
      </PageContainer>
    );
  }

  const footer =
    approval && permission && currentRecord ? (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          background: token.colorBgContainer,
          borderTop: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        {hasOperations ? (
          <Button
            disabled={busy}
            aria-label="更多"
            onClick={() => setMoreOpen(true)}
            style={{
              ...TEXT_BUTTON_STYLE,
              minWidth: 56,
              height: TOUCH_SIZE + 8,
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 0,
              paddingInline: 12,
              background: token.colorPrimaryBg,
              border: 'none',
              color: token.colorPrimary,
              lineHeight: 1.1,
            }}
          >
            <EllipsisOutlined style={{ fontSize: 18 }} />
            <span style={{ fontSize: 12 }}>更多</span>
          </Button>
        ) : null}
        {layout.primary.map((operation, index) => {
          const isDraft = operation.key === 'draft';
          const loading = isDraft && task.pendingAction === 'draft';
          const isRightmost = index === layout.primary.length - 1;
          return (
            <Button
              key={operation.key}
              type={isRightmost ? 'primary' : 'default'}
              loading={loading}
              disabled={busy && !isDraft}
              onClick={() => handleOperation(operation.key)}
              style={{
                ...BLOCK_BUTTON_STYLE,
                height: TOUCH_SIZE + 8,
                flex: 1,
                fontWeight: 500,
              }}
            >
              {loading ? '保存中…' : operation.label}
            </Button>
          );
        })}
      </div>
    ) : null;

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title={title}
        onBack={backToList}
        extra={progressButton}
        footer={footer}
      >
        {task.approvalReq.error ? (
          <div style={{ padding: 12 }}>
            <Alert
              type="error"
              showIcon
              title="审批表单加载失败，请重新加载"
              description={task.approvalReq.error.message}
              action={
                <Button size="small" onClick={task.approvalReq.reload}>
                  重新加载
                </Button>
              }
            />
          </div>
        ) : !approval || !permission || !currentRecord ? (
          <div style={{ padding: '32px 0', textAlign: 'center' }}>
            <Spin />
            <div
              style={{
                marginTop: 12,
                fontSize: 13,
                color: token.colorTextTertiary,
              }}
            >
              正在加载审批表单…
            </div>
          </div>
        ) : (
          <div style={{ padding: 12 }}>
            {approval.pendingOperation ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 10 }}
                title={pendingOperationAlertText(
                  approval.pendingOperation,
                  userNameOf,
                )}
              />
            ) : null}
            {task.recoveredFromCache ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 10 }}
                title="已恢复上次未暂存的填写内容"
                description="检测到上次退出前缓存的表单内容，已自动恢复。点击「暂存」可保存到系统，或清除缓存后重新填写。"
                action={
                  <Button size="small" onClick={task.discardRecoveredDraft}>
                    清除缓存
                  </Button>
                }
              />
            ) : null}
            {task.platformFailed ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 10 }}
                title="选项来源或人员、部门数据加载失败，部分字段可能无法显示或选择"
                action={
                  <Button size="small" onClick={task.reloadPlatform}>
                    重新加载
                  </Button>
                }
              />
            ) : null}
            {task.actionError ? (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 10 }}
                title="操作未完成"
                description={task.actionError}
              />
            ) : null}
            <div ref={bodyRef}>
              <AppApprovalForm
                form={permission.form}
                values={task.values}
                errors={task.errors}
                record={currentRecord}
                optionSources={task.optionSources}
                selectCtx={task.selectCtx}
                ctx={task.displayCtx}
                readOnlyFieldIds={task.readonlyFieldIds}
                currentUserId={task.currentUserId}
                hiddenOptionIds={task.hiddenOptionIds}
                onChange={task.handleChange}
              />
            </div>
          </div>
        )}
      </PhoneFrame>

      <Drawer
        open={moreOpen}
        placement="bottom"
        size="48%"
        title="更多操作"
        onClose={() => setMoreOpen(false)}
        closable={false}
        extra={
          <Button
            type="text"
            aria-label="关闭更多操作"
            icon={<CloseOutlined />}
            style={ICON_BUTTON_STYLE}
            onClick={() => setMoreOpen(false)}
          />
        }
        getContainer={getPhoneContainer}
        rootStyle={{ position: 'absolute', inset: 0 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {otherOperations.map((operation) => {
            const meta = NODE_OP_META[operation.key];
            return (
              <Button
                key={operation.key}
                block
                disabled={busy}
                onClick={() => handleOperation(operation.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 12,
                  height: 'auto',
                  minHeight: 56,
                  padding: 8,
                  borderColor: token.colorBorderSecondary,
                  borderRadius: 8,
                  background: token.colorBgContainer,
                  textAlign: 'left',
                  color: meta.danger ? token.colorError : token.colorText,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: meta.danger
                      ? token.colorErrorBg
                      : token.colorPrimaryBg,
                    color: meta.danger ? token.colorError : token.colorPrimary,
                    fontSize: 16,
                    flex: '0 0 auto',
                  }}
                >
                  {meta.icon}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14 }}>
                    {operation.label}
                  </span>
                  <span
                    style={{
                      display: 'block',
                      marginTop: 4,
                      fontSize: 13,
                      color: token.colorTextTertiary,
                    }}
                  >
                    {meta.description}
                  </span>
                </span>
              </Button>
            );
          })}
        </div>
      </Drawer>

      <ApprovalActionDialogs task={task} getContainer={getPhoneContainer} />
    </PageContainer>
  );
}
