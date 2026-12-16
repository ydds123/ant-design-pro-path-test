import {
  ApartmentOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  EllipsisOutlined,
  RollbackOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useNavigate, useParams } from '@umijs/max';
import { Alert, Button, Drawer, Empty, Result, Spin } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import type { ID } from '../../engine/types';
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

type NodeOpKey = 'back' | 'terminate' | 'transfer';

const NODE_OP_ITEMS: Array<{
  key: NodeOpKey;
  label: string;
  description: string;
  icon: ReactNode;
  danger?: boolean;
}> = [
  {
    key: 'back',
    label: '退回',
    description: '把当前任务退回给目标节点重新处理',
    icon: <RollbackOutlined />,
  },
  {
    key: 'terminate',
    label: '终止',
    description: '终止后流程结束，记录不能再提交',
    icon: <StopOutlined />,
    danger: true,
  },
  {
    key: 'transfer',
    label: '转办',
    description: '把本人在当前任务中的办理身份交给其他人',
    icon: <SwapOutlined />,
  },
];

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
  const node = approval?.node;
  const operationItems = NODE_OP_ITEMS.filter((item) => {
    if (!node) {
      return false;
    }
    return node.operations[item.key];
  });
  const hasOperations = operationItems.length > 0;
  const busy = task.busy;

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
        paddingInline: 10,
        borderRadius: 18,
        color: '#fff',
        background: 'rgba(255,255,255,0.2)',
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
          <div style={{ padding: '64px 0', textAlign: 'center' }}>
            <Spin />
            <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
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
          background: '#fff',
          borderTop: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <Button
          disabled={busy || !hasOperations}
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
            paddingInline: 10,
            background: '#eef1ff',
            border: 'none',
            color: '#4c5efd',
            lineHeight: 1.1,
          }}
        >
          <EllipsisOutlined style={{ fontSize: 18 }} />
          <span style={{ fontSize: 12 }}>更多</span>
        </Button>
        <Button
          loading={task.pendingAction === 'draft'}
          disabled={busy && task.pendingAction !== 'draft'}
          onClick={() => void task.handleDraft()}
          style={{
            ...BLOCK_BUTTON_STYLE,
            height: TOUCH_SIZE + 8,
            flex: 1,
            background: '#eef1ff',
            border: 'none',
            color: '#4c5efd',
            fontWeight: 500,
          }}
        >
          {task.pendingAction === 'draft' ? '保存中…' : '暂存'}
        </Button>
        <Button
          type="primary"
          disabled={busy}
          onClick={task.handleApproveClick}
          style={{
            ...BLOCK_BUTTON_STYLE,
            height: TOUCH_SIZE + 8,
            flex: 1,
            fontWeight: 500,
          }}
        >
          审批
        </Button>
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
          <div style={{ padding: '64px 0', textAlign: 'center' }}>
            <Spin />
            <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
              正在加载审批表单…
            </div>
          </div>
        ) : (
          <div style={{ padding: 10 }}>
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
                onChange={task.handleChange}
              />
            </div>
          </div>
        )}
      </PhoneFrame>

      <Drawer
        open={moreOpen}
        placement="bottom"
        size="auto"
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
          {operationItems.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              onClick={() => {
                setMoreOpen(false);
                task.setActionError(undefined);
                task.setOpDialog(item.key);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                width: '100%',
                minHeight: 56,
                padding: '8px 12px',
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                background: '#fff',
                font: 'inherit',
                textAlign: 'left',
                color: item.danger ? '#cf1322' : '#000',
                cursor: busy ? 'not-allowed' : 'pointer',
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
                  background: item.danger ? '#fff2f0' : '#eef1ff',
                  color: item.danger ? '#cf1322' : '#4c5efd',
                  fontSize: 16,
                }}
              >
                {item.icon}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15 }}>
                  {item.label}
                </span>
                <span
                  style={{
                    display: 'block',
                    marginTop: 2,
                    fontSize: 12,
                    color: 'rgba(0,0,0,0.45)',
                  }}
                >
                  {item.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </Drawer>

      <ApprovalActionDialogs task={task} getContainer={getPhoneContainer} />
    </PageContainer>
  );
}
