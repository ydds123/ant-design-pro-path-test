import {
  type ApplicabilityOption,
  applicabilityOptions,
  defaultSignerApplicability,
} from '../applicability';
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
  applicabilityOptions?: ApplicabilityOption[];
}

export function fieldApplicability(field: ConfigField) {
  return field.applicabilityOptions ?? defaultSignerApplicability(field.name);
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
    applicabilityOptions:
      type === signatureType ? defaultSignerApplicability() : undefined,
  };
}

export const defaultSignature = () => ({
  ...newField(),
  name: '确认人',
  roles: [unlimited],
  applicabilityOptions: defaultSignerApplicability('确认人'),
});

function normalizeField(field: ConfigField): ConfigField {
  if (field.type === textType) {
    return {
      ...field,
      editable: false,
      required: false,
      roles: [],
      applicabilityOptions: undefined,
    };
  }
  return { ...field, applicabilityOptions: [...fieldApplicability(field)] };
}

export function toConfigRows(row: Measure): ConfigField[] {
  if (row.configFields) {
    let signerIndex = 0;
    return row.configFields.map((field) => {
      if (field.type !== signatureType) return normalizeField(field);
      const projected = row.signerApplicabilities?.[signerIndex];
      signerIndex += 1;
      return normalizeField({
        ...field,
        roles: [...field.roles],
        applicabilityOptions: field.applicabilityOptions ?? projected,
      });
    });
  }
  return [
    ...row.signers.map((roles, i) =>
      normalizeField({
        id: `${row.id}:sign:${i}`,
        name: row.signerNames?.[i] ?? '',
        type: signatureType,
        value: '',
        editable: true,
        required: true,
        roles: [...roles],
        applicabilityOptions: row.signerApplicabilities?.[i],
      }),
    ),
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
    signerApplicabilities: signers.map((f) => [...fieldApplicability(f)]),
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
        `${row.signerNames?.[i] || '—'}（${roles.join('/') || '未选择'}）`,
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
    const associated = fieldApplicability(f);
    if (
      !f.required ||
      !f.roles.length ||
      !associated.length ||
      associated.some((option) => !applicabilityOptions.includes(option))
    )
      return true;
    return f.roles.includes(unlimited)
      ? f.roles.length !== 1
      : f.roles.some((role) => !availableRoles.includes(role));
  });
}
