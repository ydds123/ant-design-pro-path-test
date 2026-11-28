import { states as batch } from './batch-signers/data';
import { states as list } from './config-list/data';
import { states as del } from './delete-confirm/data';
import { states as groups } from './group-visibility/data';
import { states as file } from './import/data';
import { states as edit } from './measure-edit/data';
import type { PageId } from './navigation';
import { states as template } from './new-measure-template/data';

export const pageStates: Record<PageId, readonly string[]> = {
  P01: list,
  P02: edit,
  P03: batch,
  P04: file,
  P05: del,
  P06: groups,
  P07: template,
};
export const laterPages = [
  'P08 安全措施办理区',
  'P09 新增措施弹窗',
  'P10 单签弹窗',
  'P11 批签清单',
  'P12 作业票详情',
  'P13 审计记录',
  'P14 打印票面',
];
