import { Alert, Radio, TreeSelect } from 'antd';
import {
  categoryConstraintsFor,
  findDepthConflicts,
  findDuplicateConflicts,
} from '../../../engine/rules/categoryNodes';
import type {
  CategoryNode,
  CategoryTreeField,
  ConfigSnapshot,
  ID,
} from '../../../engine/types';
import CategoryNodesEditor from './CategoryNodesEditor';
import { HINT_STYLE, PropItem, type UpdateField } from './CommonProps';

export interface CategoryTreePropsProps {
  field: CategoryTreeField;
  snapshot: ConfigSnapshot;
  onUpdateField: UpdateField;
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
  snapshot,
  onUpdateField,
}: CategoryTreePropsProps) {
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
      }
    });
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

      <PropItem label="选项来源">
        <span style={HINT_STYLE}>自定义新增，选项由配置人员维护</span>
      </PropItem>

      <PropItem label="可选范围" required>
        <CategoryNodesEditor
          nodes={field.nodes}
          constraints={constraints}
          onChange={handleNodesChange}
        />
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

      <PropItem label="选择方式">
        <Radio.Group value="single">
          <Radio value="single">单选</Radio>
          <Radio value="multiple" disabled style={{ marginInlineStart: 8 }}>
            多选
          </Radio>
        </Radio.Group>
        <div style={{ ...HINT_STYLE, marginTop: 4 }}>分类树固定单选</div>
      </PropItem>
    </>
  );
}
