import { Alert, App, Button, Modal, Radio, Tag, TreeSelect } from 'antd';
import { type ReactNode, useState } from 'react';
import { deepClone } from '../../../engine/clone';
import {
  categoryConstraintsFor,
  findDepthConflicts,
  findDuplicateConflicts,
} from '../../../engine/rules/categoryNodes';
import type {
  CategoryNode,
  CategoryTreeField,
  ConfigSnapshot,
  FormConfig,
  ID,
} from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import CategoryNodesEditor from './CategoryNodesEditor';
import { HINT_STYLE, PropItem, type UpdateField } from './CommonProps';
import LogicRulesModal from './LogicRulesModal';

export interface CategoryTreePropsProps {
  field: CategoryTreeField;
  form: FormConfig;
  snapshot: ConfigSnapshot;
  onUpdateField: UpdateField;
  /** 高级属性内的二级分组「条件默认」，紧随默认选项之后。 */
  conditionalSlot?: ReactNode;
}

interface TreeNode {
  value: ID;
  title: string;
  children?: TreeNode[];
}

function buildNodes(nodes: CategoryNode[], parentId: ID | null): TreeNode[] {
  return nodes
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order)
    .map((node) => {
      const children = buildNodes(nodes, node.id);
      const treeNode: TreeNode = { value: node.id, title: node.label };
      if (children.length > 0) {
        treeNode.children = children;
      }
      return treeNode;
    });
}

function ConflictAlert({
  title,
  items,
}: {
  title: string;
  items: Array<{ nodeId: ID; path: string }>;
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 8 }}
      title={title}
      description={
        <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 12 }}>
          {items.map((item) => (
            <li key={item.nodeId}>
              {item.path}（{item.nodeId}）
            </li>
          ))}
        </ul>
      }
    />
  );
}

/** 分类树组件的高级属性：自建分类节点、默认选项与存量冲突提醒（PRD 3.3、5.5）。 */
export default function CategoryTreeProps({
  field,
  form,
  snapshot,
  onUpdateField,
  conditionalSlot,
}: CategoryTreePropsProps) {
  const { modal } = App.useApp();
  const [logicOpen, setLogicOpen] = useState(false);
  const [nodesOpen, setNodesOpen] = useState(false);
  const [draftNodes, setDraftNodes] = useState<CategoryNode[]>([]);
  const logicRules = field.logicRules ?? [];
  const logicEnabled = logicRules.length > 0;
  const constraints = categoryConstraintsFor(snapshot, field.id);
  const depthConflicts = findDepthConflicts(field.nodes, constraints);
  const duplicateConflicts = findDuplicateConflicts(field.nodes);

  const handleNodesChange = (nodes: CategoryNode[], removedIds?: ID[]) => {
    onUpdateField(field.id, (target) => {
      if (target.type !== 'categoryTree') {
        return;
      }
      target.nodes = nodes;
      if (removedIds && removedIds.length > 0) {
        target.defaultOptionIds = target.defaultOptionIds.filter(
          (optionId) => !removedIds.includes(optionId),
        );
        target.logicRules = (target.logicRules ?? [])
          .map((rule) => ({
            ...rule,
            triggerOptionIds: rule.triggerOptionIds.filter(
              (optionId) => !removedIds.includes(optionId),
            ),
          }))
          .filter((rule) => rule.triggerOptionIds.length > 0);
      }
    });
  };

  const handleLogicToggle = (next: boolean) => {
    if (next) {
      setLogicOpen(true);
      return;
    }
    if (logicRules.length === 0) {
      return;
    }
    modal.confirm({
      title: '关闭逻辑表单',
      content: '关闭后将清空逻辑表单规则，是否继续？',
      okText: '关闭',
      cancelText: '取消',
      onOk: () =>
        onUpdateField(field.id, (target) => {
          if (target.type === 'categoryTree') {
            target.logicRules = [];
          }
        }),
    });
  };

  const openNodes = () => {
    setDraftNodes(deepClone(field.nodes));
    setNodesOpen(true);
  };

  const saveNodes = () => {
    const before = new Set(field.nodes.map((node) => node.id));
    const removedIds = [...before].filter(
      (id) => !draftNodes.some((node) => node.id === id),
    );
    handleNodesChange(draftNodes, removedIds);
    setNodesOpen(false);
  };

  return (
    <>
      <ConflictAlert
        title="下列分类超出新深度，请调整节点或撤回深度修改"
        items={depthConflicts}
      />
      <ConflictAlert
        title="下列分类在同级重名，请修正重名或撤回规则修改"
        items={duplicateConflicts}
      />

      <PropItem label="选项来源" hint="选项由配置人员维护">
        <span>自定义新增</span>
      </PropItem>

      <PropItem label="可选范围" required>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button onClick={openNodes}>配置分类选项</Button>
          <span style={HINT_STYLE}>共 {field.nodes.length} 个节点</span>
        </div>
      </PropItem>

      <PropItem label="默认选项">
        <TreeSelect
          style={{ width: '100%' }}
          allowClear
          showSearch={{
            filterTreeNode: (input, node) =>
              String(node.title ?? '').includes(input),
          }}
          treeDefaultExpandAll
          placeholder="请选择默认选项"
          value={field.defaultOptionIds[0] ?? undefined}
          treeData={buildNodes(field.nodes, null)}
          notFoundContent={
            field.nodes.length === 0 ? '暂无可选项' : '未找到匹配选项'
          }
          onChange={(value: string | undefined) => {
            onUpdateField(field.id, (target) => {
              if (target.type === 'categoryTree') {
                target.defaultOptionIds = value ? [value] : [];
              }
            });
          }}
        />
      </PropItem>

      {conditionalSlot}

      <PropItem label="选择方式" hint="分类树固定单选">
        <Radio.Group value="single">
          <Radio value="single">单选</Radio>
          <Radio value="multiple" disabled style={{ marginInlineStart: 8 }}>
            多选
          </Radio>
        </Radio.Group>
      </PropItem>

      <PropItem label="是否逻辑表单" required>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio.Group
            value={logicEnabled ? 'yes' : 'no'}
            onChange={(event) =>
              handleLogicToggle(event.target.value === 'yes')
            }
          >
            <Radio value="no">否</Radio>
            <Radio value="yes">是</Radio>
          </Radio.Group>
          <Button
            size="small"
            disabled={!logicEnabled}
            onClick={() => setLogicOpen(true)}
          >
            配置
          </Button>
          {logicEnabled ? (
            <Tag color="cyan">{logicRules.length} 条规则</Tag>
          ) : null}
        </div>
      </PropItem>

      <LogicRulesModal
        open={logicOpen}
        field={field}
        form={form}
        onCancel={() => setLogicOpen(false)}
        onSave={(rules) => {
          setLogicOpen(false);
          onUpdateField(field.id, (target) => {
            if (target.type === 'categoryTree') {
              target.logicRules = rules;
            }
          });
        }}
      />

      <Modal
        open={nodesOpen}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            配置分类选项
            <InfoTip
              label="配置分类选项"
              title="分类树固定单选；节点用于业务端选择和列表分类，层级深度受分类结构限制。层级通过「降级 / 升级」调整；删除父级会同时删除其下级。"
            />
          </span>
        }
        width={640}
        okText="确定"
        cancelText="取消"
        onCancel={() => setNodesOpen(false)}
        onOk={saveNodes}
        destroyOnHidden
      >
        <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <CategoryNodesEditor
            nodes={draftNodes}
            constraints={constraints}
            onChange={(nodes) => setDraftNodes(nodes)}
          />
        </div>
      </Modal>
    </>
  );
}
