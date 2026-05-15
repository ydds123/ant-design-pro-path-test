// src/hooks/usePrdAnchor.ts

import { useCallback, useEffect, useState } from 'react';
import {
  MSG_TYPES,
  isValidOrigin,
  sendAnchorMessage,
  type AnchorItem,
} from '@/utils/anchorBridge';

interface UsePrdAnchorOptions {
  containerId: string;
}

export function usePrdAnchor({ containerId }: UsePrdAnchorOptions) {
  const [anchorItems, setAnchorItems] = useState<AnchorItem[]>([]);
  const [activeKey, setActiveKey] = useState<string | undefined>();

  // Only activate in iframe + isPrdPreview mode
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  // ── Report anchor keys to parent ──
  useEffect(() => {
    if (!isInIframe) return;

    const timer = setTimeout(() => {
      const container = document.querySelector(`[data-prd-container="${containerId}"]`);
      if (!container) {
        sendAnchorMessage(window.parent, {
          type: MSG_TYPES.ANCHORS_READY,
          containerId,
          keys: [],
        });
        return;
      }
      const elements = container.querySelectorAll('[data-prd-anchor]');

      const keys = Array.from(elements)
        .map(el => el.getAttribute('data-prd-anchor'))
        .filter(Boolean) as string[];

      sendAnchorMessage(window.parent, {
        type: MSG_TYPES.ANCHORS_READY,
        containerId,
        keys,
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [containerId, isInIframe]);

  // ── Listen for PrdViewer messages ──
  useEffect(() => {
    if (!isInIframe) return;

    const handler = (e: MessageEvent) => {
      if (!isValidOrigin(e.origin)) return;
      const msg = e.data;
      if (!msg || msg.containerId !== containerId) return;

      switch (msg.type) {
        case MSG_TYPES.ANCHOR_ITEMS:
          if (msg.items) setAnchorItems(msg.items);
          break;

        case MSG_TYPES.SCROLL_TO_ANCHOR:
          if (msg.anchorKey) scrollToAnchor(msg.anchorKey);
          break;
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [containerId, isInIframe]);

  // ── Scroll to anchor + flash border ──
  const scrollToAnchor = useCallback((key: string) => {
    try {
      const el = document.querySelector(`[data-prd-anchor="${key}"]`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('prd-anchor-flash');
      setTimeout(() => el.classList.remove('prd-anchor-flash'), 2500);
      setActiveKey(key);
    } catch { /* silent */ }
  }, []);

  // ── Click anchor → notify PrdViewer ──
  const handleAnchorClick = useCallback((key: string) => {
    try {
      setActiveKey(key);
      sendAnchorMessage(window.parent, {
        type: MSG_TYPES.ANCHOR_CLICKED,
        containerId,
        anchorKey: key,
      });
    } catch { /* silent */ }
  }, [containerId]);

  return {
    anchorItems,
    activeKey,
    scrollToAnchor,
    handleAnchorClick,
  };
}
