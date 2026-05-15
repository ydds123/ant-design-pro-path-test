import { LinkOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import type { PrdSection } from '@/prd/types';
import EditableTable from '../PrdDrawer/EditableTable';
import styles from './index.module.css';

function HtmlBlock({ html }: { html: string }) {
  return <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />;
}

interface SectionRendererProps {
  sections: PrdSection[];
  editable: boolean;
  tabLabel: string;
  onChange: (tabLabel: string, change: {
    column: string;
    oldValue: string;
    newValue: string;
  }) => void;
  onSectionClick?: (anchor: string) => void;
}

export default function SectionRenderer({
  sections,
  editable,
  tabLabel,
  onChange,
  onSectionClick,
}: SectionRendererProps) {
  return (
    <>
      {sections.map((s, i) => {
        const anchorProps = s.anchor ? { id: `prd-${s.anchor}` } : {};
        return (
          <div key={i} {...anchorProps}>
            {s.type === 'html' ? (
              <>
                <HtmlBlock html={s.html} />
                {s.anchor && onSectionClick && (
                  <Tooltip title="定位到页面">
                    <span
                      onClick={() => onSectionClick(s.anchor!)}
                      style={{ cursor: 'pointer', marginLeft: 8, color: '#1677ff' }}
                    >
                      <LinkOutlined />
                    </span>
                  </Tooltip>
                )}
              </>
            ) : (
              <>
                {s.anchor && onSectionClick && (
                  <Tooltip title="定位到页面">
                    <span
                      onClick={() => onSectionClick(s.anchor!)}
                      style={{ cursor: 'pointer', marginRight: 6, color: '#1677ff' }}
                    >
                      <LinkOutlined />
                    </span>
                  </Tooltip>
                )}
                <div className={styles.tableSection}>
                  <EditableTable
                    data={s.table}
                    editable={editable}
                    onChange={(c) => onChange(tabLabel, c)}
                  />
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
