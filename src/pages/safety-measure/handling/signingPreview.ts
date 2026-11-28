import type { BatchState } from '../batch-sign/data';
import { type SingleState, signText } from '../single-sign/data';
import {
  alternate,
  demoTicket,
  maker,
  stampSignatures,
  writeTicket,
} from '../ticket';
import { discardDrafts } from './data';
import { chooseColumn, noSignableItems, openSigning } from './signing';

export type SigningPreview =
  | { page: 'P10'; scene: SingleState }
  | { page: 'P11'; scene: BatchState };
export function signingPreview(preview: SigningPreview) {
  const scene = preview.scene;
  const ticket = demoTicket(scene === '无可签项' ? 'complete' : 'ready');
  discardDrafts();
  const first = ticket.measures[0],
    second = ticket.measures[1];
  const batch = preview.page === 'P11';
  if (batch && scene !== '无可签项')
    ticket.measures.push({
      ...structuredClone(second),
      id: 'onsite',
      group: first.group,
      text: '核对作业区隔离标识',
    });
  if (scene === '仅监护人' || scene === '监护人不可用')
    first.signers[0] = ['监护人'];
  if (scene === '监护人混配') first.signers[0] = ['监护人', '制定人'];
  let flow = openSigning(
    ticket,
    first.group,
    maker,
    batch ? undefined : { id: first.id, item: 0 },
  );
  if (batch && scene !== '选择签字栏') {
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
  if (scene === '已锁定') current = { ...current, locked: true };
  if (scene === '已保存回读失败' || scene === '他人已签')
    current = stampSignatures(
      current,
      flow.items,
      scene === '他人已签' ? alternate : maker,
    );
  const notices: Partial<Record<SigningPreview['scene'], string>> = {
    暂无可签人员: signText.none,
    无匹配结果: signText.noMatch,
    角色全部失效: signText.noRoles,
    监护人不可用: signText.noGuardian,
    已锁定: signText.locked,
    处理中: '处理中',
    读取失败: signText.read,
    结果未知: signText.unknown,
    已保存回读失败: signText.saved,
    他人已签: '以下签字项无法提交，请核对：该项已签。',
    资格失效: '以下签字项无法提交，请核对：签字资格已失效。',
    内容已变更: signText.changed,
  };
  writeTicket(current);
  if (batch && scene === '无可签项') {
    return { ticket: current, flow: undefined, notice: noSignableItems };
  }
  return { ticket: current, flow, notice: notices[scene] };
}
