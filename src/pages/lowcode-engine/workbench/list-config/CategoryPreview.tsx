import { Alert, Button, Empty, Input, Tree } from 'antd';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import {
  buildCategoryTree,
  type CategoryTreeItem,
  resolveCategoryNodes,
  validateCategoryForPublish,
} from '../../engine/rules/category';
import { ledgerService } from '../../engine/service';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { useWorkbench } from '../WorkbenchContext';

const ALL_ID = 'all';
const UNCATEGORIZED_ID = 'uncategorized';
const ALL_LABEL = '全部';
const UNCATEGORIZED_LABEL = '未分类';
const LOAD_FAILED = '加载失败，请重新加载';
const NOT_FOUND = '未找到匹配选项';
const HIDDEN_TEXT = '分类树已隐藏，业务端不显示分类树';

interface PreviewBranch {
  key: string;
  label: string;
  children: PreviewBranch[];
}

interface PreviewNode {
  key: string;
  title: ReactNode;
  children?: PreviewNode[];
}

function businessBranches(items: CategoryTreeItem[]): PreviewBranch[] {
  return items.map((item) => ({
    key: item.id,
    label: item.label,
    children: businessBranches(item.children),
  }));
}

/** 按名称包含匹配过滤，保留命中节点的祖先。 */
function filterBranches(
  branches: PreviewBranch[],
  keyword: string,
): PreviewBranch[] {
  const result: PreviewBranch[] = [];
  for (const branch of branches) {
    const children = filterBranches(branch.children, keyword);
    if (branch.label.includes(keyword) || children.length > 0) {
      result.push({ ...branch, children });
    }
  }
  return result;
}

function rootKeys(branches: PreviewBranch[]): string[] {
  return branches
    .filter((branch) => branch.children.length > 0)
    .map((branch) => branch.key);
}

function allParentKeys(branches: PreviewBranch[]): string[] {
  const keys: string[] = [];
  const walk = (items: PreviewBranch[]) => {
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

function toNodes(branches: PreviewBranch[], showCount: boolean): PreviewNode[] {
  return branches.map((branch) => {
    const children = toNodes(branch.children, showCount);
    return {
      key: branch.key,
      title: (
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            minWidth: 0,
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
          {showCount ? (
            <span
              style={{
                flex: '0 0 auto',
                width: 24,
                textAlign: 'right',
                color: '#595959',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              —
            </span>
          ) : null}
        </span>
      ),
      children: children.length > 0 ? children : undefined,
    };
  });
}

/** 分类树预览（PRD 3.4「设置分类树展示」，原型 rId151 左侧）。 */
export default function CategoryPreview() {
  const { snapshot } = useWorkbench();
  const request = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<string>(ALL_ID);

  const category = snapshot.list.category;
  const showCount = category?.showCount ?? false;

  const branches = useMemo(() => {
    if (!category) {
      return [];
    }
    const resolved = resolveCategoryNodes(snapshot, request.data ?? []);
    if (!resolved) {
      return [];
    }
    return businessBranches(buildCategoryTree(resolved.nodes));
  }, [category, snapshot, request.data]);

  if (!category) {
    return <Empty description="未设置分类树" />;
  }

  if (request.loading) {
    return <div style={{ color: '#595959' }}>正在加载…</div>;
  }

  if (request.error) {
    return (
      <div>
        <div style={{ color: '#cf1322' }}>{LOAD_FAILED}</div>
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={request.reload}
        >
          重新加载
        </Button>
      </div>
    );
  }

  if (!category.showTree) {
    return <div style={{ color: '#595959' }}>{HIDDEN_TEXT}</div>;
  }

  const issues = validateCategoryForPublish(snapshot, request.data ?? []);
  const trimmed = keyword.trim();
  const fullBranches: PreviewBranch[] = [
    { key: ALL_ID, label: ALL_LABEL, children: [] },
    ...branches,
    { key: UNCATEGORIZED_ID, label: UNCATEGORIZED_LABEL, children: [] },
  ];
  const visibleBranches = trimmed
    ? filterBranches(fullBranches, trimmed)
    : fullBranches;

  const treeData = toNodes(visibleBranches, showCount);
  const expandedKeys = trimmed
    ? allParentKeys(visibleBranches)
    : rootKeys(visibleBranches);

  return (
    <div>
      {issues.length > 0 ? (
        <Alert
          type="warning"
          showIcon
          title="分类配置需要修正"
          description={
            <div>
              {issues.map((issue) => (
                <div key={`${issue.target}:${issue.message}`}>
                  {issue.message}
                </div>
              ))}
            </div>
          }
          style={{ marginBottom: 12 }}
        />
      ) : null}
      <Input.Search
        allowClear
        aria-label="搜索分类"
        placeholder="请输入分类名称"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        style={{ marginBottom: 12 }}
      />
      {visibleBranches.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={NOT_FOUND} />
      ) : (
        <Tree
          key={`${trimmed}|${category.showTree}|${category.showCount}`}
          blockNode
          selectable
          selectedKeys={[selected]}
          defaultExpandAll={false}
          defaultExpandedKeys={expandedKeys}
          treeData={treeData}
          onSelect={(keys) => {
            const next = keys[0];
            if (typeof next === 'string') {
              setSelected(next);
            }
          }}
        />
      )}
    </div>
  );
}
