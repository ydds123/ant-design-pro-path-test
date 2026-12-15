import { RightOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import { Alert, Button, Card, Empty, Spin, Tag } from 'antd';
import { useMemo } from 'react';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { todoCardView } from './appWorkflow';
import PhoneFrame from './PhoneFrame';
import { TEXT_BUTTON_STYLE } from './touchTargets';

const LOADING_TEXT = '正在加载待办…';
const EMPTY_TEXT = '暂无待办';

/**
 * APP 我的待办（P06）：列出全部台账中当前用户的待办任务，
 * 卡片显示台账名、记录摘要、当前节点、发起人、提交时间；点击进入详情并直接打开审批。
 */
export default function AppTodoPage() {
  const navigate = useNavigate();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const todoReq = useServiceRequest(
    () => ledgerService.listTodo({ ledgerId: null, terminal: 'app' }),
    [currentUserId],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const users = usersReq.data ?? [];
  const items = useMemo(() => todoReq.data ?? [], [todoReq.data]);

  const openItem = (ledgerCode: string, recordId: string, taskId: string) => {
    navigate(
      `/lowcode-engine/app/ledger/${ledgerCode}/record/${recordId}?approve=1&taskId=${encodeURIComponent(taskId)}`,
    );
  };

  const error = todoReq.error;

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title="我的待办"
        onBack={() => navigate('/lowcode-engine/app')}
      >
        <div style={{ padding: 12 }}>
          {todoReq.loading && !todoReq.data ? (
            <div style={{ padding: '48px 0', textAlign: 'center' }}>
              <Spin />
              <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
                {LOADING_TEXT}
              </div>
            </div>
          ) : null}
          {!todoReq.loading && error ? (
            <Alert
              type="error"
              showIcon
              title="待办加载失败，请重新加载"
              description={error.message}
              action={
                <Button
                  size="small"
                  style={TEXT_BUTTON_STYLE}
                  onClick={todoReq.reload}
                >
                  重新加载
                </Button>
              }
            />
          ) : null}
          {!todoReq.loading && !error && usersReq.error ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              title="人员数据加载失败，发起人姓名可能显示为「—」"
              action={
                <Button size="small" onClick={usersReq.reload}>
                  重新加载
                </Button>
              }
            />
          ) : null}
          {!todoReq.loading && !error && items.length === 0 ? (
            <Empty
              description={EMPTY_TEXT}
              style={{ padding: '40px 0' }}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : null}
          {!error
            ? items.map((item) => {
                const view = todoCardView(item, users);
                return (
                  <Card
                    key={`${item.task.id}:${item.instance.id}`}
                    size="small"
                    style={{ marginBottom: 8 }}
                    styles={{ body: { padding: 12 } }}
                  >
                    <button
                      type="button"
                      aria-label={`审批 ${view.recordLabel}`}
                      onClick={() =>
                        openItem(item.ledgerCode, item.recordId, item.task.id)
                      }
                      style={{
                        display: 'block',
                        width: '100%',
                        minHeight: 44,
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        font: 'inherit',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          marginBottom: 6,
                        }}
                      >
                        <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                          {view.ledgerName}
                        </Tag>
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 15,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {view.recordLabel}
                        </span>
                        <RightOutlined style={{ color: 'rgba(0,0,0,0.25)' }} />
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          lineHeight: '20px',
                          color: 'rgba(0,0,0,0.65)',
                        }}
                      >
                        {`当前节点：${view.nodeName}`}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          lineHeight: '20px',
                          color: 'rgba(0,0,0,0.65)',
                        }}
                      >
                        {`发起人：${view.initiatorName}`}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          lineHeight: '20px',
                          color: 'rgba(0,0,0,0.65)',
                        }}
                      >
                        {`提交时间：${view.submittedAt}`}
                      </div>
                    </button>
                  </Card>
                );
              })
            : null}
        </div>
      </PhoneFrame>
    </PageContainer>
  );
}
