import { Drawer, Empty, Spin, Tabs } from 'antd';
import { FileTextOutlined, CloseOutlined, LinkOutlined } from '@ant-design/icons';
import { useLocation, useModel } from '@umijs/max';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import prdMap from '@/prd';
import type { PrdEntry } from '@/prd/types';
import { buildPrdPreviewUrl, isPrdPreviewLocation } from '@/utils/prdPreview';
import styles from './index.module.css';
import SectionRenderer from './SectionRenderer';

// ── 锚点 ──

interface Anchor {
  anchor: string;
  top: number;
  label: string;
}

function getAnchorLabel(anchor: string) {
  const map: Record<string, string> = {
    'filter-bar': '筛选栏',
    'plan-table': '预案列表',
    'action-buttons': '操作按钮',
    'business-rules': '业务规则',
    'exceptions': '异常处理',
  };
  return map[anchor] || anchor.replace(/-/g, ' ');
}

const PrdViewer = () => {
  const { pathname, search } = useLocation();
  const { initialState } = useModel('@@initialState');
  const [open, setOpen] = useState(false);
  const [prd, setPrd] = useState<PrdEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('0');
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);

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
    if (loader) { setLoading(true); setPrd(null); setAnchors([]); setActiveTab('0'); loader().then((m) => { setPrd(m.default); setLoading(false); }); }
    else { setPrd(null); setAnchors([]); }
  }, [pathname]);

  // ── iframe 加载后扫描锚点 ──

  const handleIframeLoad = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;

      // 扫描 data-prd-anchor 生成锚点（去重）
      setTimeout(() => {
        const elements = doc.querySelectorAll('[data-prd-anchor]');
        const seen = new Set<string>();
        const newAnchors: Anchor[] = [];
        const iframeRect = iframe.getBoundingClientRect();
        elements.forEach((el) => {
          const anchor = el.getAttribute('data-prd-anchor');
          if (!anchor || seen.has(anchor)) return;
          seen.add(anchor);
          const label = getAnchorLabel(anchor);
          if (!label) return;
          const elRect = el.getBoundingClientRect();
          const top = elRect.top - iframeRect.top - 4;
          newAnchors.push({ anchor, top, label });
        });
        setAnchors(newAnchors);
      }, 600);
    } catch { /* 跨域 */ }
  }, []);

  // ── 锚点点击 → Tab + 滚动 ──

  const scrollToAnchor = useCallback((anchor: string) => {
    if (!prd) return;
    for (let i = 0; i < prd.tabs.length; i++) {
      if (prd.tabs[i].sections.some((s) => s.anchor === anchor)) {
        setActiveTab(String(i));
        setTimeout(() => {
          document.getElementById(`prd-${anchor}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
        break;
      }
    }
  }, [prd]);

  // ── iframe 内不渲染按钮 ──
  const isInIframe = useMemo(() => {
    try { return window.self !== window.top; } catch { return true; }
  }, []);
  const isPrdPreview = useMemo(() => isPrdPreviewLocation(pathname, search), [pathname, search]);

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
          <div className={styles.split}>
            {/* 左侧：原型（仅功能需求 Tab 渲染） */}
            {prd.tabs[Number(activeTab)]?.label === '功能需求' && (
              <div className={styles.left}>
                <iframe ref={iframeRef} src={buildPrdPreviewUrl(pathname)} className={styles.iframe}
                  onLoad={handleIframeLoad} title="page-preview" />
                {anchors.map((a) => (
                  <div key={a.anchor} className={styles.anchor} style={{ top: a.top }}
                    onClick={() => scrollToAnchor(a.anchor)}>
                    <LinkOutlined className={styles.anchorIcon} />
                    <span className={styles.anchorLabel}>{a.label}</span>
                  </div>
                ))}
              </div>
            )}
            {/* 右侧：PRD */}
            <div className={styles.right}>
              <SectionRenderer sections={prd.tabs[Number(activeTab)]?.sections || []}
                editable={canEdit} tabLabel={prd.tabs[Number(activeTab)]?.label || ''} onChange={handleChange}
                onSectionClick={scrollToAnchor} />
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
