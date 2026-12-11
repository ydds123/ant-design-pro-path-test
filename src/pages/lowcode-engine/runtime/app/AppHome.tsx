import { RightOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import { Alert, Button, Spin } from 'antd';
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
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const visibleReq = useServiceRequest(
    () => ledgerService.listVisibleMenus('app'),
    [currentUserId],
  );
  const menusReq = useServiceRequest(
    () => ledgerService.listMenus('app'),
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
    <div style={{ padding: 12 }}>
      {loading ? (
        <div style={{ padding: '64px 0', textAlign: 'center' }}>
          <Spin />
          <div style={{ marginTop: 12, color: 'rgba(0,0,0,0.45)' }}>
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
        <div
          style={{
            padding: '64px 0',
            textAlign: 'center',
            color: 'rgba(0,0,0,0.45)',
          }}
        >
          {EMPTY_TEXT}
        </div>
      ) : null}
      {!loading && !error
        ? groups.map((group) => (
            <div key={group.key ?? 'ungrouped'} style={{ marginBottom: 16 }}>
              <div
                style={{
                  marginBottom: 8,
                  color: 'rgba(0,0,0,0.45)',
                  fontSize: 13,
                }}
              >
                {group.name}
              </div>
              <div
                style={{
                  background: '#fff',
                  borderRadius: 12,
                  overflow: 'hidden',
                }}
              >
                {group.items.map(({ menu, code }) => (
                  <button
                    key={menu.id}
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
                      padding: '14px 12px',
                      border: 'none',
                      borderBottom: '1px solid #f5f5f5',
                      background: '#fff',
                      font: 'inherit',
                      textAlign: 'left',
                      cursor: code ? 'pointer' : 'not-allowed',
                      color: code ? undefined : 'rgba(0,0,0,0.35)',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        background: code ? '#e6f4ff' : '#f5f5f5',
                        color: code ? '#1677ff' : 'rgba(0,0,0,0.35)',
                        fontSize: 18,
                      }}
                    >
                      <MenuIcon iconKey={menu.icon} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>{menu.name}</span>
                    <RightOutlined style={{ color: 'rgba(0,0,0,0.25)' }} />
                  </button>
                ))}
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
