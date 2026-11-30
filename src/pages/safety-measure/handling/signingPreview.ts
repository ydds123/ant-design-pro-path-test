import type { BatchState } from '../batch-sign/data';
import { signText } from '../single-sign/data';
import {
  alternate,
  demoTicket,
  maker,
  stampSignatures,
  writeTicket,
} from '../ticket';
import { discardDrafts } from './data';
import { chooseColumn, noSignableItems, openSigning } from './signing';

export type SigningPreview = { page: 'P11'; scene: BatchState };

export function signingPreview({ scene }: SigningPreview) {
  const ticket = demoTicket(scene === '已完成只读' ? 'complete' : 'ready');
  discardDrafts();
  const [first, second] = ticket.measures;
  if (scene !== '无可签项' && scene !== '已完成只读') {
    ticket.measures.push({
      ...structuredClone(second),
      id: 'onsite',
      group: first.group,
      text: '核对作业区隔离标识',
    });
  }
  if (scene === '无可签项')
    ticket.measures.forEach((row) => {
      row.applicability = '不涉及';
    });
  let flow = openSigning(ticket, first.group, maker);
  if (scene !== '选择签字栏') {
    flow = chooseColumn(flow, flow.items[0]?.label || '制定人');
    if (scene === '全部取消') flow.keys = [];
    if (scene === '逐项取消') flow.keys = flow.keys.slice(0, 1);
  }
  let current = ticket;
  if (scene === '整批阻断后重建') {
    const changed = flow.items.at(-1);
    if (changed) {
      current = stampSignatures(ticket, [changed], alternate);
      flow = {
        ...chooseColumn(openSigning(current, first.group, maker), flow.label),
        problems: [`${changed.text}、${changed.label}（已签）`],
      };
    }
  }
  if (scene === '内容已变更') {
    const selected = flow.items[0];
    if (selected)
      flow.problems = [
        `${selected.text}、${selected.label}（${signText.changed}）`,
      ];
  }
  if (scene === '已保存回读失败')
    current = stampSignatures(current, flow.items, maker);
  const notices: Partial<Record<BatchState, string>> = {
    已完成只读: signText.locked,
    处理中: '处理中',
    读取失败: signText.read,
    结果未知: signText.unknown,
    已保存回读失败: signText.saved,
    内容已变更: signText.changed,
  };
  writeTicket(current);
  if (scene === '无可签项')
    return { ticket: current, flow: undefined, notice: noSignableItems };
  if (scene === '已完成只读')
    return { ticket: current, flow: undefined, notice: signText.locked };
  return { ticket: current, flow, notice: notices[scene] };
}
