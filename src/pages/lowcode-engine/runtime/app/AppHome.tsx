import { BellOutlined, RightOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import { Alert, Button, Empty, Spin, Tooltip, theme } from 'antd';
import { useMemo } from 'react';
import { appHomeGroups } from '../../engine/rules/appCard';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import { MenuIcon } from '../../shared/MenuIcon';
import { useServiceRequest } from '../../shared/useServiceRequest';
import PhoneFrame from './PhoneFrame';

const EMPTY_TEXT = '暂无可用台账';

/**
 * APP 首页（PRD 4.2「进入与卡片展示」）：列出本端可见、由引擎注册的台账菜单，
 * 按上级菜单分组并显示图标；点击进入卡片列表。演示环境用手机外框模拟 APP。
 */
export default function AppHome() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const visibleReq = useServiceRequest(
    () => ledgerService.listVisibleMenus('app'),
    [currentUserId],
  );
  const menusReq = useServiceRequest(
    () => ledgerService.listMenus('app'),
    [currentUserId],
  );
  // Q05：首页待办入口显示 tabCounts.todo，点击进入任务列表「我的待办」。
  const todoReq = useServiceRequest(
    () =>
      ledgerService
        .listWorkflowDocs({
          tab: 'todo',
          terminal: 'app',
          page: 1,
          pageSize: 1,
        })
        .then((page) => page.tabCounts.todo),
    [currentUserId],
  );

  const loading = visibleReq.loading || menusReq.loading;
  const error = visibleReq.error ?? menusReq.error;
  const groups = useMemo(
    () =>
      visibleReq.data && menusReq.data
        ? appHomeGroups(visibleReq.data, menusReq.data)
        : [],
    [visibleReq.data, menusReq.data],
  );

  const reload = () => {
    visibleReq.reload();
    menusReq.reload();
  };

  const body = (
    <div style={{ padding: 8 }}>
      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          onClick={() => navigate('/lowcode-engine/app/workflow/todo?tab=todo')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            minHeight: 56,
            padding: '10px 12px',
            border: 'none',
            borderRadius: 6,
            background: token.colorBgContainer,
            font: 'inherit',
            textAlign: 'left',
            cursor: 'pointer',
            color: token.colorText,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 36,
              height: 36,
              borderRadius: 6,
              background: token.colorPrimaryBg,
              color: token.colorPrimary,
              fontSize: 18,
            }}
          >
            <BellOutlined />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14 }}>我的待办</span>
            <span
              style={{
                display: 'block',
                marginTop: 2,
                fontSize: 12,
                color: token.colorTextTertiary,
              }}
            >
              任务列表
            </span>
          </span>
          {todoReq.loading ? (
            <Spin size="small" />
          ) : todoReq.error ? (
            <span style={{ fontSize: 12, color: token.colorError }}>
              待办数加载失败
            </span>
          ) : (
            <span
              role="status"
              aria-label={`待办数 ${todoReq.data ?? 0}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 22,
                height: 22,
                padding: '0 6px',
                borderRadius: 11,
                background:
                  (todoReq.data ?? 0) > 0
                    ? token.colorError
                    : token.colorFillTertiary,
                color:
                  (todoReq.data ?? 0) > 0
                    ? token.colorTextLightSolid
                    : token.colorTextTertiary,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {todoReq.data ?? 0}
            </span>
          )}
          <RightOutlined style={{ color: token.colorTextQuaternary }} />
        </button>
        {todoReq.error ? (
          <div style={{ marginTop: 4, textAlign: 'right' }}>
            <Button
              type="link"
              size="small"
              style={{ paddingInline: 4 }}
              onClick={todoReq.reload}
            >
              重新加载待办数
            </Button>
          </div>
        ) : null}
      </div>
      {loading ? (
        <div style={{ padding: '64px 0', textAlign: 'center' }}>
          <Spin />
          <div style={{ marginTop: 12, color: token.colorTextTertiary }}>
            正在加载…
          </div>
        </div>
      ) : null}
      {!loading && error ? (
        <Alert
          type="error"
          showIcon
          title="加载失败，请重新加载"
          action={
            <Button size="small" onClick={reload}>
              重新加载
            </Button>
          }
        />
      ) : null}
      {!loading && !error && groups.length === 0 ? (
        <Empty
          description={EMPTY_TEXT}
          style={{ padding: '40px 0' }}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : null}
      {!loading && !error
        ? groups.map((group) => (
            <div key={group.key ?? 'ungrouped'} style={{ marginBottom: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 4,
                  marginBottom: 6,
                  paddingInline: 4,
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 500,
                    color: token.colorText,
                  }}
                >
                  {group.name}
                </span>
                <span style={{ fontSize: 12, color: token.colorTextTertiary }}>
                  {`（${group.items.length}）`}
                </span>
              </div>
              <div>
                {group.items.map(({ menu, code }) => {
                  // A-08：置灰入口说明原因，避免用户点了没反应也不知道为什么。
                  const entry = (
                    <button
                      type="button"
                      disabled={!code}
                      onClick={() => {
                        if (code) {
                          navigate(`/lowcode-engine/app/ledger/${code}`);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        width: '100%',
                        minHeight: 56,
                        marginBottom: 8,
                        padding: '10px 12px',
                        border: 'none',
                        borderRadius: 6,
                        background: code
                          ? token.colorBgContainer
                          : token.colorFillTertiary,
                        font: 'inherit',
                        textAlign: 'left',
                        cursor: code ? 'pointer' : 'not-allowed',
                        color: code ? token.colorText : token.colorTextDisabled,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 36,
                          height: 36,
                          borderRadius: 6,
                          background: code
                            ? token.colorPrimaryBg
                            : token.colorFillTertiary,
                          color: code
                            ? token.colorPrimary
                            : token.colorTextDisabled,
                          fontSize: 18,
                        }}
                      >
                        <MenuIcon iconKey={menu.icon} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>
                        {menu.name}
                      </span>
                      <RightOutlined
                        style={{ color: token.colorTextQuaternary }}
                      />
                    </button>
                  );
                  if (code) {
                    return (
                      <span key={menu.id} style={{ display: 'block' }}>
                        {entry}
                      </span>
                    );
                  }
                  return (
                    <Tooltip key={menu.id} title="暂无可用的台账页面">
                      <span style={{ display: 'block' }}>{entry}</span>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          ))
        : null}
    </div>
  );

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame title="台账">{body}</PhoneFrame>
    </PageContainer>
  );
}
