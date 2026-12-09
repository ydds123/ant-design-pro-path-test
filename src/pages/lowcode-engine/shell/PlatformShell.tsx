import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BuildOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  EnvironmentOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  FireOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from '@umijs/max';
import type { BreadcrumbProps, MenuProps } from 'antd';
import {
  App,
  Avatar,
  Breadcrumb,
  Button,
  ConfigProvider,
  Layout,
  Menu,
  Select,
  Spin,
} from 'antd';
import { useMemo } from 'react';
import { ledgerService } from '../engine/service';
import { useDemoState } from '../engine/store';
import type { PlatformMenu } from '../engine/types';
import { useServiceRequest } from '../shared/useServiceRequest';
import DemoPanel from './DemoPanel';

const { Header, Sider, Content } = Layout;

const ROOT = '/prd-preview/lowcode-engine';
const PLATFORM_ROOT_NAME = '平台底座';
const CONSOLE_NAME = '台账配置引擎';

/** 图标库里的 key 都是 @ant-design/icons 的真实组件名，这里显式映射，避免动态索引丢类型。 */
const ICONS: Record<string, React.ComponentType> = {
  AppstoreOutlined,
  ToolOutlined,
  SafetyCertificateOutlined,
  AlertOutlined,
  FileTextOutlined,
  DatabaseOutlined,
  SettingOutlined,
  TeamOutlined,
  ScheduleOutlined,
  EnvironmentOutlined,
  FireOutlined,
  ExperimentOutlined,
  DashboardOutlined,
  ProfileOutlined,
  BuildOutlined,
  AuditOutlined,
};

interface MenuNode extends PlatformMenu {
  children: MenuNode[];
}

function toTree(menus: PlatformMenu[]): MenuNode[] {
  const nodes = new Map<string, MenuNode>();
  for (const menu of menus) {
    nodes.set(menu.id, { ...menu, children: [] });
  }
  const roots: MenuNode[] = [];
  for (const menu of menus) {
    const node = nodes.get(menu.id);
    if (!node) {
      continue;
    }
    const parent = menu.parentId ? nodes.get(menu.parentId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function toItems(nodes: MenuNode[]): NonNullable<MenuProps['items']> {
  return nodes.map((node) => {
    const Icon = node.icon ? ICONS[node.icon] : undefined;
    return {
      key: node.id,
      icon: Icon ? <Icon /> : undefined,
      label: node.name,
      children: node.children.length > 0 ? toItems(node.children) : undefined,
    };
  });
}

type Crumb = NonNullable<BreadcrumbProps['items']>[number];

export default function PlatformShell() {
  return (
    <App>
      <ShellInner />
    </App>
  );
}

function ShellInner() {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname, search } = location;

  const menusVersion = useDemoState((state) => state.platform.menus);
  const rolesVersion = useDemoState((state) => state.platform.roles);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const ledgers = useDemoState((state) => state.ledgers);
  const depts = useDemoState((state) => state.platform.depts);
  const users = useDemoState((state) => state.platform.users);

  const {
    data: menus,
    loading,
    error,
    reload,
  } = useServiceRequest(
    () => ledgerService.listVisibleMenus('web'),
    [menusVersion, rolesVersion, currentUserId],
  );

  const visibleMenus = menus ?? [];

  const currentUser = users.find((user) => user.id === currentUserId);
  const currentDept = depts.find((dept) => dept.id === currentUser?.deptId);

  const ledgerMatch = pathname.match(
    /^\/prd-preview\/lowcode-engine\/ledger\/([^/]+)/,
  );
  const recordMatch = pathname.match(/\/record\/([^/]+)$/);
  const menuMatch = pathname.match(
    /^\/prd-preview\/lowcode-engine\/menu\/([^/]+)$/,
  );

  const selectedKey = useMemo(() => {
    if (
      pathname.startsWith(`${ROOT}/console`) ||
      pathname.startsWith(`${ROOT}/workbench`) ||
      pathname.startsWith(`${ROOT}/dedupe`)
    ) {
      return 'w-console';
    }
    if (ledgerMatch) {
      const ledger = ledgers.find((item) => item.code === ledgerMatch[1]);
      return visibleMenus.find((menu) => menu.ledgerId === ledger?.id)?.id;
    }
    return menuMatch?.[1];
  }, [pathname, ledgerMatch, menuMatch, ledgers, visibleMenus]);

  const crumbs = useMemo<Crumb[]>(() => {
    const home: Crumb = { title: '首页' };
    const platform: Crumb = { title: PLATFORM_ROOT_NAME };
    const consoleName: Crumb = { title: CONSOLE_NAME };

    if (pathname.startsWith(`${ROOT}/workbench`)) {
      const mode = new URLSearchParams(search).get('mode');
      return [
        home,
        platform,
        consoleName,
        { title: mode === 'edit' ? '编辑台账' : '新增台账' },
      ];
    }
    if (pathname.startsWith(`${ROOT}/dedupe`)) {
      return [home, platform, consoleName, { title: '处理重复数据' }];
    }

    const menuById = new Map(visibleMenus.map((menu) => [menu.id, menu]));
    const rootNameOf = (menu: PlatformMenu | undefined): string => {
      let cursor = menu;
      let top: PlatformMenu | undefined = menu;
      while (cursor?.parentId) {
        const parent = menuById.get(cursor.parentId);
        if (!parent) {
          break;
        }
        top = parent;
        cursor = parent;
      }
      return top?.name ?? '';
    };

    if (ledgerMatch) {
      const ledger = ledgers.find((item) => item.code === ledgerMatch[1]);
      const menu = visibleMenus.find((item) => item.ledgerId === ledger?.id);
      const base: Crumb[] = [
        home,
        { title: rootNameOf(menu) },
        { title: menu?.name ?? '台账' },
      ];
      return recordMatch ? [...base, { title: '记录详情' }] : base;
    }

    if (menuMatch) {
      const menu = menuById.get(menuMatch[1]);
      return [
        home,
        { title: rootNameOf(menu) },
        { title: menu?.name ?? '平台功能' },
      ];
    }

    return [home, platform, consoleName];
  }, [
    pathname,
    search,
    ledgerMatch,
    recordMatch,
    menuMatch,
    visibleMenus,
    ledgers,
  ]);

  const items = useMemo(() => toItems(toTree(visibleMenus)), [visibleMenus]);

  const onMenuClick: MenuProps['onClick'] = ({ key }) => {
    const menu = visibleMenus.find((item) => item.id === key);
    if (!menu) {
      return;
    }
    if (menu.id === 'w-console') {
      navigate(`${ROOT}/console`);
      return;
    }
    if (menu.maintainedBy === 'engine' && menu.ledgerId) {
      const ledger = ledgers.find((item) => item.id === menu.ledgerId);
      if (ledger) {
        navigate(`${ROOT}/ledger/${ledger.code}`);
        return;
      }
    }
    navigate(`${ROOT}/menu/${menu.id}`);
  };

  return (
    <ConfigProvider
      theme={{
        components: {
          Menu: {
            darkItemBg: '#0f2447',
            darkSubMenuItemBg: '#0f2447',
            darkItemSelectedBg: '#1677ff',
            darkItemColor: 'rgba(255,255,255,.85)',
          },
        },
      }}
    >
      <Layout style={{ height: '100vh', overflow: 'hidden' }}>
        <Header
          style={{
            height: 56,
            lineHeight: '56px',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            background: 'linear-gradient(90deg, #1d5bd8 0%, #2f7bf5 100%)',
            color: '#fff',
          }}
        >
          <span
            style={{
              width: 32,
              height: 32,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8,
              background: '#fff',
              color: '#1d5bd8',
              fontSize: 18,
            }}
          >
            <SafetyCertificateOutlined />
          </span>
          <span style={{ fontSize: 18, fontWeight: 600 }}>
            示例化工园区智能安全管控平台
          </span>
          <Select
            value="safety"
            options={[{ value: 'safety', label: '安全生产' }]}
            style={{ width: 160, marginLeft: 8 }}
            popupMatchSelectWidth={false}
          />
          <span
            style={{
              marginLeft: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {currentUser
              ? `${currentUser.name} · ${currentDept?.name ?? ''}`
              : ''}
            <Avatar style={{ background: 'rgba(255,255,255,.25)' }}>
              {currentUser?.name.slice(0, 1)}
            </Avatar>
          </span>
        </Header>
        <Layout>
          <Sider
            width={220}
            style={{ background: '#0f2447', overflow: 'auto' }}
          >
            {loading ? (
              <div style={{ padding: 24, textAlign: 'center' }}>
                <Spin />
              </div>
            ) : error ? (
              <div style={{ padding: 16, color: 'rgba(255,255,255,.85)' }}>
                <div style={{ marginBottom: 8 }}>菜单加载失败</div>
                <Button size="small" onClick={reload}>
                  重新加载
                </Button>
              </div>
            ) : (
              <Menu
                mode="inline"
                theme="dark"
                items={items}
                selectedKeys={selectedKey ? [selectedKey] : []}
                onClick={onMenuClick}
                style={{ background: '#0f2447', borderInlineEnd: 'none' }}
              />
            )}
          </Sider>
          <Content
            style={{ background: '#f0f3f8', padding: 16, overflow: 'auto' }}
          >
            <Breadcrumb items={crumbs} style={{ marginBottom: 12 }} />
            <Outlet />
          </Content>
        </Layout>
        <DemoPanel />
      </Layout>
    </ConfigProvider>
  );
}
