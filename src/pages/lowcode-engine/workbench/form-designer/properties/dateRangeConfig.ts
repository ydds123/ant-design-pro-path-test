import { dateBoundText } from '../../../engine/rules/dateCompare';
import { dateRefCandidates } from '../../../engine/rules/fieldProps';
import type {
  DateBound,
  DateTimeField,
  FormConfig,
  ID,
} from '../../../engine/types';

/** 「超出范围提示」留空时占位显示的自动文案。 */
export function autoRangeMessage(
  field: DateTimeField,
  form: FormConfig,
): string {
  const parts: string[] = [];
  if (field.range.min) {
    parts.push(`不能早于${dateBoundText(field.range.min, form)}`);
  }
  if (field.range.max) {
    parts.push(`不能晚于${dateBoundText(field.range.max, form)}`);
  }
  if (parts.length === 0) {
    return '请输入超出范围提示';
  }
  return `${field.name}${parts.join('，')}`;
}

/** 该边界引用的参照字段是否已不可用。 */
export function isBoundReferenceInvalid(
  field: DateTimeField,
  form: FormConfig,
  bound: DateBound | null,
): boolean {
  if (!bound || bound.kind !== 'field') {
    return false;
  }
  return !dateRefCandidates(form, field.id).some(
    (candidate) => candidate.id === bound.fieldId,
  );
}

export interface BoundReferenceOption {
  value: ID;
  label: string;
  disabled?: boolean;
}

/** 参照字段下拉：可用字段 + 当前失效引用（仍展示，便于用户重选）。 */
export function boundReferenceOptions(
  field: DateTimeField,
  form: FormConfig,
  bound: DateBound | null,
): BoundReferenceOption[] {
  const options: BoundReferenceOption[] = dateRefCandidates(form, field.id).map(
    (candidate) => ({ value: candidate.id, label: candidate.name }),
  );
  if (
    bound?.kind === 'field' &&
    !options.some((option) => option.value === bound.fieldId)
  ) {
    const missingName = form.fields[bound.fieldId]?.name;
    options.push({
      value: bound.fieldId,
      label: missingName ? `${missingName}（已不可用）` : '已删除字段',
      disabled: true,
    });
  }
  return options;
}

/** 超出范围提示的错误/提醒（参照字段失效时）。 */
export function rangeWarning(
  field: DateTimeField,
  form: FormConfig,
): string | undefined {
  const invalid = [field.range.min, field.range.max].some((bound) =>
    isBoundReferenceInvalid(field, form, bound),
  );
  return invalid
    ? '参考日期字段已不可用，请重选参考字段或修改取值范围'
    : undefined;
}
