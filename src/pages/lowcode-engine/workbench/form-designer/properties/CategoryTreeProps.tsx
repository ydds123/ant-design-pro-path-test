import { Alert, TreeSelect } from 'antd';
import {
  categoryConstraintsFor,
  findDepthConflicts,
  findDuplicateConflicts,
} from '../../../engine/rules/categoryNodes';
import { ledgerService } from '../../../engine/service';
import type {
  CategoryNode,
  CategoryTreeField,
  ConfigSnapshot,
  ID,
} from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import CategoryNodesEditor from './CategoryNodesEditor';
import { PropItem, type UpdateField } from './CommonProps';
import ConditionalDefaultsEditor from './ConditionalDefaultsEditor';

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
  const request = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const optionSources = request.data ?? [];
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

      <PropItem label="分类选项">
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

      <ConditionalDefaultsEditor
        field={field}
        form={snapshot.form}
        optionSources={optionSources}
        onUpdateField={onUpdateField}
      />
    </>
  );
}
