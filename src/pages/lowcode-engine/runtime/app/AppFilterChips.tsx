import { Tag, theme } from 'antd';
import type { AppFilterChip } from './filterChipModel';

export interface AppFilterChipsProps {
  chips: AppFilterChip[];
  onRemove: (key: string) => void;
}

/**
 * APP 列表上方的已选筛选条件标签（UX9）：每个条件可以单独移除。
 */
export default function AppFilterChips({
  chips,
  onRemove,
}: AppFilterChipsProps) {
  const { token } = theme.useToken();
  if (chips.length === 0) {
    return null;
  }
  return (
    <fieldset
      className="lc-app-filter-chips"
      aria-label="已选筛选条件"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        padding: '8px 12px 0',
        margin: 0,
        border: 0,
        minWidth: 0,
        fontSize: 13,
        color: token.colorTextSecondary,
      }}
    >
      {chips.map((chip) => (
        <Tag
          key={chip.key}
          closable
          onClose={(event) => {
            event.preventDefault();
            onRemove(chip.key);
          }}
          style={{
            marginInlineEnd: 0,
            maxWidth: '100%',
            fontSize: 13,
            lineHeight: '22px',
          }}
        >
          <span
            title={chip.label}
            style={{
              display: 'inline-block',
              maxWidth: 220,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              verticalAlign: 'bottom',
            }}
          >
            {chip.label}
          </span>
        </Tag>
      ))}
    </fieldset>
  );
}
