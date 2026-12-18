/**
 * 效果页筛选区方案 A（用户 12-18 反馈 §六）：
 * 第一行最多 3 个筛选项，其余在「更多筛选（N）」Popover 浮层里，点「确定」才生效；
 * 已生效条件在下方以可单独关闭的 Tag 展示，最后一个是「清空」；浮层展开不改变卡片高度。
 */
import { Button, Card, Popover, Tag, theme } from 'antd';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import type { FilterValue } from '../../engine/serviceContract';
import {
  activeFilterEntries,
  type FilterSchemeEntry,
  isFilterValueEmpty,
  mergeFilterValues,
  omitFilterValue,
  splitFilterEntries,
  validateFilterEntries,
} from './filterScheme';

export interface FilterSchemeRenderArgs {
  value: FilterValue | undefined;
  onChange: (value: FilterValue | undefined) => void;
  controlId: string;
  labelId: string;
  errorId?: string;
  describedBy?: string;
  invalid: boolean;
}

export interface FilterSchemeAEntry extends FilterSchemeEntry {
  renderControl(args: FilterSchemeRenderArgs): ReactNode;
}

export interface FilterSchemeAProps {
  entries: FilterSchemeAEntry[];
  /** 当前（未生效）筛选值 */
  values: Record<string, FilterValue>;
  /** 已生效筛选值（用于查询与 Tag 展示） */
  applied: Record<string, FilterValue>;
  onChangeValues(next: Record<string, FilterValue>): void;
  /** 查询或浮层「确定」时生效 */
  onApply(next: Record<string, FilterValue>): void;
  /** 主「重置」与「清空」 */
  onReset(): void;
  queryLoading?: boolean;
  /** 卡片顶部附加内容（审批台账的「待我审批」开关等） */
  topContent?: ReactNode;
  /** 卡片标题（无障碍） */
  ariaLabel?: string;
  /** 控件 id 与浮层 id 前缀 */
  idPrefix?: string;
}

function withValue(
  values: Record<string, FilterValue>,
  key: string,
  value: FilterValue | undefined,
): Record<string, FilterValue> {
  const next = { ...values };
  if (value === undefined || isFilterValueEmpty(value)) {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

export default function FilterSchemeA({
  entries,
  values,
  applied,
  onChangeValues,
  onApply,
  onReset,
  queryLoading = false,
  topContent,
  ariaLabel = '筛选查询',
  idPrefix = 'lc-filter',
}: FilterSchemeAProps) {
  const { token } = theme.useToken();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, FilterValue>>({});
  const { primary, more } = useMemo(
    () => splitFilterEntries(entries),
    [entries],
  );
  const tags = useMemo(
    () => activeFilterEntries(entries, applied),
    [entries, applied],
  );
  const panelId = `${idPrefix}-more-panel`;

  const setFieldError = (key: string, message: string | undefined) => {
    setErrors((previous) => {
      const next = { ...previous };
      if (message) {
        next[key] = message;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  const renderField = (
    entry: FilterSchemeAEntry,
    value: FilterValue | undefined,
    onChange: (next: FilterValue | undefined) => void,
  ) => {
    const labelId = `${entry.controlId}-label`;
    const errorId = `${entry.controlId}-error`;
    const error = errors[entry.key];
    return (
      <div
        key={entry.key}
        style={{ flex: '1 1 200px', minWidth: 180, maxWidth: 340 }}
      >
        <label
          id={labelId}
          htmlFor={entry.controlId}
          style={{
            display: 'block',
            marginBottom: 4,
            color: token.colorText,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {entry.label}
        </label>
        {entry.renderControl({
          value,
          onChange,
          controlId: entry.controlId,
          labelId,
          errorId: error ? errorId : undefined,
          describedBy: error ? errorId : undefined,
          invalid: Boolean(error),
        })}
        {error ? (
          <div
            id={errorId}
            role="alert"
            style={{
              color: token.colorError,
              fontSize: 12,
              marginTop: 4,
            }}
          >
            {error}
          </div>
        ) : null}
      </div>
    );
  };

  const handleQuery = () => {
    const nextErrors = validateFilterEntries(entries, values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) {
      onApply(values);
    }
  };

  const handleReset = () => {
    setErrors({});
    setDraft({});
    setPopoverOpen(false);
    onReset();
  };

  const openPopoverChange = (open: boolean) => {
    if (open) {
      setDraft({ ...values });
      setErrors((previous) => {
        const next = { ...previous };
        for (const entry of more) {
          delete next[entry.key];
        }
        return next;
      });
    }
    setPopoverOpen(open);
  };

  const handlePopoverReset = () => {
    setDraft((previous) => {
      const next = { ...previous };
      for (const entry of more) {
        delete next[entry.key];
      }
      return next;
    });
    setErrors((previous) => {
      const next = { ...previous };
      for (const entry of more) {
        delete next[entry.key];
      }
      return next;
    });
  };

  const handlePopoverOk = () => {
    const merged = mergeFilterValues(
      values,
      draft,
      more.map((entry) => entry.key),
    );
    const nextErrors = validateFilterEntries(entries, merged);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    onChangeValues(merged);
    onApply(merged);
    setPopoverOpen(false);
  };

  const removeTag = (key: string) => {
    const nextValues = omitFilterValue(values, key);
    const nextApplied = omitFilterValue(applied, key);
    setFieldError(key, undefined);
    onChangeValues(nextValues);
    onApply(nextApplied);
  };

  const popoverContent = (
    <div id={panelId} style={{ width: 560, maxWidth: 'calc(100vw - 48px)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: '12px 16px',
        }}
      >
        {more.map((entry) =>
          renderField(entry, draft[entry.key], (next) => {
            setDraft((previous) => withValue(previous, entry.key, next));
            setFieldError(entry.key, undefined);
          }),
        )}
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          marginTop: 12,
          paddingTop: 12,
          borderTop: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Button htmlType="button" onClick={handlePopoverReset}>
          重置
        </Button>
        <Button type="primary" htmlType="button" onClick={handlePopoverOk}>
          确定
        </Button>
      </div>
    </div>
  );

  return (
    <Card aria-label={ariaLabel} styles={{ body: { padding: '12px 16px' } }}>
      {topContent ? (
        <div style={{ marginBottom: entries.length > 0 ? 12 : 0 }}>
          {topContent}
        </div>
      ) : null}
      <form
        aria-label={ariaLabel}
        onSubmit={(event) => {
          event.preventDefault();
          handleQuery();
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: '12px 16px',
          }}
        >
          {primary.map((entry) =>
            renderField(entry, values[entry.key], (next) => {
              onChangeValues(withValue(values, entry.key, next));
              setFieldError(entry.key, undefined);
            }),
          )}
          <div
            style={{
              marginInlineStart: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            {more.length > 0 ? (
              <Popover
                content={popoverContent}
                trigger="click"
                placement="bottomRight"
                open={popoverOpen}
                onOpenChange={openPopoverChange}
                forceRender
              >
                <Button
                  htmlType="button"
                  aria-expanded={popoverOpen}
                  aria-controls={panelId}
                >
                  {`更多筛选（${more.length}）`}
                </Button>
              </Popover>
            ) : null}
            <Button type="primary" htmlType="submit" loading={queryLoading}>
              查询
            </Button>
            <Button htmlType="button" onClick={handleReset}>
              重置
            </Button>
          </div>
        </div>
      </form>
      {entries.length > 0 ? (
        <div
          data-testid="filter-applied-tags"
          aria-live="polite"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 4,
            marginTop: 8,
            minHeight: 24,
          }}
        >
          {tags.map((tag) => (
            <Tag
              key={tag.entry.key}
              closable
              onClose={(event) => {
                event.preventDefault();
                removeTag(tag.entry.key);
              }}
              style={{ marginInlineEnd: 0 }}
            >
              {tag.text ? `${tag.entry.label}：${tag.text}` : tag.entry.label}
            </Tag>
          ))}
          {tags.length > 0 ? (
            <Button
              type="link"
              size="small"
              style={{ padding: 0, height: 22 }}
              onClick={handleReset}
            >
              清空
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
