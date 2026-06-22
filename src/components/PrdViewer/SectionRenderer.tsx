import { LinkOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { useEffect } from 'react';
import type { PrdSection } from '@/prd/types';
import EditableTable from '../PrdDrawer/EditableTable';
import styles from './index.module.css';

const CLICK_HANDLER_KEY = '__prdSectionClick';

function HtmlBlock({
  html,
  anchor,
  onSectionClick,
}: {
  html: string;
  anchor?: string;
  onSectionClick?: (anchor: string) => void;
}) {
  let content = html;
  if (anchor && onSectionClick) {
    content = html.replace(
      /<\/(h[23])>/,
      `<span class="prd-anchor-link-icon" data-anchor="${anchor}"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="#1677ff" style="cursor:pointer;margin-left:6px;vertical-align:middle"><path d="M574 665.4a8.03 8.03 0 00-11.3 0L446.5 781.6c-53.8 53.8-144.6 59.5-204 0-59.5-59.5-53.8-150.2 0-204l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3l-39.8-39.8a8.03 8.03 0 00-11.3 0L191.4 526.5c-84.6 84.6-84.6 221.5 0 306s221.5 84.6 306 0l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3L574 665.4zm258.6-474c-84.6-84.6-221.5-84.6-306 0L410.3 307.6a8.03 8.03 0 000 11.3l39.7 39.7c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c53.8-53.8 144.6-59.5 204 0 59.5 59.5 53.8 150.2 0 204L665.3 562.6a8.03 8.03 0 000 11.3l39.8 39.8c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c84.5-84.6 84.5-221.5 0-306.1z"/></svg></span></$1>`,
    );
  }
  return <div className={styles.content} dangerouslySetInnerHTML={{ __html: content }} />;
}

interface SectionRendererProps {
  sections: PrdSection[];
  editable: boolean;
  tabLabel: string;
  onChange: (
    tabLabel: string,
    change: { column: string; oldValue: string; newValue: string },
  ) => void;
  onSectionClick?: (anchor: string) => void;
}

export default function SectionRenderer({
  sections,
  editable,
  tabLabel,
  onChange,
  onSectionClick,
}: SectionRendererProps) {
  // 事件委托：处理注入到 HTML 中的锚点图标点击
  useEffect(() => {
    if (!onSectionClick) return;
    const handler = (e: MouseEvent) => {
      const icon = (e.target as HTMLElement).closest?.('.prd-anchor-link-icon');
      if (icon) {
        e.preventDefault();
        e.stopPropagation();
        const anchor = icon.getAttribute('data-anchor');
        if (anchor) onSectionClick(anchor);
      }
    };
    document.addEventListener('click', handler, true);
    return () => document.removeEventListener('click', handler, true);
  }, [onSectionClick]);

  return (
    <>
      {sections.map((s, i) => {
        const anchorProps = s.anchor ? { id: `prd-${s.anchor}` } : {};
        return (
          <div key={i} {...anchorProps}>
            {s.type === 'html' ? (
              <HtmlBlock html={s.html} anchor={s.anchor} onSectionClick={onSectionClick} />
            ) : (
              <div className={styles.tableSection}>
                <EditableTable
                  data={s.table}
                  editable={editable}
                  onChange={(c) => onChange(tabLabel, c)}
                />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
