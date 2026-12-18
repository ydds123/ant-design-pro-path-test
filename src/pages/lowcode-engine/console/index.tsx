import {
  CodeOutlined,
  DesktopOutlined,
  EditOutlined,
  MobileOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { PageContainer, type ProColumns } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import {
  App,
  Badge,
  Button,
  Card,
  Empty,
  Modal,
  Popconfirm,
  Result,
  Space,
  Tag,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CommonTable } from '@/components';
import type { ConsolePerms } from '../engine/rules/consoleTree';
import { hasActiveQuery, mergeConsolePerms } from '../engine/rules/consoleTree';
import { ledgerService } from '../engine/service';
import type { ConsoleQuery, ConsoleRow } from '../engine/serviceContract';
import { ServiceError } from '../engine/serviceContract';
import { MenuIcon } from '../shared/MenuIcon';
import { useServiceRequest } from '../shared/useServiceRequest';
import ConsoleQueryBar, {
  type ConsoleQueryFormValues,
  DEFAULT_QUERY,
} from './ConsoleQueryBar';
import VersionNotesModal from './VersionNotesModal';

const OP_LABELS: Record<ConsoleRow['ops'][number], string> = {
  add: '新增',
  edit: '编辑',
  versionNotes: '版本说明',
  enable: '启用',
  disable: '停用',
  delete: '删除',
};

/** 行操作：沿用服务端给出的「新增」「编辑」「版本说明」顺序，启停/删除排在最后。 */
function displayedOps(row: ConsoleRow, perms: ConsolePerms): ConsoleRow['ops'] {
  const ops = [...row.ops];
  if (!perms.edit || !row.ledgerId || row.status === null) {
    return ops;
  }
  if (row.status === 'disabled') {
    ops.push('enable', 'delete');
  } else {
    ops.push('disable');
  }
  return ops;
}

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
    <PageContainer title={false}>
      <section aria-label="台账配置引擎">
        {userRequest.loading ? (
          <Card>
            <div style={{ padding: 48, textAlign: 'center' }}>
              正在加载菜单…
            </div>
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
      </section>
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
  const [deleteTarget, setDeleteTarget] = useState<{
    key: string;
    ledgerId: string;
  } | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [notesTarget, setNotesTarget] = useState<{
    ledgerId: string;
    menuName: string;
  } | null>(null);
  // 打开版本说明的「版本说明」按钮：按行 key 记录，关闭弹窗后把焦点还回去。
  const notesOpenerKeyRef = useRef<string>('');
  const notesButtonRefs = useRef(new Map<string, HTMLElement>());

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
    if (tree.data) {
      setExpandedKeys(collectExpandKeys(tree.data));
    }
  }, [tree.data]);

  const handleFailure = (failure: unknown) => {
    if (failure instanceof ServiceError) {
      if (failure.code === 'NOT_FOUND') {
        message.warning(failure.message);
        tree.reload();
        return;
      }
      if (failure.code === 'CONFLICT') {
        message.error(failure.message);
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

  const handleStatusChange = async (
    row: ConsoleRow,
    op: 'enable' | 'disable',
  ) => {
    if (!row.ledgerId) {
      return;
    }
    setPending(`${row.key}:${op}`);
    try {
      await ledgerService.setLedgerStatus({
        ledgerId: row.ledgerId,
        status: op === 'disable' ? 'disabled' : 'active',
      });
      message.success(op === 'disable' ? '已停用' : '已启用');
      tree.reload();
    } catch (failure) {
      handleFailure(failure);
    } finally {
      setPending(undefined);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) {
      return;
    }
    const target = deleteTarget;
    setDeletePending(true);
    setPending(`${target.key}:delete`);
    try {
      await ledgerService.deleteLedger(target.ledgerId);
      message.success('已删除');
      setDeleteTarget(null);
      tree.reload();
    } catch (failure) {
      handleFailure(failure);
    } finally {
      setDeletePending(false);
      setPending(undefined);
    }
  };

  const handleRowOp = async (
    row: ConsoleRow,
    op: ConsoleRow['ops'][number],
  ) => {
    if (op === 'enable' || op === 'disable' || op === 'delete') {
      return;
    }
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
        notesOpenerKeyRef.current = row.key;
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
      functionType: formValues.functionType,
      status: formValues.status,
    });
  };

  const reset = () => {
    setFormValues({ ...DEFAULT_QUERY });
    setSubmitted({});
  };

  const closeNotes = () => {
    setNotesTarget(null);
  };

  // 版本说明弹窗关闭后把焦点还给触发它的「版本说明」按钮（键盘用户不丢位置）。
  useEffect(() => {
    if (notesTarget !== null || !notesOpenerKeyRef.current) {
      return;
    }
    notesButtonRefs.current.get(notesOpenerKeyRef.current)?.focus();
  }, [notesTarget]);

  const columns: ProColumns<ConsoleRow>[] = [
    {
      title: '菜单名称',
      dataIndex: 'name',
      width: 216,
      render: (_, row) => {
        const iconKey = row.menuId ? iconByMenuId.get(row.menuId) : undefined;
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {iconKey ? <MenuIcon iconKey={iconKey} /> : null}
            <span>{row.name}</span>
            {row.isDraftOnly || row.hasUnpublishedDraft ? (
              <Tag color="orange" style={{ marginInlineStart: 0 }}>
                草稿
              </Tag>
            ) : null}
          </span>
        );
      },
    },
    {
      title: '功能类型',
      dataIndex: 'functionType',
      width: 112,
      render: (_, row) => {
        if (row.functionType === null) {
          return null;
        }
        return row.functionType === 'ledgerWorkflow' ? '台账+审批流' : '台账';
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (_, row) => {
        if (row.status === null) {
          return null;
        }
        return row.status === 'active' ? (
          <Badge status="success" text="正常" />
        ) : (
          <Tag style={{ marginInlineEnd: 0 }}>停用</Tag>
        );
      },
    },
    {
      title: '涉及范围',
      dataIndex: 'editable',
      width: 110,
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
      width: 132,
      render: (_, row) => {
        if (!row.terminalsLabel) {
          return null;
        }
        const hasApp = row.terminalsLabel === 'Web＋APP';
        return (
          <Space size={8}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <span aria-hidden="true" style={{ display: 'inline-flex' }}>
                <DesktopOutlined />
              </span>
              <span>Web</span>
            </span>
            {hasApp ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span aria-hidden="true" style={{ display: 'inline-flex' }}>
                  <MobileOutlined />
                </span>
                <span>APP</span>
              </span>
            ) : null}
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
      width: 144,
    },
    {
      title: '操作',
      key: 'ops',
      width: 232,
      render: (_, row) => {
        const ops = displayedOps(row, perms);
        if (ops.length === 0) {
          return null;
        }
        return (
          <Space size={8}>
            {ops.map((op) => {
              if (op === 'enable' || op === 'disable') {
                return (
                  <Popconfirm
                    key={op}
                    title={
                      op === 'disable'
                        ? '停用后 Web、APP 菜单将隐藏，记录保留，可重新启用'
                        : '启用后 Web、APP 菜单将恢复显示'
                    }
                    okText={OP_LABELS[op]}
                    cancelText="取消"
                    okButtonProps={{ danger: op === 'disable' }}
                    onConfirm={() => handleStatusChange(row, op)}
                  >
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, height: 'auto' }}
                      disabled={Boolean(pending)}
                      loading={pending === `${row.key}:${op}`}
                    >
                      {OP_LABELS[op]}
                    </Button>
                  </Popconfirm>
                );
              }
              if (op === 'delete') {
                return (
                  <Button
                    key={op}
                    type="link"
                    danger
                    size="small"
                    style={{ padding: 0, height: 'auto' }}
                    disabled={Boolean(pending)}
                    loading={pending === `${row.key}:delete`}
                    onClick={() => {
                      if (row.ledgerId) {
                        setDeleteTarget({
                          key: row.key,
                          ledgerId: row.ledgerId,
                        });
                      }
                    }}
                  >
                    {OP_LABELS[op]}
                  </Button>
                );
              }
              return (
                <Button
                  key={op}
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto' }}
                  disabled={Boolean(pending)}
                  loading={pending === `${row.key}:${op}`}
                  ref={
                    op === 'versionNotes'
                      ? (node) => {
                          if (node) {
                            notesButtonRefs.current.set(row.key, node);
                          } else {
                            notesButtonRefs.current.delete(row.key);
                          }
                        }
                      : undefined
                  }
                  onClick={() => handleRowOp(row, op)}
                >
                  {OP_LABELS[op]}
                </Button>
              );
            })}
          </Space>
        );
      },
    },
  ];

  const emptyText =
    tree.loading && !tree.data ? (
      '正在加载菜单…'
    ) : queryActive ? (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="没有匹配的菜单，请调整条件或重置"
      >
        <Button onClick={reset}>重置筛选</Button>
      </Empty>
    ) : (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="当前暂无菜单数据"
      />
    );

  return (
    <>
      <Card
        size="small"
        styles={{ body: { padding: 16 } }}
        style={{ marginBottom: 16 }}
      >
        <ConsoleQueryBar
          values={formValues}
          onChange={setFormValues}
          onSearch={search}
          onReset={reset}
        />
      </Card>
      <Card styles={{ body: { padding: 16 } }}>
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
              subTitle={tree.error.message}
              extra={
                <Button icon={<ReloadOutlined />} onClick={tree.reload}>
                  重新加载菜单
                </Button>
              }
            />
          </div>
        ) : (
          <CommonTable<ConsoleRow>
            className="lc-console-table"
            rowKey="key"
            search={false}
            options={false}
            pagination={false}
            dataSource={tree.data ?? []}
            loading={tree.loading}
            expandable={{
              expandedRowKeys: expandedKeys,
              onExpandedRowsChange: (keys) => setExpandedKeys(keys.map(String)),
              indentSize: 20,
            }}
            scroll={{ x: 1146, y: 'calc(100vh - 325px)' }}
            locale={{ emptyText }}
            columns={columns}
          />
        )}
      </Card>
      {notesTarget ? (
        <VersionNotesModal
          ledgerId={notesTarget.ledgerId}
          menuName={notesTarget.menuName}
          onClose={closeNotes}
        />
      ) : null}
      <Modal
        open={deleteTarget !== null}
        title="删除台账"
        width={560}
        okText={deletePending ? '删除中…' : '删除'}
        cancelText="取消"
        okButtonProps={{ danger: true, disabled: deletePending }}
        cancelButtonProps={{ disabled: deletePending }}
        confirmLoading={deletePending}
        closable={!deletePending}
        onOk={handleDeleteConfirm}
        onCancel={() => {
          if (!deletePending) {
            setDeleteTarget(null);
          }
        }}
        destroyOnHidden
      >
        删除后不可恢复，菜单将被注销，已有记录不再可见
      </Modal>
    </>
  );
}
