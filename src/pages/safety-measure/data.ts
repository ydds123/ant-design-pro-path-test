import { states as sP13 } from './audit/data';
import { states as sP11 } from './batch-sign/data';
import { states as batch } from './batch-signers/data';
import { states as list } from './config-list/data';
import { states as del } from './delete-confirm/data';
import { states as groups } from './group-visibility/data';
import { states as sP08 } from './handling/data';
import { states as file } from './import/data';
import { states as sP09 } from './measure-add/data';
import { states as edit } from './measure-edit/data';
import type { PageId } from './navigation';
import { states as template } from './new-measure-template/data';
import { states as sP14 } from './print/data';
import { states as sP10 } from './single-sign/data';
import { states as sP12 } from './ticket-detail/data';

export const pageStates: Record<PageId, readonly string[]> = {
  P01: list,
  P02: edit,
  P03: batch,
  P04: file,
  P05: del,
  P06: groups,
  P07: template,
  P08: sP08,
  P09: sP09,
  P10: sP10,
  P11: sP11,
  P12: sP12,
  P13: sP13,
  P14: sP14,
};
