import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BuildOutlined,
  CodeOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  EditOutlined,
  EnvironmentOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  FireOutlined,
  MobileOutlined,
  PlusOutlined,
  ProfileOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { PageContainer, type ProColumns } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import { App, Button, Card, Result, Space, Tag } from 'antd';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CommonTable } from '@/components';
import { hasActiveQuery, mergeConsolePerms } from '../engine/rules/consoleTree';
import type { ConsolePerms } from '../engine/rules/consoleTree';
import { ledgerService } from '../engine/service';
import { ServiceError } from '../engine/serviceContract';
import type { ConsoleQuery, ConsoleRow } from '../engine/serviceContract';
import { useServiceRequest } from '../shared/useServiceRequest';
import ConsoleQueryBar, {
  DEFAULT_QUERY,
  type ConsoleQueryFormValues,
} from './ConsoleQueryBar';
import VersionNotesModal from './VersionNotesModal';

const MENU_ICONS: Record<string, ReactNode> = {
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

const OP_LABELS: Record<ConsoleRow['ops'][number], string> = {
  add: '新增',
  edit: '编辑',
  versionNotes: '版本说明',
};

function collectExpandKeys(rows: ConsoleRow[]): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    if (row.children && row.children.length > 0) {
      keys.push(row.key, ...collectExpandKeys(row.children));
    }
  }
  return keys;
}

/** 控制台（PRD 3.1）入口：先复核入口权限，再读取树表。 */
export default function ConsolePage() {
  const userRequest = useServiceRequest(
    () => ledgerService.getCurrentUser(),
    [],
  );
  const perms = useMemo<ConsolePerms>(
    () => mergeConsolePerms(userRequest.data?.roles ?? []),
    [userRequest.data],
  );

  return (
    <PageContainer
      title="台账配置引擎"
      subTitle="统一管理菜单树、功能类型、版本与发布状态"
    >
      {userRequest.loading ? (
        <Card>
          <div style={{ padding: 48, textAlign: 'center' }}>正在加载菜单…</div>
        </Card>
      ) : userRequest.error ? (
        <Card>
          <Result
            status="error"
            title="当前用户加载失败"
            extra={
              <Button icon={<ReloadOutlined />} onClick={userRequest.reload}>
                重新加载
              </Button>
            }
          />
        </Card>
      ) : !perms.enter ? (
        <Card>
          <Result status="403" title="无权访问台账配置引擎" />
        </Card>
      ) : (
        <ConsoleContent perms={perms} onReauth={userRequest.reload} />
      )}
    </PageContainer>
  );
}

interface ConsoleContentProps {
  perms: ConsolePerms;
  onReauth: () => void;
}

function ConsoleContent({ perms, onReauth }: ConsoleContentProps) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [formValues, setFormValues] =
    useState<ConsoleQueryFormValues>(DEFAULT_QUERY);
  const [submitted, setSubmitted] = useState<ConsoleQuery>({});
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [pending, setPending] = useState<string>();
  const [notesTarget, setNotesTarget] = useState<{
    ledgerId: string;
    menuName: string;
  } | null>(null);

  const tree = useServiceRequest(
    () => ledgerService.listConsoleTree(submitted),
    [submitted],
  );
  const menuRequest = useServiceRequest(
    () => ledgerService.listMenus('web'),
    [],
  );

  const iconByMenuId = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const menu of menuRequest.data ?? []) {
      map.set(menu.id, menu.icon);
    }
    return map;
  }, [menuRequest.data]);

  const queryActive = hasActiveQuery(submitted);

  useEffect(() => {
    if (!tree.data) {
      return;
    }
    setExpandedKeys(
      hasActiveQuery(submitted)
        ? collectExpandKeys(tree.data)
        : tree.data.map((row) => row.key),
    );
  }, [tree.data, submitted]);

  const handleFailure = (failure: unknown) => {
    if (failure instanceof ServiceError) {
      if (failure.code === 'NOT_FOUND') {
        message.warning(failure.message);
        tree.reload();
        return;
      }
      if (failure.code === 'FORBIDDEN') {
        message.error(failure.message);
        onReauth();
        return;
      }
      message.error(failure.message);
      return;
    }
    message.error(failure instanceof Error ? failure.message : '操作失败');
  };

  const handleRowOp = async (
    row: ConsoleRow,
    op: ConsoleRow['ops'][number],
  ) => {
    setPending(`${row.key}:${op}`);
    try {
      await ledgerService.checkConsoleOp({ rowKey: row.key, op });
      if (op === 'add') {
        navigate(
          `/lowcode-engine/workbench?mode=create&webParentId=${row.menuId ?? ''}`,
        );
      } else if (op === 'edit') {
        navigate(
          `/lowcode-engine/workbench?mode=edit&ledgerId=${row.ledgerId ?? ''}`,
        );
      } else if (row.ledgerId) {
        setNotesTarget({ ledgerId: row.ledgerId, menuName: row.name });
      }
    } catch (failure) {
      handleFailure(failure);
    } finally {
      setPending(undefined);
    }
  };

  const handleToolbarCreate = async () => {
    setPending('toolbar:create');
    try {
      await ledgerService.checkConsoleOp({ rowKey: 'toolbar', op: 'create' });
      navigate('/lowcode-engine/workbench?mode=create');
    } catch (failure) {
      handleFailure(failure);
    } finally {
      setPending(undefined);
    }
  };

  const search = () => {
    setSubmitted({
      name: formValues.name,
      editable: formValues.editable,
      terminals: formValues.terminals,
    });
  };

  const reset = () => {
    setFormValues(DEFAULT_QUERY);
    setSubmitted({});
  };

  const columns: ProColumns<ConsoleRow>[] = [
    {
      title: '菜单名称',
      dataIndex: 'name',
      width: 260,
      render: (_, row) => {
        const iconKey = row.menuId ? iconByMenuId.get(row.menuId) : undefined;
        const icon = iconKey ? MENU_ICONS[iconKey] : undefined;
        return (
          <span>
            {icon ? <span style={{ marginInlineEnd: 6 }}>{icon}</span> : null}
            {row.name}
          </span>
        );
      },
    },
    {
      title: '功能类型',
      dataIndex: 'editable',
      width: 120,
      render: (_, row) => {
        if (row.editable === null) {
          return null;
        }
        return row.editable ? (
          <Tag color="blue" icon={<EditOutlined />}>
            可编辑
          </Tag>
        ) : (
          <Tag icon={<CodeOutlined />}>不可编辑</Tag>
        );
      },
    },
    {
      title: '支持端',
      dataIndex: 'terminalsLabel',
      width: 140,
      render: (_, row) => {
        if (!row.terminalsLabel) {
          return null;
        }
        return (
          <Space size={4}>
            <DesktopOutlined />
            {row.terminalsLabel === 'Web＋APP' ? <MobileOutlined /> : null}
            <span>{row.terminalsLabel}</span>
          </Space>
        );
      },
    },
    {
      title: '当前正式版本',
      dataIndex: 'currentVersionLabel',
      width: 120,
    },
    {
      title: '最近更新时间',
      dataIndex: 'updatedAtLabel',
      width: 170,
    },
    {
      title: '操作',
      key: 'ops',
      width: 200,
      render: (_, row) => {
        if (row.ops.length === 0) {
          return null;
        }
        return (
          <Space size={12}>
            {row.ops.map((op) => (
              <Button
                key={op}
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto' }}
                disabled={Boolean(pending)}
                loading={pending === `${row.key}:${op}`}
                onClick={() => handleRowOp(row, op)}
              >
                {OP_LABELS[op]}
              </Button>
            ))}
          </Space>
        );
      },
    },
  ];

  const emptyText =
    tree.loading && !tree.data
      ? '正在加载菜单…'
      : queryActive
        ? '没有匹配的菜单，请调整条件或重置'
        : '当前暂无菜单数据';

  return (
    <Card styles={{ body: { padding: 16 } }}>
      <ConsoleQueryBar
        values={formValues}
        onChange={setFormValues}
        onSearch={search}
        onReset={reset}
      />
      {perms.create ? (
        <div style={{ marginBottom: 8 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            disabled={Boolean(pending)}
            loading={pending === 'toolbar:create'}
            onClick={handleToolbarCreate}
          >
            新增
          </Button>
        </div>
      ) : null}
      {tree.error ? (
        <div style={{ padding: '48px 0', textAlign: 'center' }}>
          <Result
            status="error"
            title="菜单加载失败"
            extra={
              <Button icon={<ReloadOutlined />} onClick={tree.reload}>
                重新加载菜单
              </Button>
            }
          />
        </div>
      ) : (
        <CommonTable<ConsoleRow>
          rowKey="key"
          search={false}
          options={false}
          pagination={false}
          dataSource={tree.data ?? []}
          loading={tree.loading}
          expandable={{
            expandedRowKeys: expandedKeys,
            onExpandedRowsChange: (keys) => setExpandedKeys(keys.map(String)),
          }}
          scroll={{ x: 1010, y: 'calc(100vh - 430px)' }}
          locale={{ emptyText }}
          columns={columns}
        />
      )}
      {notesTarget ? (
        <VersionNotesModal
          ledgerId={notesTarget.ledgerId}
          menuName={notesTarget.menuName}
          onClose={() => setNotesTarget(null)}
        />
      ) : null}
    </Card>
  );
}
