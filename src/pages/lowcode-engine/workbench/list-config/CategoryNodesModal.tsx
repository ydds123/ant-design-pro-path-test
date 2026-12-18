/**
 * 分类树配置弹窗里的「维护分类」入口：复用表单设计器现有的分类节点维护组件，
 * 交互与表单设计器里的分类选项维护弹窗保持一致。
 */
import { Button, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { deepClone } from '../../engine/clone';
import type { CategoryConstraints } from '../../engine/rules/categoryNodes';
import type { CategoryNode, CategoryTreeField, ID } from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import CategoryNodesEditor from '../form-designer/properties/CategoryNodesEditor';

const NODES_TIP =
  '分类树固定单选；节点用于业务端选择和列表分类，层级深度受分类结构限制。层级通过「降级 / 升级」调整；删除父级会同时删除其下级。';

export interface CategoryNodesModalProps {
  open: boolean;
  field: CategoryTreeField | null;
  constraints: CategoryConstraints;
  saving?: boolean;
  onCancel(): void;
  onOk(nodes: CategoryNode[], removedIds: ID[]): void;
}

export default function CategoryNodesModal({
  open,
  field,
  constraints,
  saving = false,
  onCancel,
  onOk,
}: CategoryNodesModalProps) {
  const [draftNodes, setDraftNodes] = useState<CategoryNode[]>([]);

  useEffect(() => {
    if (open) {
      setDraftNodes(field ? deepClone(field.nodes) : []);
    }
  }, [open, field]);

  const handleOk = () => {
    if (!field || saving) {
      return;
    }
    const before = new Set(field.nodes.map((node) => node.id));
    const removedIds = [...before].filter(
      (id) => !draftNodes.some((node) => node.id === id),
    );
    onOk(draftNodes, removedIds);
  };

  return (
    <Modal
      open={open}
      width={720}
      centered
      destroyOnHidden
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          配置分类选项
          <InfoTip label="配置分类选项" title={NODES_TIP} />
        </span>
      }
      mask={{ closable: !saving }}
      keyboard={!saving}
      closable={!saving}
      onCancel={() => {
        if (!saving) {
          onCancel();
        }
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button disabled={saving} onClick={onCancel}>
            取消
          </Button>
          <Button
            type="primary"
            loading={saving}
            disabled={saving || !field}
            onClick={handleOk}
          >
            {saving ? '保存中…' : '确定'}
          </Button>
        </div>
      }
    >
      <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        <CategoryNodesEditor
          nodes={draftNodes}
          constraints={constraints}
          onChange={(nodes) => setDraftNodes(nodes)}
        />
      </div>
    </Modal>
  );
}
