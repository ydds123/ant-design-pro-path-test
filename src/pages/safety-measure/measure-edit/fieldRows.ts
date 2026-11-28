import type { Measure } from '../shared';
import { availableRoles, unlimited } from './data';

export const signatureType = '人员签字';
export const textType = '单行文本';
export const fieldTypes = [signatureType, textType];

export interface ConfigField {
  id: string;
  name: string;
  type: string;
  value: string;
  editable: boolean;
  required: boolean;
  roles: string[];
}

export function newField(type = signatureType): ConfigField {
  return {
    id: crypto.randomUUID(),
    name: '',
    type,
    value: '',
    editable: type !== textType,
    required: type === signatureType,
    roles: [],
  };
}

export function fallbackName(roles: string[]) {
  if (roles.includes(unlimited)) return '签字人';
  return roles.join('/') || '签字人';
}

function normalizeField(field: ConfigField): ConfigField {
  return field.type === textType
    ? { ...field, editable: false, required: false, roles: [] }
    : field;
}

export function toConfigRows(row: Measure): ConfigField[] {
  if (row.configFields)
    return structuredClone(row.configFields).map(normalizeField);
  return [
    ...row.signers.map((roles, i) => ({
      id: `${row.id}:sign:${i}`,
      name: row.signerNames?.[i] || fallbackName(roles),
      type: signatureType,
      value: '',
      editable: true,
      required: true,
      roles: [...roles],
    })),
    ...(row.fields ?? []).map((field, i) =>
      normalizeField({
        ...field,
        id: `${row.id}:field:${i}`,
        editable: field.editable ?? true,
        required: field.required ?? false,
        roles: [],
      }),
    ),
  ];
}

export function withConfigRows(row: Measure, rows: ConfigField[]): Measure {
  const fields = rows.map(normalizeField);
  const signers = fields.filter((f) => f.type === signatureType);
  return {
    ...row,
    configFields: structuredClone(fields),
    signers: signers.map((f) => [...f.roles]),
    signerNames: signers.map((f) => f.name),
    fields: fields
      .filter((f) => f.type !== signatureType)
      .map(({ name, type, value, editable, required }) => ({
        name,
        type,
        value,
        editable,
        required,
      })),
  };
}

export function signerSummary(row: Pick<Measure, 'signers' | 'signerNames'>) {
  return row.signers
    .map(
      (roles, i) =>
        `${row.signerNames?.[i] || fallbackName(roles)}（${roles.join('/') || '未选择'}）`,
    )
    .join('；');
}

export function invalidFieldRows(
  fields: ConfigField[],
  options?: { batch?: boolean },
) {
  if (
    !fields.length ||
    (!options?.batch && !fields.some((f) => f.type === signatureType))
  )
    return true;
  return fields.some((f) => {
    if (!f.name.trim() || !fieldTypes.includes(f.type)) return true;
    if (f.type !== signatureType) return false;
    if (!f.required || !f.roles.length) return true;
    return f.roles.includes(unlimited)
      ? f.roles.length !== 1
      : f.roles.some((role) => !availableRoles.includes(role));
  });
}
