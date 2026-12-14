import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Dropdown,
  Empty,
  Input,
  Space,
  Tooltip,
  Tree,
  type TreeDataNode,
} from 'antd';
import { useEffect, useState } from 'react';
import {
  addCategoryNode,
  type CategoryConstraints,
  createCategoryNodeId,
  moveCategoryNode,
  removeCategoryNode,
  renameCategoryNode,
} from '../../../engine/rules/categoryNodes';
import type { CategoryNode, ID } from '../../../engine/types';
import { ERROR_STYLE, HINT_STYLE } from './CommonProps';

export interface CategoryNodesEditorProps {
  nodes: CategoryNode[];
  constraints: CategoryConstraints;
  /** 节点变化时回写；删除时带回被删除的节点 ID（含下级）。 */
  onChange: (nodes: CategoryNode[], removedIds?: ID[]) => void;
}

type Editing =
  | { kind: 'add'; parentId: ID | null }
  | { kind: 'rename'; nodeId: ID }
  | null;

function siblingsOf(nodes: CategoryNode[], node: CategoryNode): CategoryNode[] {
  return nodes
    .filter((item) => item.parentId === node.parentId)
    .sort((left, right) => left.order - right.order);
}

/** 分类树组件的节点维护（PRD 3.3）：新增、重命名、调序、升降级与删除。 */
export default function CategoryNodesEditor({
  nodes,
  constraints,
  onChange,
}: CategoryNodesEditorProps) {
  const { message, modal } = App.useApp();
  const [editing, setEditing] = useState<Editing>(null);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [expandedKeys, setExpandedKeys] = useState<ID[]>([]);

  useEffect(() => {
    setExpandedKeys((previous) => {
      const next = new Set(previous);
      for (const node of nodes) {
        next.add(node.id);
      }
      if (editing?.kind === 'add' && editing.parentId) {
        next.add(editing.parentId);
      }
      return [...next];
    });
  }, [nodes, editing]);

  const reset = () => {
    setEditing(null);
    setLabel('');
    setError(undefined);
  };

  const startAdd = (parentId: ID | null) => {
    setEditing({ kind: 'add', parentId });
    setLabel('');
    setError(undefined);
  };

  const startRename = (node: CategoryNode) => {
    setEditing({ kind: 'rename', nodeId: node.id });
    setLabel(node.label);
    setError(undefined);
  };

  const confirm = () => {
    if (!editing) {
      return;
    }
    if (editing.kind === 'add') {
      const result = addCategoryNode(
        nodes,
        editing.parentId,
        label,
        constraints,
        () => createCategoryNodeId(nodes.map((node) => node.id)),
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onChange(result.nodes);
      reset();
      return;
    }
    const result = renameCategoryNode(
      nodes,
      editing.nodeId,
      label,
      constraints,
    );
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onChange(result.nodes);
    reset();
  };

  const move = (id: ID, op: 'up' | 'down' | 'indent' | 'outdent') => {
    const result = moveCategoryNode(nodes, id, op, constraints);
    if (result.ok) {
      onChange(result.nodes);
      return;
    }
    message.warning(result.message);
  };

  const remove = (node: CategoryNode) => {
    const apply = () => {
      const result = removeCategoryNode(nodes, node.id);
      onChange(result.nodes, result.removedIds);
    };
    const hasChildren = nodes.some((item) => item.parentId === node.id);
    modal.confirm({
      title: '删除分类',
      content: hasChildren
        ? '将同时删除其下级分类，是否继续？'
        : '删除后不可恢复，是否继续？',
      okText: '确定',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: apply,
    });
  };

  const renderInput = () => (
    <div style={{ paddingBlock: 2 }}>
      <Space.Compact style={{ width: '100%' }}>
        <Input
          size="small"
          autoFocus
          value={label}
          status={error ? 'error' : undefined}
          placeholder="请输入分类名称"
          onChange={(event) => setLabel(event.target.value)}
          onPressEnter={confirm}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              reset();
            }
          }}
        />
        <Button
          size="small"
          type="primary"
          icon={<CheckOutlined />}
          aria-label="确认"
          onClick={confirm}
        />
        <Button
          size="small"
          icon={<CloseOutlined />}
          aria-label="取消"
          onClick={reset}
        />
      </Space.Compact>
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
    </div>
  );

  const renderTitle = (node: CategoryNode) => {
    if (editing?.kind === 'rename' && editing.nodeId === node.id) {
      return renderInput();
    }
    const siblings = siblingsOf(nodes, node);
    const position = siblings.findIndex((item) => item.id === node.id);
    return (
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          minWidth: 0,
        }}
      >
        <span
          title={node.label}
          style={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontSize: 13,
          }}
        >
          {node.label}
        </span>
        <span className="lc-category-actions" style={{ flex: '0 0 auto' }}>
          <Tooltip title="添加下级">
            <Button
              type="text"
              size="small"
              icon={<PlusOutlined />}
              aria-label={`为${node.label}添加下级`}
              onClick={() => startAdd(node.id)}
            />
          </Tooltip>
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'rename',
                  label: '重命名',
                  icon: <EditOutlined />,
                },
                { type: 'divider' },
                {
                  key: 'outdent',
                  label: '升级',
                  icon: <ArrowLeftOutlined />,
                  disabled: node.parentId === null,
                },
                {
                  key: 'indent',
                  label: '降级',
                  icon: <ArrowRightOutlined />,
                  disabled: position <= 0,
                },
                {
                  key: 'up',
                  label: '上移',
                  icon: <ArrowUpOutlined />,
                  disabled: position <= 0,
                },
                {
                  key: 'down',
                  label: '下移',
                  icon: <ArrowDownOutlined />,
                  disabled: position === siblings.length - 1,
                },
                { type: 'divider' },
                {
                  key: 'remove',
                  label: '删除',
                  icon: <DeleteOutlined />,
                  danger: true,
                },
              ],
              onClick: ({ key }) => {
                if (key === 'rename') {
                  startRename(node);
                } else if (key === 'remove') {
                  remove(node);
                } else {
                  move(node.id, key as 'up' | 'down' | 'indent' | 'outdent');
                }
              },
            }}
          >
            <Button
              type="text"
              size="small"
              icon={<MoreOutlined />}
              aria-label={`${node.label}的更多操作`}
            />
          </Dropdown>
        </span>
      </span>
    );
  };

  const buildTree = (parentId: ID | null): TreeDataNode[] => {
    const children: TreeDataNode[] = nodes
      .filter((node) => node.parentId === parentId)
      .sort((left, right) => left.order - right.order)
      .map((node) => {
        const sub = buildTree(node.id);
        return {
          key: node.id,
          title: renderTitle(node),
          children: sub.length > 0 ? sub : undefined,
          isLeaf: sub.length === 0,
        };
      });
    if (editing?.kind === 'add' && editing.parentId === parentId) {
      children.push({
        key: `__add__:${parentId ?? 'root'}`,
        title: renderInput(),
        isLeaf: true,
      });
    }
    return children;
  };

  const treeData = buildTree(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Button
        type="dashed"
        block
        icon={<PlusOutlined />}
        onClick={() => startAdd(null)}
      >
        添加一级分类
      </Button>

      {treeData.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无分类，请先添加一级分类"
        />
      ) : (
        <Tree
          blockNode
          showLine
          selectable={false}
          treeData={treeData}
          expandedKeys={expandedKeys}
          onExpand={(keys) => setExpandedKeys(keys.map(String))}
        />
      )}

      <span style={HINT_STYLE}>
        层级通过「降级 / 升级」调整；删除父级会同时删除其下级。
      </span>
    </div>
  );
}
