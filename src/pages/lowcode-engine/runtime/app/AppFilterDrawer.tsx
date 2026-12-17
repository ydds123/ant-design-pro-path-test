import { CloseOutlined } from '@ant-design/icons';
import { Button, Drawer, Tree, type TreeDataNode, theme } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  buildCategoryTree,
  type CategoryTreeItem,
  type ResolvedCategory,
} from '../../engine/rules/category';
import type { FilterValue } from '../../engine/serviceContract';
import type { FormConfig } from '../../engine/types';
import { FilterControl } from '../../shared/filters/FilterControl';
import type { FilterSpec } from '../../shared/filters/filterSpec';
import { APP_PHONE_SCREEN_ID } from './PhoneFrame';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

export interface AppFilterEntry {
  key: string;
  spec: FilterSpec;
}

export interface AppFilterValue {
  category: string;
  filters: Record<string, FilterValue>;
}

export interface AppFilterDrawerProps {
  open: boolean;
  form: FormConfig;
  /** 按正式列序的字段条件 */
  entries: AppFilterEntry[];
  /** 启用分类时的分类树 */
  resolved: ResolvedCategory | null;
  /** 上次已应用的分类与字段条件 */
  value: AppFilterValue;
  onApply(next: AppFilterValue): void;
  onClose(): void;
}

function toTreeData(items: CategoryTreeItem[]): TreeDataNode[] {
  return items.map((item) => ({
    key: item.id,
    title: item.label,
    children: item.children.length > 0 ? toTreeData(item.children) : undefined,
  }));
}

/** 数值、起止校验（文案同 PRD 4.1「查询与重置」）。 */
export function validateAppFilters(
  entries: AppFilterEntry[],
  filters: Record<string, FilterValue>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const entry of entries) {
    const value = filters[entry.key];
    if (!value) {
      continue;
    }
    if (value.kind === 'numberRange') {
      if (
        (value.min !== undefined && Number.isNaN(value.min)) ||
        (value.max !== undefined && Number.isNaN(value.max))
      ) {
        errors[entry.key] = '请输入有效数值';
        continue;
      }
      if (
        value.min !== undefined &&
        value.max !== undefined &&
        value.min > value.max
      ) {
        errors[entry.key] = '最小值不能大于最大值';
      }
    }
    if (value.kind === 'dateRange') {
      if (value.start && value.end && value.start > value.end) {
        errors[entry.key] =
          entry.spec.kind === 'dateRange'
            ? '开始日期不能晚于结束日期'
            : '开始时间不能晚于结束时间';
      }
    }
  }
  return errors;
}

export interface AppLedgerFilterSectionProps {
  form: FormConfig;
  entries: AppFilterEntry[];
  resolved: ResolvedCategory | null;
  category: string;
  filters: Record<string, FilterValue>;
  errors: Record<string, string>;
  onCategoryChange(key: string): void;
  onFilterChange(key: string, value: FilterValue | undefined): void;
}

/**
 * 台账筛选项与分类树内容（APP 台账筛选抽屉使用），
 * 同时供台账内审批列表的合并筛选抽屉（AppWorkflowFilterDrawer）复用。
 */
export function AppLedgerFilterSection({
  form,
  entries,
  resolved,
  category,
  filters,
  errors,
  onCategoryChange,
  onFilterChange,
}: AppLedgerFilterSectionProps) {
  const { token } = theme.useToken();
  const treeData = useMemo<TreeDataNode[]>(() => {
    if (!resolved) {
      return [];
    }
    return [
      { key: 'all', title: '全部' },
      ...toTreeData(buildCategoryTree(resolved.nodes)),
      { key: 'uncategorized', title: '未分类' },
    ];
  }, [resolved]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {resolved ? (
        <div>
          <div
            style={{
              marginBottom: 8,
              fontSize: 13,
              color: token.colorTextSecondary,
            }}
          >
            分类
          </div>
          <Tree
            selectedKeys={[category]}
            treeData={treeData}
            defaultExpandAll
            onSelect={(keys) => {
              const key = keys[0];
              onCategoryChange(typeof key === 'string' ? key : 'all');
            }}
          />
        </div>
      ) : null}
      {entries.map((entry) => (
        <div key={entry.key}>
          <div
            style={{
              marginBottom: 4,
              fontSize: 13,
              color: token.colorTextSecondary,
            }}
          >
            {entry.spec.label}
          </div>
          <FilterControl
            spec={entry.spec}
            value={filters[entry.key]}
            form={form}
            onChange={(next) => onFilterChange(entry.key, next)}
          />
          {errors[entry.key] ? (
            <div
              style={{
                color: token.colorError,
                fontSize: 12,
                marginTop: 4,
              }}
            >
              {errors[entry.key]}
            </div>
          ) : null}
        </div>
      ))}
      {entries.length === 0 && !resolved ? (
        <div style={{ color: token.colorTextTertiary }}>暂无可筛选条件</div>
      ) : null}
    </div>
  );
}

/**
 * APP 筛选抽屉（PRD 4.2「筛选抽屉」）：
 * 从底部弹出，顶部为分类选择（启用分类时），下面按正式列序排列字段条件；
 * 「重置」清空字段条件、保留分类；只有点「确定」才应用本次选择。
 */
export default function AppFilterDrawer({
  open,
  form,
  entries,
  resolved,
  value,
  onApply,
  onClose,
}: AppFilterDrawerProps) {
  const [draftCategory, setDraftCategory] = useState(value.category);
  const [draftFilters, setDraftFilters] = useState<Record<string, FilterValue>>(
    value.filters,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      return;
    }
    setDraftCategory(value.category);
    setDraftFilters({ ...value.filters });
    setErrors({});
  }, [open]);

  const handleReset = () => {
    setDraftFilters({});
    setErrors({});
  };

  const handleApply = () => {
    const nextErrors = validateAppFilters(entries, draftFilters);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    onApply({ category: draftCategory, filters: { ...draftFilters } });
  };

  return (
    <Drawer
      open={open}
      placement="bottom"
      size="75%"
      title="筛选"
      onClose={onClose}
      // A-03 / R2-D 第 3 条：关闭按钮的可点区域放大到 44×44。
      // antd v6 的 Drawer 没有关闭按钮的语义样式位，内置 closeIcon 的按钮仍是 24×24，
      // 因此隐藏内置关闭图标，改在 header 的 extra 里放一个 44×44 的按钮。
      closable={false}
      extra={
        <Button
          type="text"
          aria-label="关闭筛选"
          icon={<CloseOutlined />}
          style={ICON_BUTTON_STYLE}
          onClick={onClose}
        />
      }
      // A-02：抽屉挂在手机外框内，宽度随外框而不是整个浏览器窗口。
      getContainer={() =>
        document.getElementById(APP_PHONE_SCREEN_ID) ?? document.body
      }
      // 挂到外框后改用绝对定位，铺满手机屏幕而不是整个浏览器视口。
      rootStyle={{ position: 'absolute', inset: 0 }}
      footer={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button style={TEXT_BUTTON_STYLE} onClick={handleReset}>
            重置
          </Button>
          <span style={{ flex: 1 }} />
          <Button style={TEXT_BUTTON_STYLE} onClick={onClose}>
            取消
          </Button>
          <Button
            type="primary"
            style={TEXT_BUTTON_STYLE}
            onClick={handleApply}
          >
            确定
          </Button>
        </div>
      }
    >
      <AppLedgerFilterSection
        form={form}
        entries={entries}
        resolved={resolved}
        category={draftCategory}
        filters={draftFilters}
        errors={errors}
        onCategoryChange={setDraftCategory}
        onFilterChange={(key, next) => {
          setDraftFilters((previous) => {
            const copy = { ...previous };
            if (next === undefined) {
              delete copy[key];
            } else {
              copy[key] = next;
            }
            return copy;
          });
          setErrors((previous) => {
            if (!previous[key]) {
              return previous;
            }
            const copy = { ...previous };
            delete copy[key];
            return copy;
          });
        }}
      />
    </Drawer>
  );
}
