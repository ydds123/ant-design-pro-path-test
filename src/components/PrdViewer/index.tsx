import { Drawer, Empty, Spin, Tabs } from 'antd';
import { FileTextOutlined, CloseOutlined } from '@ant-design/icons';
import { useLocation, useModel } from '@umijs/max';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import prdMap from '@/prd';
import type { PrdEntry } from '@/prd/types';
import { buildPrdPreviewUrl, isPrdPreviewLocation } from '@/utils/prdPreview';
import { MSG_TYPES, sendAnchorMessage, type AnchorItem } from '@/utils/anchorBridge';
import styles from './index.module.css';
import SectionRenderer from './SectionRenderer';

function extractAnchorTitle(section: import('@/prd/types').PrdSection): string | null {
  if (section.type === 'html' && section.html) {
    const m = section.html.match(/<h[23][^>]*>(.+?)<\/h[23]>/);
    if (m) return m[1].replace(/<[^>]+>/g, '').trim();
  }
  if (section.type === 'table' && section.table?.name) {
    return section.table.name;
  }
  return null;
}

function parseAnchorOrder(title: string): number {
  const match = title.match(/(\d+(?:\.\d+)+|\d+)/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return match[1].split('.').map(Number).reduce((acc, part, i) => acc + part / 100 ** i, 0);
}

const DEFAULT_RIGHT_PANE_WIDTH = 760;
const MIN_LEFT_PANE_WIDTH = 520;
const MIN_RIGHT_PANE_WIDTH = 360;

const PrdViewer = () => {
  const { pathname, search } = useLocation();
  const { initialState } = useModel('@@initialState');
  const [open, setOpen] = useState(false);
  const [prd, setPrd] = useState<PrdEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('0');
  const [leftPaneWidth, setLeftPaneWidth] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const hasCustomPaneWidthRef = useRef(false);

  const canEdit = useMemo(
    () => initialState?.currentUser?.access === 'admin',
    [initialState?.currentUser?.access],
  );

  const handleChange = useCallback(
    (tabLabel: string, change: { column: string; oldValue: string; newValue: string }) => {
      fetch('/api/prd/changes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pathname, tab: tabLabel, ...change }) }).catch(() => {});
    }, [pathname],
  );

  // ── 加载 PRD ──

  useEffect(() => {
    const loader = prdMap[pathname];
    if (loader) { setLoading(true); setPrd(null); setActiveTab('0'); loader().then((m) => { setPrd(m.default); setLoading(false); }); }
    else { setPrd(null); }
  }, [pathname]);

  // ── iframe 加载后扫描锚点 ──

  const handleIframeLoad = useCallback(() => {
    // postMessage-based anchor discovery replaces DOM scanning
  }, []);

  // ── Listen for iframe postMessage ──

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const msg = e.data;
      if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('AB:')) return;

      switch (msg.type) {
        case MSG_TYPES.ANCHORS_READY: {
          if (!msg.keys || !prd) return;
          const container = prd.containers?.find(c => c.anchorId === msg.containerId);
          if (!container) return;

          const items: AnchorItem[] = msg.keys
            .map((key: string) => {
              const section = container.sections.find(s => s.anchor === key);
              if (!section) return null;
              return {
                key,
                href: `#prd-${key}`,
                title: extractAnchorTitle(section) || key,
              };
            })
            .filter(Boolean) as AnchorItem[];

          sendAnchorMessage(iframeRef.current?.contentWindow ?? null, {
            type: MSG_TYPES.ANCHOR_ITEMS,
            containerId: msg.containerId,
            items,
          });
          break;
        }

        case MSG_TYPES.ANCHOR_CLICKED: {
          if (!msg.anchorKey || !prd) return;
          for (const c of prd.containers || []) {
            if (c.anchorId !== msg.containerId) continue;
            if (c.sections.some(s => s.anchor === msg.anchorKey)) {
              setTimeout(() => {
                document.getElementById(`prd-${msg.anchorKey}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 100);
              break;
            }
          }
          break;
        }
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [prd]);

  // ── 锚点点击 → Tab + 滚动 ──

  const scrollToAnchor = useCallback((anchor: string) => {
    if (!prd) return;
    for (let i = 0; i < prd.tabs.length; i++) {
      if (prd.tabs[i].sections.some((s) => s.anchor === anchor)) {
        setActiveTab(String(i));
        setTimeout(() => {
          document.getElementById(`prd-${anchor}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
        return;
      }
    }
  }, [prd]);

  const handleSectionClick = useCallback((anchor: string) => {
    const container = prd?.containers?.find(c =>
      c.sections.some(s => s.anchor === anchor)
    );
    sendAnchorMessage(iframeRef.current?.contentWindow ?? null, {
      type: MSG_TYPES.SCROLL_TO_ANCHOR,
      containerId: container?.anchorId || '',
      anchorKey: anchor,
    });
  }, [prd]);

  // ── iframe 内不渲染按钮 ──
  const isInIframe = useMemo(() => {
    try { return window.self !== window.top; } catch { return true; }
  }, []);
  const isPrdPreview = useMemo(() => isPrdPreviewLocation(pathname, search), [pathname, search]);
  const isFeatureTab = (prd?.tabs[Number(activeTab)]?.label || '').startsWith('功能需求');

  const clampLeftPaneWidth = useCallback((nextWidth: number) => {
    const splitWidth = splitRef.current?.getBoundingClientRect().width ?? 0;
    if (!splitWidth) return nextWidth;
    return Math.min(Math.max(nextWidth, MIN_LEFT_PANE_WIDTH), splitWidth - MIN_RIGHT_PANE_WIDTH);
  }, []);

  const syncPaneWidth = useCallback(() => {
    const splitWidth = splitRef.current?.getBoundingClientRect().width ?? 0;
    if (!splitWidth) return;
    const fallbackWidth = splitWidth - DEFAULT_RIGHT_PANE_WIDTH;
    setLeftPaneWidth((prev) => {
      const baseWidth = hasCustomPaneWidthRef.current && prev !== null ? prev : fallbackWidth;
      return clampLeftPaneWidth(baseWidth);
    });
  }, [clampLeftPaneWidth]);

  useEffect(() => {
    if (!open || !isFeatureTab) return;
    const timer = window.setTimeout(syncPaneWidth, 0);
    window.addEventListener('resize', syncPaneWidth);
    return () => { window.clearTimeout(timer); window.removeEventListener('resize', syncPaneWidth); };
  }, [open, isFeatureTab, syncPaneWidth]);

  useEffect(() => {
    if (!isResizing) return;
    const handlePointerMove = (event: MouseEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect) return;
      hasCustomPaneWidthRef.current = true;
      setLeftPaneWidth(clampLeftPaneWidth(event.clientX - rect.left));
    };
    const handlePointerUp = () => { setIsResizing(false); document.body.style.cursor = ''; document.body.style.userSelect = ''; };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => { window.removeEventListener('pointermove', handlePointerMove); window.removeEventListener('pointerup', handlePointerUp); };
  }, [isResizing, clampLeftPaneWidth]);

  const handleResizeStart = () => setIsResizing(true);

  if (!prdMap[pathname]) return null;
  if (isInIframe) return null;
  if (isPrdPreview) return null;

  // ── 标题栏 ──

  const drawerTitle = (
    <div className={styles.titleBar}>
      <span className={styles.titleText}>PRD{prd ? ` · ${prd.title}` : ''}</span>
      {prd && prd.tabs.length > 1 && (
        <Tabs className={styles.titleTabs} activeKey={activeTab} onChange={setActiveTab} size="small"
          items={prd.tabs.map((tab, i) => ({ key: String(i), label: tab.label }))} />
      )}
    </div>
  );

  return (
    <>
      <div data-prd-handle="1" className={styles.handle} onClick={() => setOpen(!open)}>
        {open ? <CloseOutlined style={{ color: '#fff', fontSize: 20 }} />
          : <FileTextOutlined style={{ color: '#fff', fontSize: 20 }} />}
      </div>
      <Drawer open={open} onClose={() => setOpen(false)} placement="right" width="90vw"
        styles={{ body: { padding: 0 }, header: { padding: '12px 24px' } }} title={drawerTitle}>
        {loading ? (
          <Spin style={{ display: 'block', marginTop: 120 }} />
        ) : prd ? (
          <div ref={splitRef} className={styles.split}>
            {isFeatureTab && isResizing && <div className={styles.resizeOverlay} />}
            {isFeatureTab && (
              <div className={styles.left} style={leftPaneWidth ? { flexBasis: leftPaneWidth } : undefined}>
                <iframe ref={iframeRef} src={buildPrdPreviewUrl(pathname)} className={styles.iframe}
                  onLoad={handleIframeLoad} title="page-preview" />
              </div>
            )}
            {isFeatureTab && (
              <div className={styles.resizer} onMouseDown={handleResizeStart} role="separator" aria-orientation="vertical" aria-label="调整预览与需求描述宽度">
                <span className={styles.resizerGrip} />
              </div>
            )}
            <div className={`${styles.right} ${!isFeatureTab ? styles.rightFull : ''}`} style={!isFeatureTab ? { maxWidth: '66%' } : undefined}>
              <SectionRenderer sections={prd.tabs[Number(activeTab)]?.sections || []}
                editable={canEdit} tabLabel={prd.tabs[Number(activeTab)]?.label || ''} onChange={handleChange}
                onSectionClick={handleSectionClick} />
            </div>
          </div>
        ) : (
          <Empty style={{ marginTop: 120 }} description="该页面暂无需求文档" />
        )}
      </Drawer>
    </>
  );
};

export default PrdViewer;
