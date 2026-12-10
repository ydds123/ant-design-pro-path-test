import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BuildOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  EnvironmentOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  FireOutlined,
  MobileOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Input,
  Radio,
  Row,
  Select,
  Space,
  Tag,
  TreeSelect,
  Typography,
} from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  isMountableParent,
  suggestAppParent,
} from '../../engine/rules/menuParent';
import { ledgerService } from '../../engine/service';
import type {
  ConfigSnapshot,
  IconOption,
  ID,
  PlatformMenu,
  Terminal,
} from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { useWorkbench } from '../WorkbenchContext';

const ICON_NODES: Record<string, ReactNode> = {
  AppstoreOutlined: <AppstoreOutlined />,
  ToolOutlined: <ToolOutlined />,
  SafetyCertificateOutlined: <SafetyCertificateOutlined />,
  AlertOutlined: <AlertOutlined />,
  FileTextOutlined: <FileTextOutlined />,
  DatabaseOutlined: <DatabaseOutlined />,
  SettingOutlined: <SettingOutlined />,
  TeamOutlined: <TeamOutlined />,
  ScheduleOutlined: <ScheduleOutlined />,
  EnvironmentOutlined: <EnvironmentOutlined />,
  FireOutlined: <FireOutlined />,
  ExperimentOutlined: <ExperimentOutlined />,
  DashboardOutlined: <DashboardOutlined />,
  ProfileOutlined: <ProfileOutlined />,
  BuildOutlined: <BuildOutlined />,
  AuditOutlined: <AuditOutlined />,
};

interface MenuTreeNode {
  value: string;
  title: string;
  disabled: boolean;
  children?: MenuTreeNode[];
}

const NUMBER_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 20,
  height: 20,
  borderRadius: '50%',
  background: '#1677ff',
  color: '#fff',
  fontSize: 12,
  flex: '0 0 auto',
};

const SECTION_STYLE = { display: 'flex', gap: 24, padding: '20px 24px' };
const SECTION_LEFT_STYLE = { width: '33%', minWidth: 200 };
const SECTION_TITLE_STYLE = { fontSize: 16, fontWeight: 600 };
const SECTION_DESC_STYLE = {
  color: '#8c8c8c',
  fontSize: 12,
  marginTop: 4,
  lineHeight: '20px',
};
const HELP_STYLE = { color: '#ff4d4f', fontSize: 12, marginTop: 4 };

/** 把本端全量菜单树转成 TreeSelect 的树，按钮权限项不出现。 */
function buildMenuTree(
  menus: PlatformMenu[],
  terminal: Terminal,
): MenuTreeNode[] {
  const children = new Map<string | null, PlatformMenu[]>();
  for (const menu of menus) {
    if (menu.kind === 'button') {
      continue;
    }
    const list = children.get(menu.parentId) ?? [];
    list.push(menu);
    children.set(menu.parentId, list);
  }
  const build = (parentId: string | null): MenuTreeNode[] =>
    (children.get(parentId) ?? []).map((menu) => {
      const childNodes = build(menu.id);
      return {
        value: menu.id,
        title: menu.name,
        disabled: !isMountableParent(menus, menu.id, terminal),
        children: childNodes.length > 0 ? childNodes : undefined,
      };
    });
  return build(null);
}

function iconOptions(
  icons: IconOption[] | undefined,
): Array<{ value: string; label: ReactNode }> {
  return (icons ?? []).map((icon) => ({
    value: icon.key,
    label: (
      <Space size={4}>
        {ICON_NODES[icon.key] ?? null}
        {icon.name}
      </Space>
    ),
  }));
}

interface SectionProps {
  index: number;
  title: string;
  description: string;
  children: ReactNode;
}

function Section({ index, title, description, children }: SectionProps) {
  return (
    <div style={SECTION_STYLE}>
      <div style={SECTION_LEFT_STYLE}>
        <Space align="start" size={8}>
          <span style={NUMBER_STYLE}>{index}</span>
          <div>
            <div style={SECTION_TITLE_STYLE}>{title}</div>
            <div style={SECTION_DESC_STYLE}>{description}</div>
          </div>
        </Space>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

interface FieldProps {
  label: ReactNode;
  required?: boolean;
  buildRequired?: boolean;
  error?: ReactNode;
  children: ReactNode;
}

function Field({
  label,
  required,
  buildRequired,
  error,
  children,
}: FieldProps) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center' }}>
        {required ? (
          <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>
        ) : null}
        <span>{label}</span>
        {buildRequired ? (
          <Tag
            style={{
              marginLeft: 8,
              fontSize: 11,
              lineHeight: '16px',
              color: '#8c8c8c',
              background: '#fafafa',
            }}
          >
            建表必填
          </Tag>
        ) : null}
      </div>
      {children}
      {error ? <div style={HELP_STYLE}>{error}</div> : null}
    </div>
  );
}

interface MenuConfigTabProps {
  /** 行内新增：create 模式且 URL 带了 webParentId */
  inlineCreate: boolean;
  inlineWebParentId: ID | null;
}

/** 菜单配置页签（PRD 3.2）。 */
export default function MenuConfigTab({
  inlineCreate,
  inlineWebParentId,
}: MenuConfigTabProps) {
  const { snapshot, updateSnapshot, issues } = useWorkbench();
  const [appParentTouched, setAppParentTouched] = useState(false);
  const webMenus = useServiceRequest(() => ledgerService.listMenus('web'), []);
  const appMenus = useServiceRequest(() => ledgerService.listMenus('app'), []);
  const webIcons = useServiceRequest(() => ledgerService.listIcons('web'), []);
  const appIcons = useServiceRequest(() => ledgerService.listIcons('app'), []);

  const { menu } = snapshot;
  const update = (mutator: (draft: ConfigSnapshot) => void) => {
    updateSnapshot(mutator);
  };
  const issueOf = (target: string) =>
    issues.find((issue) => issue.target === target)?.message;
  const nameIssues = issues.filter((issue) => issue.target === 'name');

  const allMenus = [...(webMenus.data ?? []), ...(appMenus.data ?? [])];
  const webTree = webMenus.data ? buildMenuTree(webMenus.data, 'web') : [];
  const appTree = appMenus.data ? buildMenuTree(appMenus.data, 'app') : [];

  const toggleSupportApp = (checked: boolean) => {
    update((draft) => {
      draft.menu.supportApp = checked;
    });
    if (
      !checked ||
      appParentTouched ||
      menu.appParentId ||
      !inlineCreate ||
      !inlineWebParentId
    ) {
      return;
    }
    const suggested = suggestAppParent(allMenus, inlineWebParentId);
    if (suggested) {
      update((draft) => {
        draft.menu.appParentId = suggested;
      });
    }
  };

  const menuLoadError = (reload: () => void): ReactNode => (
    <div>
      菜单加载失败，请重新加载{' '}
      <Button type="link" size="small" style={{ padding: 0 }} onClick={reload}>
        重新加载
      </Button>
    </div>
  );

  const iconLoadError = (reload: () => void): ReactNode => (
    <div>
      图标加载失败，请重新加载{' '}
      <Button type="link" size="small" style={{ padding: 0 }} onClick={reload}>
        重新加载
      </Button>
    </div>
  );

  const renderParentSelect = (terminal: Terminal): ReactNode => {
    const request = terminal === 'web' ? webMenus : appMenus;
    const tree = terminal === 'web' ? webTree : appTree;
    const value = terminal === 'web' ? menu.webParentId : menu.appParentId;
    return (
      <Field
        label={`${terminal === 'web' ? 'Web' : 'APP'} 上级菜单`}
        required
        error={
          issueOf(terminal === 'web' ? 'webParentId' : 'appParentId') ??
          (request.error ? menuLoadError(request.reload) : null)
        }
      >
        <TreeSelect
          style={{ width: '100%' }}
          value={value ?? undefined}
          treeData={tree}
          disabled={request.loading}
          placeholder={
            request.loading
              ? '正在加载…'
              : terminal === 'web'
                ? '请选择 Web 上级菜单'
                : '请选择 APP 上级菜单'
          }
          notFoundContent="暂无可选项"
          showSearch
          treeNodeFilterProp="title"
          allowClear
          onChange={(next: string | undefined) => {
            if (terminal === 'web') {
              update((draft) => {
                draft.menu.webParentId = next ?? null;
              });
            } else {
              setAppParentTouched(true);
              update((draft) => {
                draft.menu.appParentId = next ?? null;
              });
            }
          }}
        />
      </Field>
    );
  };

  const renderIconSelect = (terminal: Terminal): ReactNode => {
    const request = terminal === 'web' ? webIcons : appIcons;
    const value = terminal === 'web' ? menu.webIcon : menu.appIcon;
    return (
      <Field
        label={`${terminal === 'web' ? 'Web' : 'APP'} 图标`}
        buildRequired
        error={
          issueOf(terminal === 'web' ? 'webIcon' : 'appIcon') ??
          (request.error ? iconLoadError(request.reload) : null)
        }
      >
        <Select
          style={{ width: '100%' }}
          value={value ?? undefined}
          options={iconOptions(request.data)}
          disabled={request.loading}
          placeholder={request.loading ? '正在加载…' : '请选择图标'}
          notFoundContent="暂无可选项"
          onChange={(next: string) => {
            update((draft) => {
              if (terminal === 'web') {
                draft.menu.webIcon = next;
              } else {
                draft.menu.appIcon = next;
              }
            });
          }}
        />
      </Field>
    );
  };

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <Section
        index={1}
        title="配置方式"
        description="选择功能配置方式，决定后续的配置内容。"
      >
        <Radio checked disabled>
          独立配置
        </Radio>
        <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 4 }}>
          从零创建功能，需配置菜单及相关信息
        </div>
      </Section>
      <Divider style={{ margin: 0 }} />
      <Section
        index={2}
        title="支持端"
        description="选择功能在不同终端的使用范围。"
      >
        <Row gutter={16}>
          <Col span={12}>
            <Checkbox checked disabled>
              Web（必选）
            </Checkbox>
            <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 4 }}>
              用于PC端的台账管理
            </div>
          </Col>
          <Col span={12}>
            <Checkbox
              checked={menu.supportApp}
              onChange={(event) => toggleSupportApp(event.target.checked)}
            >
              APP
            </Checkbox>
            <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 4 }}>
              用于移动端的台账管理，启用后需配置APP端菜单信息
            </div>
          </Col>
        </Row>
      </Section>
      <Divider style={{ margin: 0 }} />
      <Section
        index={3}
        title="基础信息"
        description="以下信息在所选支持端中通用。"
      >
        <Row gutter={16}>
          <Col span={12}>
            <Field
              label="菜单名称"
              buildRequired
              error={
                nameIssues.length > 0
                  ? nameIssues.map((issue) => (
                      <div key={`${issue.target}-${issue.message}`}>
                        {issue.message}
                      </div>
                    ))
                  : null
              }
            >
              <Input
                value={menu.name}
                placeholder="请输入菜单名称"
                onChange={(event) => {
                  update((draft) => {
                    draft.menu.name = event.target.value;
                  });
                }}
              />
            </Field>
          </Col>
          <Col span={12}>
            <Field label="状态" buildRequired>
              <Radio.Group
                value={menu.status}
                onChange={(event) => {
                  update((draft) => {
                    draft.menu.status = event.target.value;
                  });
                }}
              >
                <Radio value="normal">正常</Radio>
                <Radio value="disabled">停用</Radio>
              </Radio.Group>
            </Field>
          </Col>
        </Row>
      </Section>
      <Divider style={{ margin: 0 }} />
      <Section
        index={4}
        title="菜单配置"
        description="根据选择的支持端，分别配置各端菜单信息。"
      >
        <Row gutter={16}>
          <Col span={12}>
            <Card
              size="small"
              title={
                <Space size={6}>
                  <DesktopOutlined />
                  Web端菜单配置
                </Space>
              }
            >
              {renderParentSelect('web')}
              {renderIconSelect('web')}
            </Card>
          </Col>
          <Col span={12}>
            <Card
              size="small"
              title={
                <Space size={6}>
                  <MobileOutlined />
                  APP端菜单配置
                </Space>
              }
            >
              {menu.supportApp ? (
                <>
                  {renderParentSelect('app')}
                  {renderIconSelect('app')}
                </>
              ) : (
                <Typography.Text type="secondary">未启用 APP</Typography.Text>
              )}
            </Card>
          </Col>
        </Row>
      </Section>
    </Card>
  );
}
