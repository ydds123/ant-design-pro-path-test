import { Button, Modal, Select, Tabs, Tag, TreeSelect } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../../engine/service';
import type { Dept, ID, Role } from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { HINT_STYLE } from './CommonProps';

interface TreeOption {
  value: ID;
  title: string;
  children?: TreeOption[];
}

/** TreeSelect 的严格勾选会回传 `{ value }`，统一取 id。 */
export function toTreeIds(value: unknown): ID[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => toTreeIds(item));
  }
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).value;
    return typeof inner === 'string' ? [inner] : [];
  }
  return [];
}

/** 部门树（上级展开，不影响勾选）。 */
export function buildDeptTreeData(depts: Dept[]): TreeOption[] {
  const children = new Map<ID | null, Dept[]>();
  for (const dept of depts) {
    const list = children.get(dept.parentId) ?? [];
    list.push(dept);
    children.set(dept.parentId, list);
  }
  const build = (parentId: ID | null): TreeOption[] =>
    (children.get(parentId) ?? [])
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((dept) => {
        const nodes = build(dept.id);
        return {
          value: dept.id,
          title: dept.name,
          children: nodes.length > 0 ? nodes : undefined,
        };
      });
  return build(null);
}

export interface PersonRangeModalProps {
  open: boolean;
  deptIds: ID[];
  roleIds: ID[];
  onCancel: () => void;
  onSave: (range: { deptIds: ID[]; roleIds: ID[] }) => void;
}

/**
 * 人员范围（企业员工来源）：按部门（含下级）或按角色圈定，两者为「或」。
 * 两个列表都为空表示不限。
 */
export default function PersonRangeModal({
  open,
  deptIds,
  roleIds,
  onCancel,
  onSave,
}: PersonRangeModalProps) {
  const [localDeptIds, setLocalDeptIds] = useState<ID[]>(deptIds);
  const [localRoleIds, setLocalRoleIds] = useState<ID[]>(roleIds);
  const deptsRequest = useServiceRequest(
    () => (open ? ledgerService.listDepts() : Promise.resolve<Dept[]>([])),
    [open],
  );
  const rolesRequest = useServiceRequest(
    () => (open ? ledgerService.listRoles() : Promise.resolve<Role[]>([])),
    [open],
  );

  useEffect(() => {
    if (open) {
      setLocalDeptIds(deptIds);
      setLocalRoleIds(roleIds);
    }
  }, [open, deptIds, roleIds]);

  const depts = deptsRequest.data ?? [];
  const roles = rolesRequest.data ?? [];
  const treeData = useMemo(
    () => buildDeptTreeData(depts.filter((dept) => dept.enabled)),
    [depts],
  );
  const deptName = (id: ID) => depts.find((dept) => dept.id === id)?.name ?? id;
  const roleName = (id: ID) => roles.find((role) => role.id === id)?.name ?? id;
  const selected: Array<{ key: string; label: string; onRemove: () => void }> =
    [
      ...localDeptIds.map((id) => ({
        key: `dept-${id}`,
        label: `部门：${deptName(id)}`,
        onRemove: () =>
          setLocalDeptIds((previous) => previous.filter((item) => item !== id)),
      })),
      ...localRoleIds.map((id) => ({
        key: `role-${id}`,
        label: `角色：${roleName(id)}`,
        onRemove: () =>
          setLocalRoleIds((previous) => previous.filter((item) => item !== id)),
      })),
    ];

  return (
    <Modal
      open={open}
      title="人员范围"
      okText="确定"
      cancelText="取消"
      width={560}
      onCancel={onCancel}
      onOk={() => onSave({ deptIds: localDeptIds, roleIds: localRoleIds })}
      destroyOnHidden
    >
      <Tabs
        items={[
          {
            key: 'dept',
            label: '按部门',
            children: (
              <TreeSelect
                style={{ width: '100%' }}
                multiple
                treeCheckable
                treeCheckStrictly
                showSearch={{ treeNodeFilterProp: 'title' }}
                treeDefaultExpandAll
                placeholder="请选择部门（含下级）"
                treeData={treeData}
                value={localDeptIds}
                onChange={(value) => setLocalDeptIds(toTreeIds(value))}
              />
            ),
          },
          {
            key: 'role',
            label: '按角色',
            children: (
              <Select
                style={{ width: '100%' }}
                mode="multiple"
                allowClear
                placeholder="请选择角色"
                options={roles.map((role) => ({
                  value: role.id,
                  label: role.name,
                }))}
                value={localRoleIds}
                onChange={(value: ID[]) => setLocalRoleIds(value)}
              />
            ),
          },
        ]}
      />
      <div style={{ marginTop: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginBottom: 6,
            fontSize: 13,
          }}
        >
          已选清单
          <InfoTip
            label="已选清单"
            title="部门含下级；部门与角色为「或」关系"
          />
        </div>
        {selected.length === 0 ? (
          <div style={HINT_STYLE}>不限</div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {selected.map((item) => (
              <Tag key={item.key} closable onClose={item.onRemove}>
                {item.label}
              </Tag>
            ))}
          </div>
        )}
        <Button
          size="small"
          style={{ marginTop: 8 }}
          disabled={selected.length === 0}
          onClick={() => {
            setLocalDeptIds([]);
            setLocalRoleIds([]);
          }}
        >
          清空
        </Button>
      </div>
    </Modal>
  );
}
