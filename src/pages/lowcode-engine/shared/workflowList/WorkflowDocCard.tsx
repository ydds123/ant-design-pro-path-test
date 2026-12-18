import { Card, Tag, theme } from 'antd';
import type { ReactNode } from 'react';
import type { WorkflowCardModel } from '../../engine/rules/workflowCard';
import { pendingOperationTagLabel } from '../../engine/rules/workflowOperations';
import type { WorkflowDocRow } from '../../engine/serviceContract';
import StatusTag from '../workflow/StatusTag';

export interface WorkflowDocCardProps {
  model: WorkflowCardModel;
  currentNodeName: string | null;
  status: WorkflowDocRow['status'];
  /** 待生效操作（由服务端 WorkflowDocRow.pendingOperationKey 返回） */
  pendingOperationKey?: WorkflowDocRow['pendingOperationKey'];
  /** 点击卡片进入详情/审批页 */
  onOpen: () => void;
  /** 无障碍名称前缀：审批 / 查看 */
  ariaVerb?: string;
}

function nodeTag(
  name: string,
  token: ReturnType<typeof theme.useToken>['token'],
): ReactNode {
  return (
    <span
      title={name}
      style={{
        display: 'inline-block',
        maxWidth: 'min(140px, 100%)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        padding: '0 8px',
        fontSize: 13,
        lineHeight: '22px',
        color: token.colorPrimary,
        background: token.colorPrimaryBg,
        borderRadius: 6,
        verticalAlign: 'middle',
      }}
    >
      {name}
    </span>
  );
}

/**
 * APP 审批卡片（台账审批列表与任务列表集中页共用）：
 * 第一行标题 + 当前节点（蓝）+ 流程状态（状态色标签），
 * 下面按台账 APP 列配置展示字段。整张卡片是原生按钮，支持键盘打开。
 */
export default function WorkflowDocCard({
  model,
  currentNodeName,
  status,
  pendingOperationKey = null,
  onOpen,
  ariaVerb = '查看',
}: WorkflowDocCardProps) {
  const { token } = theme.useToken();
  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        borderRadius: 8,
        border: 'none',
        boxShadow: token.boxShadowTertiary,
      }}
      styles={{ body: { padding: 0 } }}
    >
      <button
        type="button"
        className="lc-app-card-button"
        aria-label={`${ariaVerb} ${model.title}`}
        title={model.title}
        onClick={onOpen}
        style={{
          display: 'block',
          width: '100%',
          padding: 12,
          border: 'none',
          background: 'transparent',
          font: 'inherit',
          color: 'inherit',
          textAlign: 'left',
          cursor: 'pointer',
          transition: 'background-color 120ms ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              fontSize: 16,
              fontWeight: 600,
              lineHeight: '22px',
              color: token.colorText,
              wordBreak: 'break-word',
            }}
          >
            {model.title}
          </div>
          <div
            data-testid="workflow-card-tags"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 4,
              flexShrink: 0,
              flexWrap: 'wrap',
              maxWidth: '55%',
              minWidth: 0,
            }}
          >
            {currentNodeName ? nodeTag(currentNodeName, token) : null}
            <span
              className="lc-app-status-wrap"
              title={status?.label ?? '—'}
              style={{
                display: 'inline-flex',
                minWidth: 0,
                maxWidth: '100%',
              }}
            >
              <StatusTag
                status={status?.optionId}
                info={
                  status ? { label: status.label, color: status.color } : null
                }
              />
            </span>
            {pendingOperationKey ? (
              <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                {pendingOperationTagLabel(pendingOperationKey)}
              </Tag>
            ) : null}
          </div>
        </div>
        {model.fields.map((field) => (
          <div
            key={field.key}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 4,
              marginTop: 8,
              fontSize: 13,
              lineHeight: '20px',
              color: token.colorTextSecondary,
            }}
          >
            <span
              title={field.label}
              style={{
                flex: '0 0 auto',
                maxWidth: '40%',
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {`${field.label}：`}
            </span>
            {field.status ? (
              <span
                className="lc-app-status-wrap"
                title={field.status.label}
                style={{
                  display: 'inline-flex',
                  minWidth: 0,
                  maxWidth: '100%',
                  flex: '0 1 auto',
                }}
              >
                <StatusTag status={status?.optionId} info={field.status} />
              </span>
            ) : (
              <span
                title={field.value}
                style={{
                  flex: '1 1 0',
                  minWidth: 0,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                }}
              >
                {field.value}
              </span>
            )}
          </div>
        ))}
      </button>
    </Card>
  );
}
