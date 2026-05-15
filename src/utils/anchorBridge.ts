// src/utils/anchorBridge.ts

export const MSG_TYPES = {
  ANCHORS_READY:    'AB:ANCHORS_READY',
  ANCHOR_CLICKED:   'AB:ANCHOR_CLICKED',
  SCROLL_TO_ANCHOR: 'AB:SCROLL_TO_ANCHOR',
  ANCHOR_ITEMS:     'AB:ANCHOR_ITEMS',
} as const;

export interface AnchorItem {
  key: string;
  href: string;
  title: string;
}

export interface AnchorMessage {
  type: typeof MSG_TYPES[keyof typeof MSG_TYPES];
  containerId: string;
  anchorKey?: string;
  keys?: string[];
  items?: AnchorItem[];
}

const ALLOWED_ORIGINS = typeof window !== 'undefined'
  ? [window.location.origin, 'http://localhost:8000']
  : [];

export function isValidOrigin(origin: string): boolean {
  return ALLOWED_ORIGINS.some(o => origin === o);
}

export function sendAnchorMessage(
  target: Window | null,
  message: AnchorMessage,
): void {
  if (!target) return;
  target.postMessage(message, '*');
}
