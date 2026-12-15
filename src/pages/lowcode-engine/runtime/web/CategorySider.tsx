import { SearchOutlined } from '@ant-design/icons';
import { Button, Card, Input, Spin } from 'antd';
import React, { useMemo, useState } from 'react';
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

interface FlatNode {
  key: string;
  label: string;
  depth: number;
}

function filterTree(
  items: CategoryTreeItem[],
  keyword: string,
): CategoryTreeItem[] {
  if (keyword.length === 0) {
    return items;
  }
  const result: CategoryTreeItem[] = [];
  for (const item of items) {
    if (item.label.includes(keyword)) {
      result.push(item);
      continue;
    }
    const children = filterTree(item.children, keyword);
    if (children.length > 0) {
      result.push({ ...item, children });
    }
  }
  return result;
}

function flatten(items: CategoryTreeItem[], depth = 0): FlatNode[] {
  const result: FlatNode[] = [];
  for (const item of items) {
    result.push({ key: item.id, label: item.label, depth });
    result.push(...flatten(item.children, depth + 1));
  }
  return result;
}

interface CategoryRowProps {
  label: string;
  depth: number;
  active: boolean;
  count: string | null;
  loading: boolean;
  showCount: boolean;
  onSelect: () => void;
}

/** 单行分类：扁平行样式，悬停/聚焦有明确反馈，长名称省略并保留 title。 */
function CategoryRow({
  label,
  depth,
  active,
  count,
  loading,
  showCount,
  onSelect,
}: CategoryRowProps) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={active}
      aria-current={active ? 'true' : undefined}
      className="lc-category-row"
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        minHeight: 28,
        border: 'none',
        font: 'inherit',
        fontSize: 13,
        textAlign: 'left',
        padding: `4px 8px 4px ${8 + depth * 14}px`,
        borderRadius: 6,
        cursor: 'pointer',
        lineHeight: '20px',
        background: active
          ? '#e6f4ff'
          : hovered
            ? 'rgba(0, 0, 0, 0.04)'
            : 'transparent',
        color: active
          ? '#1677ff'
          : depth === 0
            ? 'rgba(0, 0, 0, 0.88)'
            : 'rgba(0, 0, 0, 0.75)',
        fontWeight: active || depth === 0 ? 500 : 400,
      }}
    >
      <span
        title={label}
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      {loading && showCount ? (
        // 加载中整列统一占位，避免只有「全部」有加载态（R-02）。
        <Spin size="small" />
      ) : count !== null ? (
        <span
          style={{
            flex: '0 0 auto',
            minWidth: 18,
            textAlign: 'right',
            fontSize: 12,
            color: active ? '#1677ff' : '#595959',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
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
  const tree = useMemo(
    () =>
      resolved
        ? filterTree(buildCategoryTree(resolved.nodes), keyword.trim())
        : [],
    [resolved, keyword],
  );
  const nodes = useMemo(() => flatten(tree), [tree]);

  // 读取失败或尚未完成时不显示计数，避免把「失败 / 加载中」显示成 0（PRD 2.5）。
  const countText = (key: string) =>
    showCount && !loading && !error ? String(countsByKey.get(key) ?? 0) : null;

  const row = (key: string, label: string, depth: number) => (
    <CategoryRow
      key={key}
      label={label}
      depth={depth}
      active={selected === key}
      count={countText(key)}
      loading={loading}
      showCount={showCount}
      onSelect={() => onSelect(key)}
    />
  );

  return (
    <Card
      size="small"
      title="分类树"
      style={{
        flex: '0 0 240px',
        width: 240,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
      styles={{
        header: { padding: '0 16px', minHeight: 44 },
        body: {
          flex: 1,
          minHeight: 0,
          padding: '10px 12px 12px',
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
        role="tree"
        aria-label="分类"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          paddingRight: 4,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        {row('all', '全部', 0)}
        {nodes.length === 0 && keyword.trim().length > 0 ? (
          <div style={{ color: '#595959', padding: 8, fontSize: 13 }}>
            未找到匹配分类
          </div>
        ) : null}
        {nodes.map((node) => row(node.key, node.label, node.depth + 1))}
        {row('uncategorized', '未分类', 0)}
      </div>
    </Card>
  );
}
