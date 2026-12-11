import {
  ApartmentOutlined,
  AppstoreOutlined,
  ExperimentOutlined,
  LinkOutlined,
  RocketOutlined,
} from '@ant-design/icons';
import type { Settings as LayoutSettings } from '@ant-design/pro-components';
import { SettingDrawer } from '@ant-design/pro-components';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import { history, Link } from '@umijs/max';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import React from 'react';

// Initialize dayjs plugins globally
dayjs.extend(relativeTime);

import { AvatarDropdown, Footer, PrdViewer } from '@/components';
import { getLedgerMenuItems } from '@/pages/lowcode-engine/shell/layoutMenu';
import { currentUser as queryCurrentUser } from '@/services/ant-design-pro/api';
import { isPrdPreviewLocation } from '@/utils/prdPreview';
import defaultSettings from '../config/defaultSettings';
import { errorConfig } from './requestErrorConfig';

const isDev = process.env.NODE_ENV === 'development';
const loginPath = '/user/login';
const isSafetyPrototype = (path: string) =>
  path === '/prd-preview/safety-measure' ||
  path.startsWith('/prd-preview/safety-measure/');

/**
 * @see https://umijs.org/docs/api/runtime-config#getinitialstate
 * */
export async function getInitialState(): Promise<{
  settings?: Partial<LayoutSettings>;
  currentUser?: API.CurrentUser;
  loading?: boolean;
  fetchUserInfo?: () => Promise<API.CurrentUser | undefined>;
  settingDrawerOpen?: boolean;
}> {
  if (isSafetyPrototype(history.location.pathname)) {
    return { settings: defaultSettings as Partial<LayoutSettings> };
  }
  const fetchUserInfo = async () => {
    try {
      const msg = await queryCurrentUser({
        skipErrorHandler: true,
      });
      return msg.data;
    } catch (_error) {
      const { pathname, search, hash } = history.location;
      history.replace(
        `${loginPath}?redirect=${encodeURIComponent(pathname + search + hash)}`,
      );
    }
    return undefined;
  };
  // 如果不是登录页面，执行
  const { location } = history;
  const isPrdPreviewPath = isPrdPreviewLocation(
    location.pathname,
    location.search,
  );
  if (
    ![loginPath, '/user/register', '/user/register-result'].includes(
      location.pathname,
    ) &&
    !isPrdPreviewPath
  ) {
    const currentUser = await fetchUserInfo();
    return {
      fetchUserInfo,
      currentUser,
      settings: defaultSettings as Partial<LayoutSettings>,
      settingDrawerOpen: false,
    };
  }
  return {
    fetchUserInfo,
    settings: defaultSettings as Partial<LayoutSettings>,
    settingDrawerOpen: false,
  };
}

// ProLayout 支持的api https://procomponents.ant.design/components/layout
export const layout: RunTimeLayoutConfig = ({
  initialState,
  setInitialState,
}) => {
  const isPrdPreview = isPrdPreviewLocation(
    history.location.pathname,
    history.location.search,
  );

  return {
    headerRender: isPrdPreview ? false : undefined,
    menuRender: isPrdPreview ? false : undefined,
    menuHeaderRender: isPrdPreview ? false : undefined,
    footerRender: isPrdPreview
      ? false
      : history.location.pathname.startsWith('/emergency-resource')
        ? false
        : () => <Footer />,
    bgLayoutImgList: isPrdPreview
      ? []
      : [
          {
            src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/D2LWSqNny4sAAAAAAAAAAAAAFl94AQBr',
            left: 85,
            bottom: 100,
            height: '303px',
          },
          {
            src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/C2TWRpJpiC0AAAAAAAAAAAAAFl94AQBr',
            bottom: -68,
            right: -45,
            height: '303px',
          },
          {
            src: 'https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/F6vSTbj8KpYAAAAAAAAAAAAAFl94AQBr',
            bottom: 0,
            left: 0,
            width: '331px',
          },
        ],
    links: isPrdPreview
      ? []
      : isDev
        ? [
            <Link key="openapi" to="/umi/plugin/openapi" target="_blank">
              <LinkOutlined />
              <span>OpenAPI 文档</span>
            </Link>,
          ]
        : [],
    menuDataRender: (menuData) => {
      // 平台功能路由
      const platformPaths = [
        '/safety-measure',
        '/risk-response-config',
        '/emergency-plan',
        '/gas-analysis-library',
        '/contractor',
        '/corp',
        '/duty',
        '/emergency-resource',
        '/video-alarm-rule',
        '/alarm-center',
        '/data-report-record',
        '/personnel-positioning-dashboard',
        '/special-work-dashboard',
      ];

      const platformMenus = menuData.filter((item) =>
        platformPaths.some((path) => item.path?.startsWith(path)),
      );

      // 112迭代路由
      const iterationPaths = ['/jsa-sign'];
      const iterationMenus = menuData.filter((item) =>
        iterationPaths.some((path) => item.path?.startsWith(path)),
      );

      // 111迭代路由
      const iteration111Paths = ['/lowcode-engine'];
      const iteration111Menus = menuData.filter((item) =>
        iteration111Paths.some((path) => item.path?.startsWith(path)),
      );

      const demoMenus = menuData.filter(
        (item) =>
          !platformPaths.some((path) => item.path?.startsWith(path)) &&
          !iterationPaths.some((path) => item.path?.startsWith(path)) &&
          !iteration111Paths.some((path) => item.path?.startsWith(path)) &&
          item.path !== '/user' &&
          item.name !== '404',
      );

      return [
        {
          name: '平台功能',
          icon: <AppstoreOutlined />,
          path: '/platform-group',
          children: platformMenus,
        },
        {
          name: '111迭代',
          icon: <ApartmentOutlined />,
          path: '/iteration-111-group',
          children: [
            ...iteration111Menus,
            {
              name: '业务端台账',
              path: '/lowcode-ledgers-group',
              children: getLedgerMenuItems(),
            },
          ],
        },
        {
          name: '112迭代',
          icon: <RocketOutlined />,
          path: '/iteration-112-group',
          children: iterationMenus,
        },
        {
          name: '示例 Demo',
          icon: <ExperimentOutlined />,
          path: '/demo-group',
          children: demoMenus,
        },
      ];
    },
    menuItemRender: (item, dom) => {
      if (item.path && !item.path.endsWith('-group')) {
        return (
          <Link to={item.path} prefetch>
            {dom}
          </Link>
        );
      }
      return dom;
    },
    avatarProps: {
      src: initialState?.currentUser?.avatar,
      title: 'ProUser',
      render: (_, avatarChildren) => (
        <AvatarDropdown>{avatarChildren}</AvatarDropdown>
      ),
    },
    // waterMarkProps: {
    //   content: initialState?.currentUser?.name,
    // },
    onPageChange: () => {
      const { location } = history;
      // 如果没有登录，重定向到 login
      const isPrdPreviewPath = isPrdPreviewLocation(
        location.pathname,
        location.search,
      );
      if (
        !initialState?.currentUser &&
        location.pathname !== loginPath &&
        !isPrdPreviewPath &&
        !isSafetyPrototype(location.pathname)
      ) {
        history.replace(
          `${loginPath}?redirect=${encodeURIComponent(location.pathname + location.search + location.hash)}`,
        );
      }
    },
    // 自定义 403 页面
    // unAccessible: <div>unAccessible</div>,
    // 增加一个 loading 的状态
    childrenRender: (children) => {
      // if (initialState?.loading) return <PageLoading />;
      if (isPrdPreview) {
        return children;
      }

      return (
        <>
          {children}
          <SettingDrawer
            disableUrlParams
            enableDarkTheme
            collapse={initialState?.settingDrawerOpen}
            onCollapseChange={(open) => {
              setInitialState((s) => ({
                ...s,
                settingDrawerOpen: open,
              }));
            }}
            settings={initialState?.settings}
            onSettingChange={(settings) => {
              setInitialState((s) => ({
                ...s,
                settings,
              }));
            }}
          />
          <PrdViewer />
        </>
      );
    },
    ...initialState?.settings,
  };
};

/**
 * @name request 配置，可以配置错误处理
 * 它基于 axios 提供了一套统一的网络请求和错误处理方案。
 * @doc https://umijs.org/docs/max/request#配置
 */
export const request: RequestConfig = {
  baseURL: isDev ? '' : 'https://pro-api.ant-design-demo.workers.dev',
  ...errorConfig,
};
