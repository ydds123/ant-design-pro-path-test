import {
  type BatchItem,
  blockedItems,
  signableItems,
} from '../batch-sign/data';
import { itemName, sameContent, signText } from '../single-sign/data';
import {
  activeSignerIndices,
  readTicket,
  stampSignatures,
  type Ticket,
  writeTicket,
} from '../ticket';
import { discardDrafts, draftConflict, workingTicket } from './data';

export interface Signing {
  mode: 'single' | 'batch';
  step: 'choose' | 'select' | 'identify';
  group: string;
  label: string;
  person: string;
  baseline: Ticket;
  items: BatchItem[];
  keys: string[];
  problems: string[];
  stale: string[];
}
export function openSigning(
  baseline: Ticket,
  group: string,
  person: string,
  single?: { id: string; item: number },
  resolving = false,
): Signing {
  const stale = resolving
    ? baseline.measures
        .filter((m) => draftConflict(baseline, [m.id]))
        .map((m) => m.id)
    : [];
  const view = workingTicket(
    baseline,
    baseline.measures.filter((m) => !stale.includes(m.id)).map((m) => m.id),
  );
  const items = signableItems(view, person).filter(
    (it) =>
      it.row.group === group &&
      (!single || (it.id === single.id && it.item === single.item)),
  );
  return {
    mode: single ? 'single' : 'batch',
    step: single ? 'identify' : 'choose',
    group,
    person,
    baseline,
    items,
    keys: single ? items.map((it) => it.key) : [],
    label: single ? (items[0]?.label ?? '') : '',
    problems: [],
    stale,
  };
}
export const noSignableItems = '当前没有可签项。';

export function availableColumns(flow: Signing): string[] {
  const eligible = new Set(flow.items.map((item) => item.label));
  const columns = new Set<string>();
  const view = workingTicket(
    flow.baseline,
    flow.baseline.measures
      .filter((measure) => !flow.stale.includes(measure.id))
      .map((measure) => measure.id),
  );
  for (const measure of view.measures) {
    if (measure.group !== flow.group) continue;
    for (const item of activeSignerIndices(measure)) {
      const name = itemName(measure, item);
      if (eligible.has(name)) columns.add(name);
    }
  }
  return [...columns];
}

export function chooseColumn(flow: Signing, label: string): Signing {
  return {
    ...flow,
    step: 'select',
    label,
    keys: flow.items.filter((it) => it.label === label).map((it) => it.key),
  };
}
export function finishSigning(flow: Signing): {
  ticket: Ticket;
  retry?: Signing;
} {
  const selected = flow.items.filter((it) => flow.keys.includes(it.key));
  const latest = readTicket();
  const view = workingTicket(
    latest,
    latest.measures.filter((m) => !flow.stale.includes(m.id)).map((m) => m.id),
  );
  const problems = blockedItems(view, selected, flow.person);
  for (const it of selected) {
    const before = flow.baseline.measures.find((m) => m.id === it.id),
      now = latest.measures.find((m) => m.id === it.id);
    if (
      before &&
      now &&
      (!sameContent(before, now) ||
        (!flow.stale.includes(it.id) && draftConflict(latest, [it.id])))
    )
      problems.push(`${it.text}、${it.label}（${signText.changed}）`);
  }
  if (!selected.length || problems.length) {
    const retry = openSigning(
      latest,
      flow.group,
      flow.person,
      flow.mode === 'single' ? selected[0] : undefined,
      true,
    );
    return {
      ticket: latest,
      retry: {
        ...(flow.mode === 'batch' ? chooseColumn(retry, flow.label) : retry),
        problems: [...new Set(problems)],
      },
    };
  }
  const ids = selected.map((it) => it.id);
  // Preserve unrelated edits; accept an explicitly rechecked version only on successful identification.
  const accepted = workingTicket(
    latest,
    ids.filter((id) => !flow.stale.includes(id)),
  );
  const next = stampSignatures(accepted, selected, flow.person);
  if (next === accepted)
    return { ticket: latest, retry: { ...flow, problems: [signText.read] } };
  writeTicket(next);
  discardDrafts(ids);
  return { ticket: next };
}
