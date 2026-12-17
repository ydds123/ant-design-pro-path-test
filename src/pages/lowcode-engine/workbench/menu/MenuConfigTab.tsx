import { DesktopOutlined, MobileOutlined } from '@ant-design/icons';
import {
  Alert,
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
  TreeSelect,
  Typography,
} from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  isMountableParent,
  suggestAppParent,
} from '../../engine/rules/menuParent';
import { defaultWorkflow } from '../../engine/rules/workflow';
import { ledgerService } from '../../engine/service';
import type {
  ConfigSnapshot,
  IconOption,
  ID,
  PlatformMenu,
  Terminal,
} from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import { MenuIcon } from '../../shared/MenuIcon';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { useWorkbench } from '../WorkbenchContext';
import {
  createWorkflowIdGen,
  statusOptionsOf,
  switchStatusSource,
} from '../workflow/ops';
import { INVOLVE_APPROVAL_ANCHOR_ID } from './involveApprovalAnchor';

const ACTION_LABELS: Record<string, string> = {
  back: '退回',
  withdraw: '撤回',
  terminate: '终止',
};

interface StatusClearedNotice {
  nodeNames: string[];
  actions: string[];
  count: number;
}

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
        <MenuIcon iconKey={icon.key} />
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
            <div
              style={{
                ...SECTION_TITLE_STYLE,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {title}
              <InfoTip label={title} title={description} fontSize={12} />
            </div>
          </div>
        </Space>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

interface FieldProps {
  /** 关联控件的 id；给出时使用原生 <label htmlFor> */
  id?: string;
  label: ReactNode;
  required?: boolean;
  error?: ReactNode;
  /** 错误文案容器的 id，供 aria-describedby 引用 */
  errorId?: string;
  children: ReactNode;
}

const FIELD_LABEL_STYLE = {
  marginBottom: 8,
  display: 'flex',
  alignItems: 'center',
  fontWeight: 'normal' as const,
  color: 'inherit',
};

function Field({ id, label, required, error, errorId, children }: FieldProps) {
  const content = (
    <>
      {required ? (
        <span style={{ color: '#ff4d4f', marginRight: 4 }} aria-hidden="true">
          *
        </span>
      ) : null}
      <span>{label}</span>
    </>
  );
  return (
    <div style={{ marginBottom: 16 }}>
      {id ? (
        <label htmlFor={id} style={FIELD_LABEL_STYLE}>
          {content}
        </label>
      ) : (
        <div style={FIELD_LABEL_STYLE}>{content}</div>
      )}
      {children}
      {error ? (
        <div id={errorId} style={HELP_STYLE} role="alert">
          {error}
        </div>
      ) : null}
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
  const { snapshot, updateSnapshot, issues, saveDraft } = useWorkbench();
  const [appParentTouched, setAppParentTouched] = useState(false);
  const [statusCleared, setStatusCleared] =
    useState<StatusClearedNotice | null>(null);
  const webMenus = useServiceRequest(() => ledgerService.listMenus('web'), []);
  const appMenus = useServiceRequest(() => ledgerService.listMenus('app'), []);
  const webIcons = useServiceRequest(() => ledgerService.listIcons('web'), []);
  const appIcons = useServiceRequest(() => ledgerService.listIcons('app'), []);
  const optionSourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );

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

  const handleInvolveApprovalChange = (value: string) => {
    const involved = value === 'yes';
    setStatusCleared(null);
    update((draft) => {
      draft.menu.involveApproval = involved;
      if (involved && draft.workflow.nodes.length === 0) {
        draft.workflow = defaultWorkflow(
          draft.form,
          createWorkflowIdGen(draft.workflow),
        );
      }
    });
  };

  const statusDictOptions = statusOptionsOf(
    optionSourcesReq.data ?? [],
    snapshot.workflow.statusSourceId,
  );
  const actionStatusFields: Array<{
    key: keyof ConfigSnapshot['workflow']['actionStatus'];
    label: string;
  }> = [
    { key: 'back', label: '退回后状态' },
    { key: 'withdraw', label: '撤回后状态' },
    { key: 'terminate', label: '终止后状态' },
  ];

  const handleStatusSourceChange = (nextSourceId: ID) => {
    const dict = (optionSourcesReq.data ?? []).find(
      (item) => item.id === nextSourceId,
    );
    if (!dict) {
      return;
    }
    const result = switchStatusSource(snapshot.workflow, nextSourceId, dict);
    update((draft) => {
      draft.workflow = result.workflow;
    });
    if (result.clearedCount > 0) {
      setStatusCleared({
        nodeNames: result.clearedNodeNames,
        actions: result.clearedActions,
        count: result.clearedCount,
      });
    } else {
      setStatusCleared(null);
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
    const target = terminal === 'web' ? 'webParentId' : 'appParentId';
    const issue = issueOf(target);
    const loadError = request.error ? menuLoadError(request.reload) : null;
    const hasError = Boolean(issue || loadError);
    const inputId = `menu-${terminal}-parent`;
    const errorId = `${inputId}-error`;
    return (
      <Field
        id={inputId}
        label={`${terminal === 'web' ? 'Web' : 'APP'} 上级菜单`}
        required
        errorId={hasError ? errorId : undefined}
        error={issue ?? loadError}
      >
        <TreeSelect
          id={inputId}
          style={{ width: '100%' }}
          value={value ?? undefined}
          treeData={tree}
          disabled={request.loading}
          status={hasError ? 'error' : undefined}
          aria-required
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          placeholder={
            request.loading
              ? '正在加载…'
              : terminal === 'web'
                ? '请选择 Web 上级菜单'
                : '请选择 APP 上级菜单'
          }
          notFoundContent="暂无可选项"
          showSearch={{ treeNodeFilterProp: 'title' }}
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
    const target = terminal === 'web' ? 'webIcon' : 'appIcon';
    const issue = issueOf(target);
    const loadError = request.error ? iconLoadError(request.reload) : null;
    const hasError = Boolean(issue || loadError);
    const inputId = `menu-${terminal}-icon`;
    const errorId = `${inputId}-error`;
    return (
      <Field
        id={inputId}
        label={`${terminal === 'web' ? 'Web' : 'APP'} 图标`}
        required
        errorId={hasError ? errorId : undefined}
        error={issue ?? loadError}
      >
        <Select
          id={inputId}
          style={{ width: '100%' }}
          value={value ?? undefined}
          options={iconOptions(request.data)}
          disabled={request.loading}
          status={hasError ? 'error' : undefined}
          aria-required
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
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
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void saveDraft();
      }}
    >
      <Card styles={{ body: { padding: 0 } }}>
        <Section
          index={1}
          title="配置方式"
          description="选择功能配置方式，决定后续的配置内容。"
        >
          <Radio checked disabled>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
              独立配置
              <InfoTip
                label="独立配置"
                title="从零创建功能，需配置菜单及相关信息"
                fontSize={12}
              />
            </span>
          </Radio>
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
                <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                  Web（必选）
                  <InfoTip
                    label="Web"
                    title="用于PC端的台账管理"
                    fontSize={12}
                  />
                </span>
              </Checkbox>
            </Col>
            <Col span={12}>
              <Checkbox
                checked={menu.supportApp}
                onChange={(event) => toggleSupportApp(event.target.checked)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                  APP
                  <InfoTip
                    label="APP"
                    title="用于移动端的台账管理，启用后需配置APP端菜单信息"
                    fontSize={12}
                  />
                </span>
              </Checkbox>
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
              <div id={INVOLVE_APPROVAL_ANCHOR_ID}>
                <Field
                  label={
                    <span
                      style={{ display: 'inline-flex', alignItems: 'center' }}
                    >
                      是否涉及审批
                      <InfoTip
                        label="是否涉及审批"
                        title="选『是』后在『流程与审批配置』页签配置流程，发布后新增的记录需要提交审批"
                        fontSize={12}
                      />
                    </span>
                  }
                  errorId={
                    issueOf('involveApproval')
                      ? 'menu-involve-approval-error'
                      : undefined
                  }
                  error={issueOf('involveApproval')}
                >
                  <Radio.Group
                    aria-label="是否涉及审批"
                    value={menu.involveApproval ? 'yes' : 'no'}
                    aria-invalid={issueOf('involveApproval') ? true : undefined}
                    aria-describedby={
                      issueOf('involveApproval')
                        ? 'menu-involve-approval-error'
                        : undefined
                    }
                    onChange={(event) =>
                      handleInvolveApprovalChange(String(event.target.value))
                    }
                  >
                    <Radio value="yes">是</Radio>
                    <Radio value="no">否</Radio>
                  </Radio.Group>
                </Field>
              </div>
            </Col>
            {menu.involveApproval ? (
              <Col span={12}>
                <Field
                  id="menu-status-source"
                  label="状态字典"
                  required
                  errorId={
                    issues.some((issue) =>
                      issue.message.includes('状态字典'),
                    ) || optionSourcesReq.error
                      ? 'menu-status-source-error'
                      : undefined
                  }
                  error={
                    issues.find((issue) => issue.message.includes('状态字典'))
                      ?.message ??
                    (optionSourcesReq.error ? (
                      <div>
                        状态字典加载失败，请重新加载{' '}
                        <Button
                          type="link"
                          size="small"
                          style={{ padding: 0 }}
                          onClick={optionSourcesReq.reload}
                        >
                          重新加载
                        </Button>
                      </div>
                    ) : null)
                  }
                >
                  <Select
                    id="menu-status-source"
                    style={{ width: '100%' }}
                    value={snapshot.workflow.statusSourceId}
                    aria-label="状态字典"
                    aria-required
                    disabled={optionSourcesReq.loading}
                    loading={optionSourcesReq.loading}
                    placeholder="请选择状态字典"
                    options={(optionSourcesReq.data ?? [])
                      .filter((item) => item.enabled)
                      .map((item) => ({
                        value: item.id,
                        label: item.name,
                      }))}
                    onChange={handleStatusSourceChange}
                  />
                  {statusCleared && statusCleared.count > 0 ? (
                    <Alert
                      type="error"
                      showIcon
                      style={{ marginTop: 8 }}
                      title={`已清空 ${statusCleared.count} 个不在新字典中的状态，请重新选择`}
                      description={[
                        ...statusCleared.nodeNames,
                        ...statusCleared.actions.map(
                          (key) => ACTION_LABELS[key] ?? key,
                        ),
                      ].join('、')}
                    />
                  ) : null}
                </Field>
                {actionStatusFields.map((item) => {
                  const inputId = `menu-action-${item.key}`;
                  return (
                    <Field key={item.key} id={inputId} label={item.label}>
                      <Select
                        id={inputId}
                        style={{ width: '100%' }}
                        allowClear
                        showSearch={{ optionFilterProp: 'label' }}
                        aria-label={item.label}
                        disabled={optionSourcesReq.loading}
                        loading={optionSourcesReq.loading}
                        placeholder="请选择状态"
                        notFoundContent="暂无可选项"
                        value={
                          snapshot.workflow.actionStatus[item.key] ?? undefined
                        }
                        options={statusDictOptions.map((option) => ({
                          value: option.id,
                          label: option.label,
                        }))}
                        onChange={(next: ID | undefined) => {
                          update((draft) => {
                            draft.workflow.actionStatus[item.key] =
                              next ?? null;
                          });
                        }}
                      />
                    </Field>
                  );
                })}
              </Col>
            ) : null}
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Field
                id="menu-name"
                label="菜单名称"
                required
                errorId={nameIssues.length > 0 ? 'menu-name-error' : undefined}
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
                  id="menu-name"
                  value={menu.name}
                  placeholder="请输入菜单名称"
                  required
                  status={nameIssues.length > 0 ? 'error' : undefined}
                  aria-invalid={nameIssues.length > 0 || undefined}
                  aria-describedby={
                    nameIssues.length > 0 ? 'menu-name-error' : undefined
                  }
                  onPressEnter={(event) => {
                    event.preventDefault();
                    void saveDraft();
                  }}
                  onChange={(event) => {
                    update((draft) => {
                      draft.menu.name = event.target.value;
                    });
                  }}
                />
              </Field>
            </Col>
            <Col span={12}>
              <Field
                label="状态"
                required
                errorId={issueOf('status') ? 'menu-status-error' : undefined}
                error={issueOf('status')}
              >
                <Radio.Group
                  aria-label="状态"
                  aria-required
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
    </form>
  );
}
