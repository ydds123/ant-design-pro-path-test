import { DownOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Card, Input, Spin, Tree } from 'antd';
import React, { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  buildCategoryTree,
  type CategoryTreeItem,
  type ResolvedCategory,
} from '../../engine/rules/category';
import type { CategoryCount, ServiceError } from '../../engine/serviceContract';

export interface CategorySiderProps {
  resolved: ResolvedCategory | null;
  selected: string;
  counts: CategoryCount[];
  loading: boolean;
  /** 计数读取失败（PRD 2.5：显示失败态与重试，不能把失败显示成 0）。 */
  error?: ServiceError;
  onReload?: () => void;
  showCount: boolean;
  onSelect: (key: string) => void;
}

const ALL_KEY = 'all';
const UNCATEGORIZED_KEY = 'uncategorized';

interface SiderBranch {
  key: string;
  label: string;
  children: SiderBranch[];
}

interface SiderTreeNode {
  key: string;
  title: ReactNode;
  children?: SiderTreeNode[];
}

function toBranches(items: CategoryTreeItem[]): SiderBranch[] {
  return items.map((item) => ({
    key: item.id,
    label: item.label,
    children: toBranches(item.children),
  }));
}

/** 按名称包含匹配过滤，保留命中节点的祖先；父级命中时保留整棵子树。 */
function filterBranches(
  branches: SiderBranch[],
  keyword: string,
): SiderBranch[] {
  if (keyword.length === 0) {
    return branches;
  }
  const result: SiderBranch[] = [];
  for (const branch of branches) {
    if (branch.label.includes(keyword)) {
      result.push(branch);
      continue;
    }
    const children = filterBranches(branch.children, keyword);
    if (children.length > 0) {
      result.push({ ...branch, children });
    }
  }
  return result;
}

/** 目标节点所在路径上的祖先 key（不含目标自身）；目标不在树中时返回空数组。 */
function ancestorKeys(branches: SiderBranch[], targetKey: string): string[] {
  const walk = (items: SiderBranch[], trail: string[]): string[] | null => {
    for (const item of items) {
      if (item.key === targetKey) {
        return trail;
      }
      const found = walk(item.children, [...trail, item.key]);
      if (found) {
        return found;
      }
    }
    return null;
  };
  return walk(branches, []) ?? [];
}

/** 所有有子节点的 key，用于默认展开和搜索后展开命中路径。 */
function parentKeys(branches: SiderBranch[]): string[] {
  const keys: string[] = [];
  const walk = (items: SiderBranch[]) => {
    for (const item of items) {
      if (item.children.length > 0) {
        keys.push(item.key);
        walk(item.children);
      }
    }
  };
  walk(branches);
  return keys;
}

/**
 * 分类侧栏（PRD 5.5）：宽 240，「全部」在最上、「未分类」在最下，节点按来源顺序；
 * 显示计数时先显示加载状态，实际为 0 才显示 0。
 */
export default function CategorySider({
  resolved,
  selected,
  counts,
  loading,
  error,
  onReload,
  showCount,
  onSelect,
}: CategorySiderProps) {
  const [keyword, setKeyword] = useState('');
  const countsByKey = useMemo(
    () => new Map(counts.map((item) => [item.key, item.count])),
    [counts],
  );
  const branches = useMemo(
    () => (resolved ? toBranches(buildCategoryTree(resolved.nodes)) : []),
    [resolved],
  );
  const visibleBranches = useMemo(
    () => filterBranches(branches, keyword.trim()),
    [branches, keyword],
  );
  const [expandedKeys, setExpandedKeys] = useState<string[]>(() =>
    ancestorKeys(branches, selected),
  );

  // 默认只展开当前选中节点的路径，避免长树一次铺开；搜索时展开全部命中分支。
  // 用户手动展开其他分支时不因切换分类而被收起。
  useEffect(() => {
    setExpandedKeys(
      keyword.trim().length > 0
        ? parentKeys(visibleBranches)
        : ancestorKeys(branches, selected),
    );
  }, [branches, keyword, visibleBranches]);

  // 读取失败或尚未完成时不显示计数，避免把「失败 / 加载中」显示成 0（PRD 2.5）。
  const countText = (key: string) =>
    showCount && !loading && !error ? String(countsByKey.get(key) ?? 0) : null;

  const buildTitle = (branch: SiderBranch, depth: number): ReactNode => {
    const count = countText(branch.key);
    const isParent = branch.children.length > 0;
    return (
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          width: '100%',
          minWidth: 0,
          fontSize: 13,
          fontWeight: isParent || depth === 0 ? 500 : 400,
        }}
      >
        <span
          title={branch.label}
          style={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {branch.label}
        </span>
        {loading && showCount ? (
          <Spin
            size="small"
            style={{
              flex: '0 0 auto',
              width: 24,
              display: 'inline-flex',
              justifyContent: 'flex-end',
            }}
          />
        ) : count !== null ? (
          <span
            className="lc-category-count"
            style={{
              flex: '0 0 auto',
              minWidth: 24,
              textAlign: 'right',
              fontSize: 12,
              color: '#595959',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {count}
          </span>
        ) : null}
      </span>
    );
  };

  const toTreeNodes = (items: SiderBranch[], depth = 0): SiderTreeNode[] =>
    items.map((item) => ({
      key: item.key,
      title: buildTitle(item, depth),
      children:
        item.children.length > 0
          ? toTreeNodes(item.children, depth + 1)
          : undefined,
    }));

  const treeData: SiderTreeNode[] = [
    {
      key: ALL_KEY,
      title: buildTitle({ key: ALL_KEY, label: '全部', children: [] }, 0),
    },
    ...toTreeNodes(visibleBranches),
    {
      key: UNCATEGORIZED_KEY,
      title: buildTitle(
        { key: UNCATEGORIZED_KEY, label: '未分类', children: [] },
        0,
      ),
    },
  ];

  return (
    <Card
      aria-label="分类树"
      style={{
        flex: '0 0 240px',
        width: 240,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
      styles={{
        body: {
          flex: 1,
          minHeight: 0,
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <Input
        allowClear
        prefix={<SearchOutlined style={{ color: 'rgba(0,0,0,0.45)' }} />}
        aria-label="分类名称"
        placeholder="请输入分类名称"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        style={{ marginBottom: 8 }}
      />
      {error ? (
        <div
          style={{
            marginBottom: 8,
            padding: '8px 10px',
            borderRadius: 6,
            background: '#fff2f0',
          }}
          data-testid="category-counts-error"
        >
          <div style={{ color: '#cf1322', fontSize: 13 }}>
            加载失败，请重新加载
          </div>
          <Button size="small" style={{ marginTop: 6 }} onClick={onReload}>
            重新加载
          </Button>
        </div>
      ) : null}
      <div
        className="lc-category-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          paddingRight: 4,
        }}
      >
        {keyword.trim().length > 0 && visibleBranches.length === 0 ? (
          <div
            role="status"
            style={{
              color: '#595959',
              padding: '12px 8px',
              fontSize: 13,
              textAlign: 'center',
            }}
          >
            未找到匹配分类
          </div>
        ) : null}
        <Tree
          aria-label="分类"
          blockNode
          selectable
          virtual={false}
          switcherIcon={(node) =>
            node.isLeaf ? null : (
              <DownOutlined rotate={node.expanded ? 0 : -90} />
            )
          }
          classNames={{
            root: 'lc-category-tree',
            item: 'lc-category-item',
            itemTitle: 'lc-category-title',
            itemSwitcher: 'lc-category-switcher',
          }}
          selectedKeys={[selected]}
          expandedKeys={expandedKeys}
          onExpand={(keys) => setExpandedKeys(keys.map(String))}
          treeData={treeData}
          onSelect={(keys) => {
            const next = keys[0];
            if (typeof next === 'string') {
              const path = ancestorKeys(branches, next);
              if (path.length > 0) {
                setExpandedKeys((previous) =>
                  Array.from(new Set([...previous, ...path])),
                );
              }
              onSelect(next);
            }
          }}
        />
      </div>
    </Card>
  );
}
