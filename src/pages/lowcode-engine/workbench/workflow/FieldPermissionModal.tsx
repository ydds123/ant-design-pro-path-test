import type { TableColumnsType } from 'antd';
import { Button, Checkbox, Modal, Space, Table, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { FormConfig, NodeFieldPermission } from '../../engine/types';
import {
  allPermissionsReadonly,
  allPermissionsVisible,
  applyPermissionToggle,
  buildPermissionRows,
  fieldTypeLabel,
  type PermissionColumn,
  type PermissionRow,
  rowsToPermissions,
} from './ops';
import './workflow.css';

export interface FieldPermissionModalProps {
  open: boolean;
  form: FormConfig;
  permissions: NodeFieldPermission[];
  onCancel: () => void;
  onSave: (perms: NodeFieldPermission[]) => void;
}

/** 系统字段的「编辑 / 必填」单元格：置灰并标注「系统写值」。 */
function SystemWriteCell() {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        color: 'rgba(0,0,0,0.35)',
        fontSize: 12,
      }}
    >
      <Checkbox disabled />
      系统写值
    </span>
  );
}

/**
 * 审批节点的表单字段权限弹窗（参照现有平台 TaskPanel 的「配置表单内容」）：
 * 一次展示全部字段，列为字段名称、类型、显示、编辑、必填；
 * 联动规则：勾必填自动勾显示和编辑；取消显示清编辑和必填；取消编辑清必填；
 * 系统字段只能勾「显示」。表头提供「全部显示」「全部只读」。
 */
export default function FieldPermissionModal({
  open,
  form,
  permissions,
  onCancel,
  onSave,
}: FieldPermissionModalProps) {
  const [perms, setPerms] = useState<NodeFieldPermission[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const { rows, extras } = buildPermissionRows(form, permissions);
    setPerms(rowsToPermissions(rows, extras));
  }, [open, form, permissions]);

  const rows = useMemo(
    () => buildPermissionRows(form, perms).rows,
    [form, perms],
  );

  const handleToggle = (
    row: PermissionRow,
    column: PermissionColumn,
    value: boolean,
  ) => {
    setPerms((previous) => {
      const built = buildPermissionRows(form, previous);
      const nextRows = built.rows.map((item) => {
        if (item.key !== row.key) {
          return {
            ...item,
            visible: item.visible,
            editable: item.editable,
            required: item.required,
          };
        }
        const toggled = applyPermissionToggle(
          {
            ref: item.ref,
            visible: item.visible,
            editable: item.editable,
            required: item.required,
          },
          column,
          value,
          item.isSystem,
        );
        return { ...item, ...toggled };
      });
      return rowsToPermissions(nextRows, built.extras);
    });
  };

  const columns: TableColumnsType<PermissionRow> = [
    {
      title: '字段名称',
      key: 'name',
      render: (_value, row) => row.field.name,
    },
    {
      title: '类型',
      key: 'type',
      width: 140,
      render: (_value, row) => fieldTypeLabel(row.field),
    },
    {
      title: '显示',
      key: 'visible',
      width: 120,
      align: 'center',
      render: (_value, row) => (
        <Checkbox
          checked={row.visible}
          aria-label={`${row.field.name} 显示`}
          onChange={(event) =>
            handleToggle(row, 'visible', event.target.checked)
          }
        />
      ),
    },
    {
      title: '编辑',
      key: 'editable',
      width: 170,
      align: 'center',
      render: (_value, row) =>
        row.isSystem ? (
          <SystemWriteCell />
        ) : (
          <Checkbox
            checked={row.editable}
            aria-label={`${row.field.name} 编辑`}
            onChange={(event) =>
              handleToggle(row, 'editable', event.target.checked)
            }
          />
        ),
    },
    {
      title: '必填',
      key: 'required',
      width: 170,
      align: 'center',
      render: (_value, row) =>
        row.isSystem ? (
          <SystemWriteCell />
        ) : (
          <Checkbox
            checked={row.required}
            aria-label={`${row.field.name} 必填`}
            onChange={(event) =>
              handleToggle(row, 'required', event.target.checked)
            }
          />
        ),
    },
  ];

  return (
    <Modal
      open={open}
      title="表单字段权限"
      width="min(1080px, 92vw)"
      okText="确定"
      cancelText="取消"
      onCancel={onCancel}
      onOk={() => onSave(perms)}
      destroyOnHidden
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 12,
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          不勾选「显示」的字段在审批表单中不展示；系统字段只能设置是否显示。
        </Typography.Text>
        <Space size={8} style={{ flex: 'none' }}>
          <Button
            size="small"
            onClick={() =>
              setPerms((previous) => allPermissionsVisible(form, previous))
            }
          >
            全部显示
          </Button>
          <Button
            size="small"
            onClick={() =>
              setPerms((previous) => allPermissionsReadonly(form, previous))
            }
          >
            全部只读
          </Button>
        </Space>
      </div>
      <Table<PermissionRow>
        rowKey="key"
        size="small"
        bordered
        pagination={false}
        dataSource={rows}
        columns={columns}
        scroll={{ y: 420 }}
        locale={{ emptyText: '暂无表单字段' }}
      />
    </Modal>
  );
}
