import type { PrdEntry } from './types';

const prdMap: Record<string, () => Promise<{ default: PrdEntry }>> = {
  '/risk-response-config': () => import('./risk-response-config'),
  '/emergency-plan': () => import('./emergency-plan'),
  '/video-alarm-rule': () => import('./ai-video-alarm-rule'),
  '/alarm-center/list': () => import('./ai-video-alarm-rule'),
};

export default prdMap;
