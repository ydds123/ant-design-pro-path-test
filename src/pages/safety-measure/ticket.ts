import { signatureType, textType } from './measure-edit/fieldRows';
import { blankValues, filledContent, storeBlanks } from './measureContent';
import { implementer, maker, people, unit } from './people';

export { alternate, implementer, maker, unit } from './people';

import { baseRows, loadDemo, type Measure, saveDemo } from './shared';

export const ticketNumber = 'DEMO-HOT-02';
const permitType = '动火作业';
const permitLevel = '二级';
export interface TicketMeasure
  extends Pick<
    Measure,
    'id' | 'group' | 'text' | 'signers' | 'signerNames' | 'fields'
  > {
  ticketType?: string;
  level?: string;
  fieldOrder?: string[];
  blank: string;
  extraBlanks?: string[];
  applicability: '' | '涉及' | '不涉及';
}
export interface AuditEntry {
  id: string;
  measureId: string;
  text: string;
  item: number;
  name: string;
  roles: string[];
  unit: string;
  time: string;
  action: string;
  operation: string;
  valid: boolean;
  reason: string;
}
export interface Ticket {
  measures: TicketMeasure[];
  locked: boolean;
  audit: AuditEntry[];
  hiddenGroups?: string[];
  ticketType: string;
  level: string;
}
type Preset = 'empty' | 'ready' | 'partial' | 'complete' | 'locked' | 'voided';
export const validSignature = (t: Ticket, id: string, item: number) =>
  t.audit.find(
    (e) =>
      e.measureId === id && e.item === item && e.action === '签署' && e.valid,
  );
export function measureText(m: TicketMeasure) {
  return filledContent(m, false);
}
export function preparedText(m: TicketMeasure) {
  return filledContent(m, true);
}
export function snapshotFields(fields: Measure['fields']) {
  return fields?.map((field) =>
    field.type === textType
      ? { ...field, editable: false, required: false }
      : { ...field },
  );
}
export function displayFields(m: TicketMeasure) {
  const order = m.fieldOrder ?? [
    ...m.signers.map(() => signatureType),
    ...(m.fields ?? []).map((f) => f.type),
  ];
  let item = 0,
    value = 0;
  return order.map((type) =>
    type === signatureType
      ? { kind: 'sign' as const, index: item++ }
      : { kind: 'value' as const, index: value++ },
  );
}
export function requiredFieldsFilled(m: TicketMeasure) {
  return (m.fields ?? []).every(
    (field) => !field.required || field.value.trim().length > 0,
  );
}
export function statusOf(
  t: Ticket,
  { saved = t, readable = true }: { saved?: Ticket; readable?: boolean } = {},
) {
  if (t.locked) return '已锁定';
  const visible = t.measures.filter((m) => !t.hiddenGroups?.includes(m.group));
  if (
    readable &&
    t.measures.length &&
    visible.every(
      (m) =>
        m.applicability === '不涉及' ||
        (m.applicability === '涉及' &&
          requiredFieldsFilled(m) &&
          m.signers.length > 0 &&
          m.signers.every((_, i) => validSignature(t, m.id, i))),
    )
  )
    return '已完成';
  // Unsaved edits can preview a revocation; only saved signatures determine progress.
  return visible.some((m) =>
    m.signers.some((_, i) => validSignature(saved, m.id, i)),
  )
    ? '确认中'
    : '待确认';
}
// Advance the fictional ticket clock for each operation. All items in a batch share its timestamp.
export function matchesPerson(role: string, name: string) {
  const person = people.find((p) => p.name === name);
  return (
    !!person &&
    (role === '不限角色' ||
      (role === '监护人' ? name === maker : person.roles.includes(role)))
  );
}
function auditEntry(
  t: Ticket,
  m: TicketMeasure,
  item: number,
  name: string,
  action: string,
  reason: string,
  operation: string,
  time: string,
): AuditEntry {
  return {
    id: `E-${t.audit.length + 1}`,
    measureId: m.id,
    text: measureText(m),
    item,
    name,
    unit,
    roles:
      item < 0
        ? []
        : (m.signers[item] || []).filter(
            (role) => role !== '不限角色' && matchesPerson(role, name),
          ),
    time,
    operation,
    action,
    valid: true,
    reason,
  };
}
function nextTime(t: Ticket) {
  const last = t.audit.at(-1)?.time;
  return new Date(
    (last ? Date.parse(last) : new Date(2026, 10, 28, 10, 15).getTime()) +
      180000,
  ).toISOString();
}
export function stampSignatures(
  t: Ticket,
  items: { id: string; item: number }[],
  name: string,
): Ticket {
  if (t.locked || !items.length) return t;
  const seen = new Set<string>();
  for (const { id, item } of items) {
    const m = t.measures.find((r) => r.id === id);
    if (
      !m ||
      m.applicability !== '涉及' ||
      !requiredFieldsFilled(m) ||
      t.hiddenGroups?.includes(m.group) ||
      !m.signers[item]?.some((role) => matchesPerson(role, name)) ||
      validSignature(t, id, item) ||
      seen.has(`${id}:${item}`)
    )
      return t;
    seen.add(`${id}:${item}`);
  }
  const result = structuredClone(t);
  const operation = `SIGN-${result.audit.length + 1}`;
  const time = nextTime(result);
  for (const { id, item } of items) {
    const m = result.measures.find((row) => row.id === id);
    if (!m) continue;
    const values = blankValues(m);
    if (values.some((value) => !value.trim())) {
      Object.assign(
        m,
        storeBlanks(values.map((value) => (value.trim() ? value : '/'))),
      );
    }
    result.audit.push(
      auditEntry(result, m, item, name, '签署', '', operation, time),
    );
  }
  return result;
}
export function changeMeasure(t: Ticket, updated: TicketMeasure): Ticket {
  const original = t.measures.find((row) => row.id === updated.id);
  if (
    t.locked ||
    !original ||
    JSON.stringify(original) === JSON.stringify(updated)
  )
    return t;
  const invalidates =
    original.text !== updated.text ||
    JSON.stringify(blankValues(original)) !==
      JSON.stringify(blankValues(updated)) ||
    original.applicability !== updated.applicability ||
    JSON.stringify(original.fields) !== JSON.stringify(updated.fields);
  const result = structuredClone(t);
  const time = nextTime(result);
  const operation = `EDIT-${result.audit.length + 1}`;
  result.measures = result.measures.map((row) =>
    row.id === updated.id ? structuredClone(updated) : row,
  );
  result.audit.push(
    auditEntry(
      result,
      updated,
      -1,
      maker,
      '修改',
      `${measureText(original)}（${original.applicability || '未选'}） → ${measureText(updated)}（${updated.applicability || '未选'}）`,
      operation,
      time,
    ),
  );
  if (invalidates)
    for (const e of [...result.audit]) {
      if (e.measureId !== updated.id || !e.valid || e.action !== '签署')
        continue;
      e.valid = false;
      e.reason = '措施内容或适用性已修改';
      const invalid = auditEntry(
        result,
        updated,
        e.item,
        maker,
        '作废',
        e.reason,
        operation,
        time,
      );
      result.audit.push({ ...invalid, valid: false });
    }
  return result;
}
export function addMeasure(t: Ticket, m: TicketMeasure): Ticket {
  if (t.locked || t.measures.some((r) => r.id === m.id)) return t;
  const result = structuredClone(t);
  const lastInGroup = result.measures.findLastIndex((r) => r.group === m.group);
  result.measures.splice(
    lastInGroup < 0 ? result.measures.length : lastInGroup + 1,
    0,
    structuredClone(m),
  );
  result.audit.push(
    auditEntry(
      result,
      m,
      -1,
      maker,
      '新增',
      '',
      `ADD-${result.audit.length + 1}`,
      nextTime(result),
    ),
  );
  return result;
}
export function demoTicket(preset: Preset): Ticket {
  // This two-measure fixture is the permit as created at the start of the example.
  let t: Ticket = {
    locked: false,
    ticketType: permitType,
    level: permitLevel,
    audit: [],
    measures: baseRows.map((m) => ({
      id: m.id,
      group: m.group,
      text: m.text,
      signers: structuredClone(m.signers),
      signerNames: structuredClone(m.signerNames),
      blank: '',
      applicability: preset === 'empty' ? '' : '涉及',
    })),
  };
  if (
    preset === 'partial' ||
    preset === 'complete' ||
    preset === 'locked' ||
    preset === 'voided'
  ) {
    t.measures[1].blank = '2';
    t = stampSignatures(
      t,
      t.measures.map((m) => ({ id: m.id, item: 0 })),
      maker,
    );
    if (preset !== 'partial')
      t = stampSignatures(
        t,
        t.measures.map((m) => ({ id: m.id, item: 1 })),
        implementer,
      );
    if (preset === 'voided')
      t = changeMeasure(t, { ...t.measures[1], blank: '3' });
    t.locked = preset === 'locked';
  }
  return t;
}
export function writeTicket(t: Ticket) {
  saveDemo('runtime-ticket', t);
}
export function readTicket(): Ticket {
  const saved = loadDemo<Ticket | null>('runtime-ticket', null);
  if (saved)
    return {
      ...saved,
      ticketType: saved.ticketType ?? permitType,
      level: saved.level ?? permitLevel,
    };
  const configurations = loadDemo<Measure[]>('rows:primary', baseRows);
  const t: Ticket = {
    locked: false,
    audit: [],
    ticketType: permitType,
    level: permitLevel,
    hiddenGroups: loadDemo<string[]>('node-groups:hot:handling', []),
    measures: configurations
      .filter(
        (row) => row.ticket === permitType && row.levels.includes(permitLevel),
      )
      .map((row) => ({
        id: row.id,
        group: row.group || '未分组',
        text: row.text,
        signers: structuredClone(row.signers),
        signerNames: structuredClone(row.signerNames),
        fieldOrder: row.configFields?.map((f) => f.type),
        fields: snapshotFields(row.fields),
        blank: '',
        applicability: '',
      })),
  };
  writeTicket(t);
  return t;
}
export function timeLabel(iso: string, print = false) {
  const d = new Date(iso);
  const pad = (v: number) => String(v).padStart(2, '0');
  const y = d.getFullYear(),
    m = pad(d.getMonth() + 1),
    day = pad(d.getDate()),
    h = pad(d.getHours()),
    min = pad(d.getMinutes());
  return print
    ? `${y}年${m}月${day}日${h}时${min}分`
    : `${y}-${m}-${day} ${h}:${min}`;
}
