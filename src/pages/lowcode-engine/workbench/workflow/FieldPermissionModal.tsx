import type { TableColumnsType } from 'antd';
import { Button, Checkbox, Modal, Table, Tooltip, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { FormConfig, ID, NodeFieldPermission } from '../../engine/types';
import { workflowCssVars } from '../../shared/workflow/tokens';
import {
  buildPermissionTree,
  type PermissionColumn,
  type PermissionTreeNode,
  togglePermissionsForFields,
} from './ops';

export interface FieldPermissionModalProps {
  open: boolean;
  form: FormConfig;
  permissions: NodeFieldPermission[];
  categoryFieldId: ID | null;
  nodeName?: string;
  onCancel: () => void;
  onChange: (permissions: NodeFieldPermission[]) => void;
  /** 点「确定」时标记为已配置 */
  onConfirm?: () => void;
}

const COLUMN_LABELS: Record<PermissionColumn, string> = {
  visible: '显示',
  editable: '编辑',
  required: '必填',
};

const CATEGORY_LOCK_HINT = '分类来源字段在所有节点强制可见、必填';

function SystemWriteCell() {
  return (
    <span className="lc-wf-system-write">
      <Checkbox disabled />
      系统写值
    </span>
  );
}

/**
 * 表单内容弹窗（移植现有 TaskPanel「配置表单内容」）：
 * 字段树（分组 / 字段两级），列为字段名称、字段类型、显示、编辑、必填；
 * 勾必填联动勾显示和编辑；取消显示联动取消编辑和必填；取消编辑联动取消必填；
 * 分类来源字段的显示、必填锁定为勾选并说明原因。
 * 每次勾选立即写回节点（可撤销），底部仅「确定」关闭。
 */
export default function FieldPermissionModal({
  open,
  form,
  permissions,
  categoryFieldId,
  nodeName,
  onCancel,
  onChange,
  onConfirm,
}: FieldPermissionModalProps) {
  const { token } = theme.useToken();
  const [perms, setPerms] = useState<NodeFieldPermission[]>(permissions);

  useEffect(() => {
    if (open) {
      setPerms(permissions);
    }
  }, [open, permissions]);

  const tree = useMemo(
    () => buildPermissionTree(form, perms, categoryFieldId),
    [form, perms, categoryFieldId],
  );

  const handleToggle = (
    fieldIds: ID[],
    column: PermissionColumn,
    value: boolean,
  ) => {
    const next = togglePermissionsForFields(
      form,
      perms,
      fieldIds,
      column,
      value,
      categoryFieldId,
    );
    setPerms(next);
    onChange(next);
  };

  const columns: TableColumnsType<PermissionTreeNode> = [
    {
      title: '字段名称',
      key: 'name',
      render: (_value, row) => (
        <span className="lc-wf-permission-name">
          <span
            className={row.kind === 'group' ? 'lc-wf-group-name' : undefined}
          >
            {row.name}
          </span>
          {row.categoryLocked ? (
            <span className="lc-wf-category-lock-hint">
              {CATEGORY_LOCK_HINT}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      title: '字段类型',
      dataIndex: 'typeLabel',
      key: 'typeLabel',
      width: 130,
    },
    ...(['visible', 'editable', 'required'] as PermissionColumn[]).map(
      (column) => ({
        title: COLUMN_LABELS[column],
        key: column,
        width: 96,
        align: 'center' as const,
        render: (_value: unknown, row: PermissionTreeNode) => {
          const field = row.field;
          const fieldIds =
            row.kind === 'group'
              ? (row.children ?? [])
                  .map((child) => child.field?.id)
                  .filter((id): id is ID => Boolean(id))
              : field
                ? [field.id]
                : [];
          if (
            row.kind === 'field' &&
            row.isSystem &&
            (column === 'editable' || column === 'required')
          ) {
            return <SystemWriteCell />;
          }
          const locked =
            row.kind === 'field' &&
            row.categoryLocked &&
            (column === 'visible' || column === 'required');
          const checkbox = (
            <Checkbox
              checked={row[column]}
              disabled={locked}
              aria-label={`${row.name} ${COLUMN_LABELS[column]}`}
              onChange={(event) =>
                handleToggle(fieldIds, column, event.target.checked)
              }
            />
          );
          if (locked) {
            return <Tooltip title={CATEGORY_LOCK_HINT}>{checkbox}</Tooltip>;
          }
          return checkbox;
        },
      }),
    ),
  ];

  return (
    <Modal
      open={open}
      title={nodeName ? `配置表单内容 · ${nodeName}` : '配置表单内容'}
      width={720}
      destroyOnHidden
      onCancel={onCancel}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <Button
          type="primary"
          onClick={() => {
            onConfirm?.();
            onCancel();
          }}
        >
          确定
        </Button>
      }
    >
      <div style={workflowCssVars(token)}>
        <Table<PermissionTreeNode>
          rowKey="key"
          size="small"
          bordered
          pagination={false}
          columns={columns}
          dataSource={tree}
          childrenColumnName="children"
          scroll={{ y: 360 }}
          expandable={{ defaultExpandAllRows: true }}
          locale={{ emptyText: '暂无表单字段' }}
        />
      </div>
    </Modal>
  );
}
