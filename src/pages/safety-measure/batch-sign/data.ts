import { inScope, itemName, sameContent, signText } from '../single-sign/data';
import {
  isLocked,
  preparedText,
  type Ticket,
  type TicketMeasure,
  validSignature,
} from '../ticket';

export const states = [
  '选择签字栏',
  '默认全选',
  '逐项取消',
  '全部取消',
  '无可签项',
  '整批阻断后重建',
  '内容已变更',
  '已完成只读',
  '读取失败',
  '处理中',
  '结果未知',
  '已保存回读失败',
] as const;
export type BatchState = (typeof states)[number];
export interface BatchItem {
  id: string;
  item: number;
  key: string;
  row: TicketMeasure;
  text: string;
  label: string;
}
export function signableItems(ticket: Ticket, person: string) {
  return ticket.measures.flatMap((row) =>
    row.signers.flatMap((_, item) =>
      inScope(ticket, row, item, person)
        ? [
            {
              id: row.id,
              item,
              key: `${row.id}/${item}`,
              row,
              text: preparedText(row),
              label: itemName(row, item),
            },
          ]
        : [],
    ),
  );
}

export function blockedItems(
  ticket: Ticket,
  selected: BatchItem[],
  person: string,
) {
  return selected.flatMap(({ row: before, id, item, label }) => {
    const row = ticket.measures.find((entry) => entry.id === id);
    let why = '';
    if (isLocked(ticket)) why = signText.locked;
    else if (
      !row ||
      ticket.hiddenGroups?.includes(row.group) ||
      ticket.hiddenMeasures?.includes(row.id)
    )
      return [signText.read];
    else if (row.group !== before.group || itemName(row, item) !== label)
      why = '签字栏已变更';
    else if (!sameContent(before, row)) why = signText.changed;
    else if (validSignature(ticket, id, item)) why = '已签';
    else if (!inScope(ticket, row, item, person)) why = '资格失效';
    return why ? [`${preparedText(row ?? before)}、${label}（${why}）`] : [];
  });
}
