// ═══════════════════════════════════════════════════════════════
// 演示种子数据 —— 纯数据，无运行时代码依赖
// 数值仅用于原型演示，实际取值以企业采用的标准（如 GBZ 2.1）为准
// ═══════════════════════════════════════════════════════════════

import type { GasAnalysisItem } from './data.d';

export const seedGases: GasAnalysisItem[] = [
  {
    id: 'gas-h2s',
    name: '硫化氢',
    casNo: '7783-06-4',
    types: ['toxic'],
    toxic: {
      source: 'detector',
      limits: { mac: 6.57, pcTwa: 26, pcStel: 53 },
    },
    updatedAt: '2026-09-24 10:12',
  },
  {
    id: 'gas-ch4',
    name: '甲烷',
    casNo: '74-82-8',
    types: ['combustible'],
    combustible: {
      lel: { value: 5, inclusive: true },
      uel: { value: 15, inclusive: true },
    },
    updatedAt: '2026-09-23 16:40',
  },
  {
    id: 'gas-o2',
    name: '氧气',
    casNo: '7782-44-7',
    types: ['oxygen'],
    oxygen: {
      min: { value: 19.5, inclusive: true },
      // 条文：氧气含量 19.5%—21%，富氧环境下不应大于 23.5%
      max: { value: 21, inclusive: true },
      enrichedMax: { value: 23.5, inclusive: true },
    },
    updatedAt: '2026-09-25 09:05',
  },
  {
    id: 'gas-co',
    name: '一氧化碳',
    casNo: '630-08-0',
    types: ['combustible', 'toxic'],
    combustible: {
      lel: { value: 12.5, inclusive: true },
      uel: { value: 74, inclusive: true },
    },
    toxic: {
      source: 'lab',
      limits: { pcTwa: 20, pcStel: 30 },
    },
    updatedAt: '2026-09-26 14:22',
  },
  {
    id: 'gas-c6h6',
    name: '苯',
    casNo: '71-43-2',
    types: ['combustible', 'toxic'],
    combustible: {
      lel: { value: 1.2, inclusive: false },
      uel: { value: 8, inclusive: true },
    },
    toxic: {
      source: 'detector',
      limits: { pcTwa: 6, pcStel: 10 },
    },
    updatedAt: '2026-09-27 11:38',
  },
];
