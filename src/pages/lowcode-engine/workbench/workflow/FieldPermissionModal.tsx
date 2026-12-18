import type { TableColumnsType } from 'antd';
import { Alert, Button, Checkbox, Modal, Table, Tooltip, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { supportsHiddenOptions } from '../../engine/rules/nodeDefaults';
import {
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
} from '../../engine/rules/selectSource';
import type { FormConfig, ID, NodeFieldPermission } from '../../engine/types';
import { workflowCssVars } from '../../shared/workflow/tokens';
import {
  buildPermissionTree,
  type PermissionColumn,
  type PermissionTreeNode,
  setHiddenOptionIdsForField,
  togglePermissionsForFields,
} from './ops';

export interface FieldPermissionModalProps {
  open: boolean;
  form: FormConfig;
  permissions: NodeFieldPermission[];
  categoryFieldId: ID | null;
  nodeName?: string;
  /** 隐藏选项弹窗读取字典候选用 */
  selectCtx?: SelectSourceCtx;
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
const HIDDEN_ALL_HINT = '不能隐藏全部选项，至少保留一个可选选项';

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
 * 字段树（分组 / 字段两级），列为字段名称、字段类型、显示、编辑、必填，以及
 * 仅对 custom、dict 选择器开放的「隐藏选项」入口；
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
  selectCtx,
  onCancel,
  onChange,
  onConfirm,
}: FieldPermissionModalProps) {
  const { token } = theme.useToken();
  const [perms, setPerms] = useState<NodeFieldPermission[]>(permissions);
  const [hiddenFieldId, setHiddenFieldId] = useState<ID | null>(null);
  const [hiddenDraft, setHiddenDraft] = useState<ID[]>([]);

  useEffect(() => {
    if (open) {
      setPerms(permissions);
      setHiddenFieldId(null);
      setHiddenDraft([]);
    }
  }, [open, permissions]);

  const tree = useMemo(
    () => buildPermissionTree(form, perms, categoryFieldId),
    [form, perms, categoryFieldId],
  );

  const hiddenField =
    hiddenFieldId !== null ? form.fields[hiddenFieldId] : undefined;
  const hiddenCandidates = useMemo(() => {
    if (!hiddenField || !supportsHiddenOptions(hiddenField)) {
      return [];
    }
    return selectCandidates(
      hiddenField,
      selectCtx ?? emptySelectSourceCtx(),
    ).items.filter((item) => item.selectable);
  }, [hiddenField, selectCtx]);
  const allHidden =
    hiddenCandidates.length > 0 &&
    hiddenCandidates.every((item) => hiddenDraft.includes(item.id));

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

  const openHiddenOptions = (row: PermissionTreeNode) => {
    if (!row.field) {
      return;
    }
    setHiddenFieldId(row.field.id);
    setHiddenDraft([...row.hiddenOptionIds]);
  };

  const confirmHiddenOptions = () => {
    if (hiddenFieldId === null || allHidden) {
      return;
    }
    const optionIds = new Set(hiddenCandidates.map((item) => item.id));
    const nextHidden = [...new Set(hiddenDraft)].filter((id) =>
      optionIds.has(id),
    );
    const next = setHiddenOptionIdsForField(
      form,
      perms,
      hiddenFieldId,
      nextHidden,
    );
    setPerms(next);
    onChange(next);
    setHiddenFieldId(null);
    setHiddenDraft([]);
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
    {
      title: '隐藏选项',
      key: 'hiddenOptions',
      width: 140,
      align: 'center' as const,
      render: (_value, row) => {
        if (
          row.kind !== 'field' ||
          !row.field ||
          !supportsHiddenOptions(row.field)
        ) {
          return null;
        }
        const count = row.hiddenOptionIds.length;
        const entry = (
          <Button
            type="link"
            size="small"
            disabled={!row.editable}
            style={{ padding: 0 }}
            aria-label={`隐藏选项：${row.name}`}
            onClick={() => openHiddenOptions(row)}
          >
            隐藏选项
          </Button>
        );
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            {row.editable ? (
              entry
            ) : (
              <Tooltip title="勾选编辑后可用">
                <span>{entry}</span>
              </Tooltip>
            )}
            <span style={{ fontSize: 12, color: token.colorTextTertiary }}>
              {`已隐藏 ${count}`}
            </span>
          </span>
        );
      },
    },
  ];

  return (
    <>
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
      <Modal
        open={hiddenFieldId !== null}
        title={hiddenField ? `隐藏选项 · ${hiddenField.name}` : '隐藏选项'}
        width={560}
        destroyOnHidden
        onCancel={() => {
          setHiddenFieldId(null);
          setHiddenDraft([]);
        }}
        onOk={confirmHiddenOptions}
        okText="确定"
        cancelText="取消"
        okButtonProps={{ disabled: allHidden }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13, color: token.colorTextSecondary }}>
            勾选的选项在本节点不提供，记录里已有的值仍照常显示。
          </div>
          {hiddenCandidates.length === 0 ? (
            <div style={{ fontSize: 13, color: token.colorTextTertiary }}>
              暂无可隐藏的选项
            </div>
          ) : (
            <Checkbox.Group
              value={hiddenDraft}
              options={hiddenCandidates.map((item) => ({
                label: item.label,
                value: item.id,
              }))}
              onChange={(values) => setHiddenDraft(values as ID[])}
            />
          )}
          {allHidden ? (
            <Alert type="warning" showIcon title={HIDDEN_ALL_HINT} />
          ) : null}
        </div>
      </Modal>
    </>
  );
}
