import { Modal, TreeSelect } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../../engine/service';
import type { Dept, ID } from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { HINT_STYLE } from './CommonProps';
import { buildDeptTreeData, toTreeIds } from './PersonRangeModal';

export interface DeptRangeModalProps {
  open: boolean;
  deptIds: ID[];
  onCancel: () => void;
  onSave: (deptIds: ID[]) => void;
}

/** 部门范围（企业部门来源）：部门树勾选，不自动含下级；空数组表示不限。 */
export default function DeptRangeModal({
  open,
  deptIds,
  onCancel,
  onSave,
}: DeptRangeModalProps) {
  const [localIds, setLocalIds] = useState<ID[]>(deptIds);
  const request = useServiceRequest(
    () => (open ? ledgerService.listDepts() : Promise.resolve<Dept[]>([])),
    [open],
  );

  useEffect(() => {
    if (open) {
      setLocalIds(deptIds);
    }
  }, [open, deptIds]);

  const depts = request.data ?? [];
  const treeData = useMemo(
    () => buildDeptTreeData(depts.filter((dept) => dept.enabled)),
    [depts],
  );
  const deptName = (id: ID) => depts.find((dept) => dept.id === id)?.name ?? id;

  return (
    <Modal
      open={open}
      title="部门范围"
      okText="确定"
      cancelText="取消"
      width={560}
      onCancel={onCancel}
      onOk={() => onSave(localIds)}
      destroyOnHidden
    >
      <TreeSelect
        style={{ width: '100%' }}
        multiple
        treeCheckable
        treeCheckStrictly
        showSearch={{ treeNodeFilterProp: 'title' }}
        treeDefaultExpandAll
        placeholder="请选择部门"
        treeData={treeData}
        value={localIds}
        onChange={(value) => setLocalIds(toTreeIds(value))}
      />
      <div style={{ ...HINT_STYLE, marginTop: 8 }}>
        {localIds.length === 0
          ? '未选择时表示不限部门'
          : `已选：${localIds.map(deptName).join('、')}`}
      </div>
    </Modal>
  );
}
