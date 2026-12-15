import type { LedgerService } from '../serviceContract';
import { batchService } from './batch';
import { consoleService } from './console';
import { dedupeService } from './dedupe';
import { demoService } from './demo';
import { detailService } from './detail';
import { platformService } from './platform';
import { publishService } from './publish';
import { runtimeService } from './runtime';
import { workbenchService } from './workbench';
import { workflowService } from './workflow';

/**
 * 假后端总出口：页面只认这个对象，不直接访问 localStorage 或 store。
 * 各领域由各自的任务实现；本文件在 T01 之后不再改动。
 */
export const ledgerService: LedgerService = {
  ...platformService,
  ...demoService,
  ...consoleService,
  ...workbenchService,
  ...publishService,
  ...runtimeService,
  ...batchService,
  ...detailService,
  ...dedupeService,
  ...workflowService,
};
