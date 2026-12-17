import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Empty,
  Menu,
  Radio,
  Result,
  Row,
  Space,
  Tabs,
  Tag,
  Tree,
  Typography,
} from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useEffect, useMemo, useState } from 'react';
import {
  collectGrantKeys,
  type GrantTreeNode,
  grantTree,
} from '../engine/rules/roleGrants';
import { ledgerService } from '../engine/service';
import { useDemoState } from '../engine/store';
import type { Role } from '../engine/types';
import InfoTip from '../shared/InfoTip';
import { useServiceRequest } from '../shared/useServiceRequest';

const READONLY_TIP = '仅权限管理员可以修改授权，请在演示面板切换到赵六';

const DATA_SCOPES: Array<{ value: Role['dataScope']; label: string }> = [
  { value: 'all', label: '全部数据' },
  { value: 'deptAndChildren', label: '本部门及下级' },
  { value: 'dept', label: '本部门' },
  { value: 'self', label: '本人' },
];

const CONSOLE_PERMS: Array<[keyof Role['consolePerms'], string]> = [
  ['enter', '进入控制台'],
  ['create', '新增台账'],
  ['edit', '编辑台账'],
  ['publish', '发布'],
  ['dedupe', '处理重复数据'],
];

interface RoleDraft {
  menuIds: string[];
  buttonPermKeys: string[];
  dataScope: Role['dataScope'];
  consolePerms: Role['consolePerms'];
}

function draftOf(role: Role): RoleDraft {
  return {
    menuIds: [...role.menuIds],
    buttonPermKeys: [...role.buttonPermKeys],
    dataScope: role.dataScope,
    consolePerms: { ...role.consolePerms },
  };
}

function toDataNode(node: GrantTreeNode): DataNode {
  return {
    key: node.key,
    title: (
      <Space size={4}>
        {node.kind === 'button' && <Tag>按钮</Tag>}
        <span>{node.name}</span>
        {node.disabled && <Tag color="default">已停用</Tag>}
      </Space>
    ),
    // 已停用菜单授权后也不生效，禁止勾选（R2-C D-09）。
    disableCheckbox: node.disabled,
    children: node.children?.map(toDataNode),
  };
}

/** 草稿与已保存角色的差异（D-06：切换角色前要提示会丢弃修改）。 */
function isDirtyDraft(
  draft: RoleDraft | undefined,
  role: Role | undefined,
): boolean {
  if (!draft || !role) {
    return false;
  }
  return JSON.stringify(draft) !== JSON.stringify(draftOf(role));
}

/** 角色授权页（PRD 2.4，模拟平台「角色管理」）。 */
export default function RolesPage() {
  const { message, modal } = App.useApp();
  // 与 runtime/web/LedgerPage 一致：只把演示身份当变化信号，数据仍全部走 service。
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const request = useServiceRequest(async () => {
    const [current, roles, webMenus, appMenus] = await Promise.all([
      ledgerService.getCurrentUser(),
      ledgerService.listRoles(),
      ledgerService.listMenus('web'),
      ledgerService.listMenus('app'),
    ]);
    return { current, roles, webMenus, appMenus };
  }, [currentUserId]);

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [draft, setDraft] = useState<RoleDraft>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!request.data) {
      return;
    }
    setRoles(request.data.roles);
    const first = request.data.roles[0];
    if (first) {
      setSelectedId(first.id);
      setDraft(draftOf(first));
    }
  }, [request.data]);

  const webTree = useMemo(
    () => (request.data ? grantTree(request.data.webMenus, 'web') : []),
    [request.data],
  );
  const appTree = useMemo(
    () => (request.data ? grantTree(request.data.appMenus, 'app') : []),
    [request.data],
  );
  const webKeys = useMemo(() => collectGrantKeys(webTree), [webTree]);
  const appKeys = useMemo(() => collectGrantKeys(appTree), [appTree]);
  const buttonKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!request.data) {
      return keys;
    }
    for (const menu of [...request.data.webMenus, ...request.data.appMenus]) {
      if (menu.kind === 'button' && menu.permKey) {
        keys.add(menu.permKey);
      }
    }
    return keys;
  }, [request.data]);

  const isAdmin =
    request.data?.current.roles.some((role) => role.id === 'r-admin') ?? false;
  const readonly = !isAdmin;
  const selectedRole = roles.find((role) => role.id === selectedId) ?? roles[0];
  const dirty = isDirtyDraft(draft, selectedRole);

  const applyRole = (role: Role) => {
    setSelectedId(role.id);
    setDraft(draftOf(role));
  };

  const selectRole = (roleId: string) => {
    const role = roles.find((item) => item.id === roleId);
    if (!role) {
      return;
    }
    if (role.id === selectedId) {
      return;
    }
    if (isDirtyDraft(draft, selectedRole)) {
      // 切换角色会丢弃未保存修改，先确认（R2-C D-06）。
      modal.confirm({
        title: '当前角色有未保存的授权修改，切换后将丢失',
        okText: '放弃修改',
        cancelText: '继续编辑',
        okButtonProps: { danger: true },
        onOk: () => applyRole(role),
      });
      return;
    }
    applyRole(role);
  };

  const checkedKeysOf = (treeKeys: Set<string>): string[] => {
    if (!draft) {
      return [];
    }
    return [...draft.menuIds, ...draft.buttonPermKeys].filter((key) =>
      treeKeys.has(key),
    );
  };

  const toggleNode = (treeKeys: Set<string>, nextKeys: string[]) => {
    if (!draft || readonly) {
      return;
    }
    const otherMenus = draft.menuIds.filter((id) => !treeKeys.has(id));
    const otherPerms = draft.buttonPermKeys.filter((key) => !treeKeys.has(key));
    setDraft({
      ...draft,
      menuIds: [
        ...otherMenus,
        ...nextKeys.filter((key) => !buttonKeys.has(key)),
      ],
      buttonPermKeys: [
        ...otherPerms,
        ...nextKeys.filter((key) => buttonKeys.has(key)),
      ],
    });
  };

  const save = async () => {
    if (!selectedRole || !draft || readonly) {
      return;
    }
    setSaving(true);
    try {
      const saved = await ledgerService.updateRole({
        roleId: selectedRole.id,
        menuIds: draft.menuIds,
        buttonPermKeys: draft.buttonPermKeys,
        dataScope: draft.dataScope,
        consolePerms: draft.consolePerms,
      });
      setRoles((prev) =>
        prev.map((role) => (role.id === saved.id ? saved : role)),
      );
      setDraft(draftOf(saved));
      message.success('授权已保存');
    } catch (failure) {
      message.error((failure as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const renderTree = (
    tree: GrantTreeNode[],
    treeKeys: Set<string>,
    tabKey: string,
  ) => {
    const grantedMenus = draft
      ? draft.menuIds.filter((key) => treeKeys.has(key)).length
      : 0;
    const grantedButtons = draft
      ? draft.buttonPermKeys.filter((key) => treeKeys.has(key)).length
      : 0;
    return (
      <div>
        {/* 全选／清空与已授权计数，长树里不必人肉数复选框（R2-C D-07）。 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 8,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              color: 'rgba(0,0,0,0.65)',
            }}
          >
            {`已授权 ${grantedMenus} 个菜单 / ${grantedButtons} 个按钮`}
            <InfoTip
              label="菜单与按钮授权"
              title="已停用的菜单授权后也不生效。"
              fontSize={12}
            />
          </span>
          <Button
            size="small"
            disabled={readonly}
            onClick={() => toggleNode(treeKeys, [...treeKeys])}
          >
            全选
          </Button>
          <Button
            size="small"
            disabled={readonly}
            onClick={() => toggleNode(treeKeys, [])}
          >
            清空
          </Button>
        </div>
        <Tree
          key={tabKey}
          checkable
          checkStrictly
          selectable={false}
          defaultExpandAll
          disabled={readonly}
          treeData={tree.map(toDataNode)}
          checkedKeys={checkedKeysOf(treeKeys)}
          onCheck={(checked) => {
            const keys = (
              Array.isArray(checked) ? checked : checked.checked
            ).map(String);
            toggleNode(treeKeys, keys);
          }}
        />
      </div>
    );
  };

  return (
    <PageContainer title="角色授权（模拟角色管理）">
      {request.loading ? (
        <Card>
          <div style={{ padding: 48, textAlign: 'center' }}>正在加载…</div>
        </Card>
      ) : request.error ? (
        <Card>
          <Result
            status="error"
            title="加载失败，请重新加载"
            extra={<Button onClick={request.reload}>重新加载</Button>}
          />
        </Card>
      ) : (
        <>
          {readonly && (
            <Alert
              type="warning"
              showIcon
              title={READONLY_TIP}
              style={{ marginBottom: 16 }}
            />
          )}
          <Row gutter={24}>
            <Col xs={24} md={8} lg={6}>
              <Card size="small" title="角色">
                <Menu
                  mode="inline"
                  selectedKeys={selectedRole ? [selectedRole.id] : []}
                  items={roles.map((role) => ({
                    key: role.id,
                    label:
                      role.id === selectedId && dirty ? (
                        <Space size={4}>
                          <span>{role.name}</span>
                          <Tag color="orange">未保存</Tag>
                        </Space>
                      ) : (
                        role.name
                      ),
                  }))}
                  onClick={({ key }) => selectRole(key)}
                />
              </Card>
            </Col>
            <Col xs={24} md={16} lg={18}>
              <Card>
                {selectedRole && draft ? (
                  <>
                    <Typography.Title level={5} style={{ marginTop: 0 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        {selectedRole.name}
                        <InfoTip
                          label="角色授权"
                          title="保存前的修改只在本页生效；切换角色或离开页面会丢弃。"
                        />
                      </span>
                    </Typography.Title>
                    <Tabs
                      items={[
                        {
                          key: 'web',
                          label: 'Web 菜单',
                          children: renderTree(webTree, webKeys, 'web'),
                        },
                        {
                          key: 'app',
                          label: 'APP 菜单',
                          children: renderTree(appTree, appKeys, 'app'),
                        },
                      ]}
                    />
                    <Divider />
                    <Typography.Title level={5}>数据范围</Typography.Title>
                    <Radio.Group
                      disabled={readonly}
                      value={draft.dataScope}
                      options={DATA_SCOPES}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          dataScope: event.target.value,
                        })
                      }
                    />
                    <Divider />
                    <Typography.Title level={5}>控制台权限</Typography.Title>
                    <Space orientation="vertical">
                      {CONSOLE_PERMS.map(([key, label]) => (
                        <Checkbox
                          key={key}
                          checked={draft.consolePerms[key]}
                          disabled={readonly}
                          onChange={(event) =>
                            setDraft({
                              ...draft,
                              consolePerms: {
                                ...draft.consolePerms,
                                [key]: event.target.checked,
                              },
                            })
                          }
                        >
                          {label}
                        </Checkbox>
                      ))}
                    </Space>
                  </>
                ) : (
                  <Empty description="暂无角色" />
                )}
              </Card>
            </Col>
          </Row>
          {selectedRole && draft ? (
            // 吸底保存条：长树时首屏也能看到保存按钮与未保存状态（R2-C D-08）。
            <div
              style={{
                position: 'sticky',
                bottom: 0,
                zIndex: 2,
                marginTop: 16,
                padding: '12px 0',
                background: '#fff',
                borderTop: '1px solid #f0f0f0',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                justifyContent: 'flex-end',
              }}
            >
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>
                {dirty ? '有未保存的修改' : '暂无未保存的修改'}
              </span>
              <Button
                type="primary"
                loading={saving}
                disabled={readonly || saving || !dirty}
                onClick={save}
              >
                {saving ? '保存中…' : '保存'}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
