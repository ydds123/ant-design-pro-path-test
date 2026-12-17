import { DeleteOutlined } from '@ant-design/icons';
import type { TableColumnsType, TreeDataNode } from 'antd';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  Table,
  Tooltip,
  Tree,
  theme,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { Dept, ID } from '../../engine/types';
import { workflowCssVars } from '../../shared/workflow/tokens';

export type TransferScope = 'users' | 'depts' | 'posts' | 'roles';

export interface TransferRow {
  id: ID;
  name: string;
  deptId?: ID;
  deptName?: string;
  postNames?: string;
  roleNames?: string;
}

export interface UserSelectTransferModalProps {
  open: boolean;
  title: string;
  scope: TransferScope;
  rows: TransferRow[];
  depts: Dept[];
  selectedIds: ID[];
  onCancel: () => void;
  onConfirm: (ids: ID[]) => void;
}

function descendantDeptIds(depts: Dept[], rootId: ID): Set<ID> {
  const result = new Set<ID>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const dept of depts) {
      if (dept.parentId && result.has(dept.parentId) && !result.has(dept.id)) {
        result.add(dept.id);
        changed = true;
      }
    }
  }
  return result;
}

function buildDeptTree(depts: Dept[], keyword: string): TreeDataNode[] {
  const normalized = keyword.trim();
  const enabled = depts.filter((dept) => dept.enabled);
  const byParent = new Map<ID | null, Dept[]>();
  for (const dept of enabled) {
    const list = byParent.get(dept.parentId) ?? [];
    list.push(dept);
    byParent.set(dept.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((left, right) => left.order - right.order);
  }
  const build = (parentId: ID | null): TreeDataNode[] => {
    const nodes: TreeDataNode[] = [];
    for (const dept of byParent.get(parentId) ?? []) {
      const children = build(dept.id);
      const matched = normalized.length === 0 || dept.name.includes(normalized);
      if (!matched && children.length === 0) {
        continue;
      }
      nodes.push({
        key: dept.id,
        title: dept.name,
        children,
      });
    }
    return nodes;
  };
  return build(null);
}

function columnsFor(
  scope: TransferScope,
  selected: boolean,
  onToggle: (row: TransferRow, checked: boolean) => void,
  onRemove?: (row: TransferRow) => void,
  removeTitle = '移除',
): TableColumnsType<TransferRow> {
  const base: TableColumnsType<TransferRow> = [];
  if (!onRemove) {
    base.push({
      key: 'select',
      width: 48,
      align: 'center',
      render: (_value, row) => (
        <Checkbox
          checked={selected}
          aria-label={`选择 ${row.name}`}
          onChange={(event) => onToggle(row, event.target.checked)}
        />
      ),
    });
  }
  switch (scope) {
    case 'users':
      base.push(
        { title: '姓名', dataIndex: 'name', key: 'name', width: 110 },
        {
          title: '所属部门',
          dataIndex: 'deptName',
          key: 'deptName',
          width: 140,
        },
        { title: '岗位', dataIndex: 'postNames', key: 'postNames' },
        { title: '角色', dataIndex: 'roleNames', key: 'roleNames' },
      );
      break;
    case 'depts':
      base.push({ title: '部门名称', dataIndex: 'name', key: 'name' });
      break;
    case 'posts':
      base.push({ title: '岗位名称', dataIndex: 'name', key: 'name' });
      break;
    case 'roles':
      base.push({ title: '角色名称', dataIndex: 'name', key: 'name' });
      break;
  }
  if (onRemove) {
    base.push({
      title: '操作',
      key: 'actions',
      width: 76,
      align: 'center',
      render: (_value, row) => (
        <Tooltip title={removeTitle}>
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            aria-label={`${removeTitle} ${row.name}`}
            onClick={() => onRemove(row)}
          />
        </Tooltip>
      ),
    });
  }
  return base;
}

/**
 * 人员选择穿梭框（沿用现有 UserSelectTransfer 交互）：
 * 左侧搜索与列表多选（人员类型带部门树），右侧已选列表（已选 N 项 / 清空 / 移除），
 * 底部取消 / 确定。数据来自 demo 平台底座，不走现有系统接口。
 */
export default function UserSelectTransferModal({
  open,
  title,
  scope,
  rows,
  depts,
  selectedIds,
  onCancel,
  onConfirm,
}: UserSelectTransferModalProps) {
  const { token } = theme.useToken();
  const [keyword, setKeyword] = useState('');
  const [deptKeyword, setDeptKeyword] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<ID | null>(null);
  const [selectedRows, setSelectedRows] = useState<TransferRow[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const rowById = new Map(rows.map((row) => [row.id, row]));
    const initial: TransferRow[] = [];
    for (const id of selectedIds) {
      if (initial.some((row) => row.id === id)) {
        continue;
      }
      const row = rowById.get(id);
      initial.push(row ?? { id, name: id });
    }
    setSelectedRows(initial);
    setKeyword('');
    setDeptKeyword('');
    setSelectedDeptId(null);
  }, [open, rows, selectedIds]);

  const selectedIdSet = useMemo(
    () => new Set(selectedRows.map((row) => row.id)),
    [selectedRows],
  );

  const visibleRows = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    let filtered = rows;
    if (normalized.length > 0) {
      filtered = filtered.filter((row) => {
        if (row.name.toLowerCase().includes(normalized)) {
          return true;
        }
        return Boolean(row.deptName?.toLowerCase().includes(normalized));
      });
    }
    if (scope === 'users' && selectedDeptId) {
      const deptSet = descendantDeptIds(depts, selectedDeptId);
      filtered = filtered.filter(
        (row) => row.deptId !== undefined && deptSet.has(row.deptId),
      );
    }
    return filtered;
  }, [rows, keyword, scope, selectedDeptId, depts]);

  const deptTreeData = useMemo(
    () => buildDeptTree(depts, deptKeyword),
    [depts, deptKeyword],
  );

  const allVisibleSelected =
    visibleRows.length > 0 &&
    visibleRows.every((row) => selectedIdSet.has(row.id));
  const someVisibleSelected = visibleRows.some((row) =>
    selectedIdSet.has(row.id),
  );

  const toggleRow = (row: TransferRow, checked: boolean) => {
    setSelectedRows((previous) => {
      if (checked) {
        return previous.some((item) => item.id === row.id)
          ? previous
          : [...previous, row];
      }
      return previous.filter((item) => item.id !== row.id);
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelectedRows((previous) => {
      if (checked) {
        const next = [...previous];
        for (const row of visibleRows) {
          if (!next.some((item) => item.id === row.id)) {
            next.push(row);
          }
        }
        return next;
      }
      const visibleIds = new Set(visibleRows.map((row) => row.id));
      return previous.filter((item) => !visibleIds.has(item.id));
    });
  };

  const leftColumns = columnsFor(scope, false, toggleRow).map((column) => {
    if (column.key === 'select') {
      return {
        ...column,
        render: (_value: unknown, row: TransferRow) => (
          <Checkbox
            checked={selectedIdSet.has(row.id)}
            aria-label={`选择 ${row.name}`}
            onChange={(event) => toggleRow(row, event.target.checked)}
          />
        ),
      };
    }
    return column;
  });

  const headerColumns: TableColumnsType<TransferRow> = [
    {
      key: 'select-all',
      width: 48,
      align: 'center',
      title: (
        <Checkbox
          aria-label="全选当前列表"
          checked={allVisibleSelected}
          indeterminate={!allVisibleSelected && someVisibleSelected}
          onChange={(event) => toggleAll(event.target.checked)}
        />
      ),
      render: (_value, row) => (
        <Checkbox
          checked={selectedIdSet.has(row.id)}
          aria-label={`选择 ${row.name}`}
          onChange={(event) => toggleRow(row, event.target.checked)}
        />
      ),
    },
    ...leftColumns.filter((column) => column.key !== 'select'),
  ];

  const rightColumns = columnsFor(scope, false, toggleRow, (row) =>
    toggleRow(row, false),
  );

  const searchPlaceholder =
    scope === 'users'
      ? '请输入用户名称'
      : scope === 'depts'
        ? '请输入部门名称'
        : scope === 'posts'
          ? '请输入岗位名称'
          : '请输入角色名称';

  return (
    <Modal
      open={open}
      title={title}
      width="min(1080px, 92vw)"
      destroyOnHidden
      mask={{ closable: false }}
      onCancel={onCancel}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={onCancel}>取消</Button>
          <Button
            type="primary"
            onClick={() => onConfirm(selectedRows.map((row) => row.id))}
          >
            确定
          </Button>
        </div>
      }
    >
      <div className="lc-wf-transfer" style={workflowCssVars(token)}>
        <section className="lc-wf-transfer-left">
          {scope === 'users' ? (
            <div className="lc-wf-transfer-dept">
              <Input
                allowClear
                value={deptKeyword}
                placeholder="请输入部门名称"
                aria-label="搜索部门"
                onChange={(event) => setDeptKeyword(event.target.value)}
              />
              <Tree
                blockNode
                defaultExpandAll
                selectedKeys={selectedDeptId ? [selectedDeptId] : []}
                treeData={deptTreeData}
                onSelect={(keys) => {
                  setSelectedDeptId(keys.length > 0 ? String(keys[0]) : null);
                }}
              />
            </div>
          ) : null}
          <div className="lc-wf-transfer-list">
            <div className="lc-wf-transfer-search">
              <Input
                allowClear
                value={keyword}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                onChange={(event) => setKeyword(event.target.value)}
              />
              <Button onClick={() => setKeyword('')}>重置</Button>
            </div>
            <Table<TransferRow>
              rowKey="id"
              size="small"
              bordered
              pagination={false}
              columns={headerColumns}
              dataSource={visibleRows}
              scroll={{ y: 360 }}
              locale={{ emptyText: '暂无可选数据' }}
            />
          </div>
        </section>
        <section className="lc-wf-transfer-right">
          <div className="lc-wf-transfer-right-header">
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              已选 {selectedRows.length} 项
            </span>
            <Button
              type="link"
              size="small"
              disabled={selectedRows.length === 0}
              style={{ paddingInline: 0 }}
              onClick={() => setSelectedRows([])}
            >
              清空
            </Button>
          </div>
          <Table<TransferRow>
            rowKey="id"
            size="small"
            bordered
            pagination={false}
            columns={rightColumns}
            dataSource={selectedRows}
            scroll={{ y: 396 }}
            locale={{ emptyText: '暂未选择' }}
          />
        </section>
      </div>
    </Modal>
  );
}
