import type { TableColumnsType } from 'antd';
import { Alert, Button, Empty, Spin, Table, Tag, Timeline } from 'antd';
import { useMemo } from 'react';
import { ledgerService } from '../../engine/service';
import type {
  AttachmentValue,
  ID,
  Terminal,
  User,
  WorkflowAction,
} from '../../engine/types';
import { DASH, fmtDateTime } from '../format';
import { useServiceRequest } from '../useServiceRequest';
import StatusTag from './StatusTag';
import {
  buildNodeProgress,
  groupWorkflowInstances,
  INSTANCE_STATUS_KEY,
  NODE_PROGRESS_COLORS,
  NODE_PROGRESS_LABELS,
  WORKFLOW_ACTION_LABELS,
} from './timeline';

export interface WorkflowTimelineProps {
  ledgerId: ID;
  recordId: ID;
  /** Web / APP 共用；APP 可在手机外框内全屏展示 */
  terminal?: Terminal;
  /** 变化时重新读取（如外层操作后） */
  refreshKey?: number;
}

function nameOf(users: User[], userId: ID): string {
  return users.find((user) => user.id === userId)?.name ?? DASH;
}

function namesOf(users: User[], userIds: ID[]): string {
  if (userIds.length === 0) {
    return DASH;
  }
  const names = userIds.map((userId) => nameOf(users, userId));
  return names.length > 0 ? names.join('、') : DASH;
}

function attachmentsText(items: AttachmentValue[]): string {
  if (items.length === 0) {
    return DASH;
  }
  return items.map((item) => item.fileName).join('、');
}

function actionActor(action: WorkflowAction, users: User[]): string {
  if (action.action === 'cc') {
    const recipients = namesOf(users, action.ccUserIds);
    if (recipients !== DASH) {
      return recipients;
    }
    return nameOf(users, action.operatorId);
  }
  return nameOf(users, action.operatorId);
}

function actionText(action: WorkflowAction): string {
  const label = WORKFLOW_ACTION_LABELS[action.action];
  if (action.action === 'back' && action.targetNodeName) {
    return `${label}（至 ${action.targetNodeName}）`;
  }
  return label;
}

/**
 * 审批记录与流程进度（Web 与 APP 共用）：
 * 上半部按实例启动版本的审批节点顺序显示进度，下半部为审批记录表；
 * 多次提交按实例分组，最近的在上。
 */
export default function WorkflowTimeline({
  ledgerId,
  recordId,
  terminal = 'web',
  refreshKey,
}: WorkflowTimelineProps) {
  const detailReq = useServiceRequest(
    () => ledgerService.getWorkflowDetail(ledgerId, recordId, terminal),
    [ledgerId, recordId, terminal, refreshKey],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);

  const detail = detailReq.data;
  const users = usersReq.data ?? [];
  const groups = useMemo(
    () => (detail ? groupWorkflowInstances(detail) : []),
    [detail],
  );

  const columns: TableColumnsType<WorkflowAction> = [
    {
      key: 'time',
      title: '时间',
      width: 140,
      render: (_value, action) => fmtDateTime(action.createdAt),
    },
    {
      key: 'node',
      title: '节点',
      width: 130,
      render: (_value, action) => action.nodeName,
    },
    {
      key: 'actor',
      title: '办理人',
      width: 100,
      render: (_value, action) => actionActor(action, users),
    },
    {
      key: 'action',
      title: '动作',
      width: 140,
      render: (_value, action) => actionText(action),
    },
    {
      key: 'comment',
      title: '意见',
      render: (_value, action) =>
        action.comment.length > 0 ? action.comment : DASH,
    },
    {
      key: 'attachments',
      title: '附件',
      width: 140,
      render: (_value, action) => attachmentsText(action.attachments),
    },
  ];

  if (detailReq.error) {
    return (
      <Alert
        type="error"
        showIcon
        title="审批记录加载失败，请重新加载"
        description={detailReq.error.message}
        action={
          <Button size="small" onClick={detailReq.reload}>
            重新加载
          </Button>
        }
      />
    );
  }
  if (!detail) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <Spin />
        <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.45)' }}>
          正在加载审批记录…
        </div>
      </div>
    );
  }
  if (groups.length === 0) {
    return <Empty description="暂无审批记录" />;
  }

  const renderDetail = (groupIndex: number) => {
    const group = groups[groupIndex];
    const { instance, tasks, actions, definition } = group;
    const progress = buildNodeProgress(instance, definition, tasks, actions);
    const orderedActions = actions.slice().sort((left, right) => {
      if (left.createdAt !== right.createdAt) {
        return left.createdAt < right.createdAt ? -1 : 1;
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
    const attemptNumber = groups.length - groupIndex;
    const startedBy = nameOf(users, instance.startedBy);
    return (
      <div
        key={instance.id}
        style={{ marginBottom: 20 }}
        data-terminal={terminal}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 12,
            paddingBottom: 8,
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            {`第 ${attemptNumber} 次提交`}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              color: 'rgba(0,0,0,0.65)',
              fontSize: 13,
            }}
          >
            <span>{`提交时间：${fmtDateTime(instance.startedAt)}`}</span>
            <span>{`发起人：${startedBy}`}</span>
            <StatusTag status={INSTANCE_STATUS_KEY[instance.status]} />
          </span>
        </div>

        <div style={{ marginBottom: 8, fontWeight: 500 }}>流程进度</div>
        {progress.length === 0 ? (
          <div style={{ color: 'rgba(0,0,0,0.45)', marginBottom: 16 }}>
            暂无审批节点
          </div>
        ) : (
          <div style={{ marginBottom: 16 }}>
            <Timeline
              items={progress.map((item) => ({
                key: item.nodeId,
                color: NODE_PROGRESS_COLORS[item.status],
                content: (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>{item.nodeName}</span>
                      <Tag color={NODE_PROGRESS_COLORS[item.status]}>
                        {NODE_PROGRESS_LABELS[item.status]}
                      </Tag>
                    </div>
                    {item.assigneeIds.length > 0 || item.time ? (
                      <div
                        style={{
                          marginTop: 2,
                          color: 'rgba(0,0,0,0.65)',
                          fontSize: 13,
                        }}
                      >
                        {item.assigneeIds.length > 0
                          ? `办理人：${namesOf(users, item.assigneeIds)}`
                          : null}
                        {item.assigneeIds.length > 0 && item.time
                          ? ' · '
                          : null}
                        {item.time ? fmtDateTime(item.time) : null}
                      </div>
                    ) : null}
                  </div>
                ),
              }))}
            />
          </div>
        )}

        <div style={{ marginBottom: 8, fontWeight: 500 }}>审批记录</div>
        {usersReq.error ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 8 }}
            title="人员数据加载失败，办理人姓名可能显示为「—」"
            action={
              <Button size="small" onClick={usersReq.reload}>
                重新加载
              </Button>
            }
          />
        ) : null}
        <Table<WorkflowAction>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={orderedActions}
          pagination={false}
          scroll={{ x: 780 }}
          locale={{ emptyText: '暂无审批记录' }}
        />
      </div>
    );
  };

  return <div>{groups.map((_group, index) => renderDetail(index))}</div>;
}
