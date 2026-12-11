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
import { App, Button, Dropdown, Input, Tooltip } from 'antd';
import { Fragment, type ReactNode, useState } from 'react';
import {
  addCategoryNode,
  type CategoryConstraints,
  createCategoryNodeId,
  moveCategoryNode,
  nodeDepth,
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

interface Row {
  node: CategoryNode;
  depth: number;
}

function flatten(
  nodes: CategoryNode[],
  parentId: ID | null = null,
  depth = 1,
): Row[] {
  const rows: Row[] = [];
  for (const node of nodes
    .filter((item) => item.parentId === parentId)
    .sort((left, right) => left.order - right.order)) {
    rows.push({ node, depth });
    rows.push(...flatten(nodes, node.id, depth + 1));
  }
  return rows;
}

/** 每个节点子树的最后一行下标，用于把「添加下级」的输入行插到子树之后。 */
function subtreeEndIndex(nodes: CategoryNode[], rows: Row[]): Map<ID, number> {
  const endIndex = new Map<ID, number>();
  rows.forEach((row, index) => {
    let currentId: ID | null = row.node.id;
    const guard = new Set<ID>();
    while (currentId !== null && !guard.has(currentId)) {
      guard.add(currentId);
      endIndex.set(currentId, index);
      currentId = nodes.find((item) => item.id === currentId)?.parentId ?? null;
    }
  });
  return endIndex;
}

function siblingsOf(nodes: CategoryNode[], node: CategoryNode): CategoryNode[] {
  return nodes
    .filter((item) => item.parentId === node.parentId)
    .sort((left, right) => left.order - right.order);
}

interface ActionButtonProps {
  title: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

function ActionButton({ title, icon, disabled, onClick }: ActionButtonProps) {
  return (
    <Tooltip title={title}>
      <span style={{ display: 'inline-flex' }}>
        <Button
          type="text"
          size="small"
          icon={icon}
          disabled={disabled}
          aria-label={title}
          style={{
            width: 22,
            minWidth: 22,
            height: 22,
            padding: 0,
            fontSize: 12,
          }}
          onClick={onClick}
        />
      </span>
    </Tooltip>
  );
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

  const rows = flatten(nodes);
  const endIndex = subtreeEndIndex(nodes, rows);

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

  const renderEditor = (depth: number) => (
    <div style={{ paddingInlineStart: (depth - 1) * 16 }}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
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
          type="text"
          size="small"
          icon={<CheckOutlined />}
          aria-label="确认"
          onClick={confirm}
        />
        <Button
          type="text"
          size="small"
          icon={<CloseOutlined />}
          aria-label="取消"
          onClick={reset}
        />
      </div>
      {error ? <div style={ERROR_STYLE}>{error}</div> : null}
    </div>
  );

  const addRowIndex =
    editing?.kind === 'add'
      ? editing.parentId
        ? (endIndex.get(editing.parentId) ?? -1) + 1
        : rows.length
      : -1;
  const addRowDepth =
    editing?.kind === 'add' && editing.parentId
      ? nodeDepth(nodes, editing.parentId) + 1
      : 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Button
        size="small"
        icon={<PlusOutlined />}
        onClick={() => startAdd(null)}
      >
        添加分类
      </Button>

      {rows.length === 0 && !editing ? (
        <div style={HINT_STYLE}>暂无分类，请点击「添加分类」</div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {rows.map((row, index) => {
          const siblings = siblingsOf(nodes, row.node);
          const position = siblings.findIndex(
            (item) => item.id === row.node.id,
          );
          const isRenaming =
            editing?.kind === 'rename' && editing.nodeId === row.node.id;
          return (
            <Fragment key={row.node.id}>
              {isRenaming ? (
                renderEditor(row.depth)
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    paddingInlineStart: (row.depth - 1) * 16,
                  }}
                >
                  <span
                    title={row.node.label}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontSize: 13,
                    }}
                  >
                    {row.node.label}
                  </span>
                  <span style={{ display: 'inline-flex', flexShrink: 0 }}>
                    <ActionButton
                      title="添加下级"
                      icon={<PlusOutlined />}
                      onClick={() => startAdd(row.node.id)}
                    />
                    <ActionButton
                      title="上移"
                      icon={<ArrowUpOutlined />}
                      disabled={position <= 0}
                      onClick={() => move(row.node.id, 'up')}
                    />
                    <ActionButton
                      title="下移"
                      icon={<ArrowDownOutlined />}
                      disabled={position === siblings.length - 1}
                      onClick={() => move(row.node.id, 'down')}
                    />
                    <ActionButton
                      title="降级"
                      icon={<ArrowRightOutlined />}
                      disabled={position <= 0}
                      onClick={() => move(row.node.id, 'indent')}
                    />
                    <Dropdown
                      trigger={['click']}
                      menu={{
                        items: [
                          {
                            key: 'outdent',
                            label: '升级',
                            icon: <ArrowLeftOutlined />,
                            disabled: row.node.parentId === null,
                          },
                          {
                            key: 'indent',
                            label: '降级',
                            icon: <ArrowRightOutlined />,
                            disabled: position <= 0,
                          },
                          {
                            key: 'rename',
                            label: '重命名',
                            icon: <EditOutlined />,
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
                          if (key === 'outdent') {
                            move(row.node.id, 'outdent');
                          } else if (key === 'indent') {
                            move(row.node.id, 'indent');
                          } else if (key === 'rename') {
                            startRename(row.node);
                          } else if (key === 'remove') {
                            remove(row.node);
                          }
                        },
                      }}
                    >
                      <Button
                        type="text"
                        size="small"
                        icon={<MoreOutlined />}
                        aria-label={`更多操作：${row.node.label}`}
                        style={{
                          width: 22,
                          minWidth: 22,
                          height: 22,
                          padding: 0,
                          fontSize: 12,
                        }}
                      />
                    </Dropdown>
                  </span>
                </div>
              )}
              {addRowIndex === index + 1 ? renderEditor(addRowDepth) : null}
            </Fragment>
          );
        })}
        {addRowIndex === rows.length ? renderEditor(addRowDepth) : null}
      </div>
    </div>
  );
}
