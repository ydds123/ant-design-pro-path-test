import { Select, TreeSelect } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import { isOptionRefArray } from '../../engine/rules/formValues';
import { filterVisibleOptions } from '../../engine/rules/optionRules';
import {
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
  selectSourceKey,
} from '../../engine/rules/selectSource';
import type { ID, OptionItem, OptionRef } from '../../engine/types';
import type { FieldEditProps, FieldViewProps } from './registry';

interface TreeOption {
  value: string;
  title: string;
  disabled?: boolean;
  children?: TreeOption[];
}

interface LabeledValue {
  value: string;
  label: string;
}

function buildTree(items: OptionItem[]): TreeOption[] {
  const children = new Map<ID | null, OptionItem[]>();
  for (const item of items) {
    const list = children.get(item.parentId) ?? [];
    list.push(item);
    children.set(item.parentId, list);
  }
  const build = (parentId: ID | null): TreeOption[] =>
    (children.get(parentId) ?? [])
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((item) => {
        const nodes = build(item.id);
        return {
          value: item.id,
          title: item.label,
          disabled: !item.selectable,
          children: nodes.length > 0 ? nodes : undefined,
        };
      });
  return build(null);
}

function labeled(refs: OptionRef[]): LabeledValue[] {
  return refs.map((ref) => ({ value: ref.id, label: ref.label }));
}

function isLabeledValue(
  item: unknown,
): item is { value: unknown; label?: unknown } {
  return typeof item === 'object' && item !== null && 'value' in item;
}

/** TreeSelect / Select 的 labelInValue 回传统一转回 OptionRef[]。 */
function toRefs(next: unknown, sourceId: ID): OptionRef[] {
  const list = Array.isArray(next) ? next : next ? [next] : [];
  const refs: OptionRef[] = [];
  for (const item of list) {
    if (isLabeledValue(item)) {
      const value = String(item.value);
      refs.push({
        sourceId,
        id: value,
        label: typeof item.label === 'string' ? item.label : value,
      });
    } else if (typeof item === 'string') {
      refs.push({ sourceId, id: item, label: item });
    }
  }
  return refs;
}

/** 选择器：分级来源用 TreeSelect，平铺来源用 Select；选择方式在字段上配置。 */
export default function SelectField({
  field,
  value,
  onChange,
  error,
  optionSources,
  selectCtx,
  formValues,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'select') {
    return null;
  }
  const ctx: SelectSourceCtx = selectCtx ?? emptySelectSourceCtx(optionSources);
  const { items, hierarchical } = selectCandidates(field, ctx);
  const values = formValues as
    | Record<string, import('../../engine/types').FieldValue | undefined>
    | undefined;
  const visibleItems = values
    ? filterVisibleOptions(field, items, values)
    : items;
  const sourceKey = selectSourceKey(field) ?? '';
  const refs = isOptionRefArray(value) ? value : [];
  const multiple = field.selectMode === 'multiple';
  const common = {
    id: controlId,
    'aria-describedby': describedBy,
    'aria-invalid': invalid ? true : undefined,
    'aria-required': field.required || undefined,
    style: { width: '100%' },
    placeholder: `请选择${field.name}`,
    disabled,
    status: error ? ('error' as const) : undefined,
    notFoundContent: '暂无可选项',
  };
  if (hierarchical) {
    return (
      <TreeSelect
        {...common}
        treeData={buildTree(visibleItems)}
        treeDefaultExpandAll
        showSearch={{ treeNodeFilterProp: 'title' }}
        labelInValue
        multiple={multiple}
        value={multiple ? labeled(refs) : labeled(refs)[0]}
        onChange={(next) => onChange(toRefs(next, sourceKey))}
      />
    );
  }
  return (
    <Select
      {...common}
      options={visibleItems.map((item) => ({
        value: item.id,
        label: item.label,
      }))}
      showSearch={{ optionFilterProp: 'label' }}
      labelInValue
      {...(multiple ? { mode: 'multiple' as const } : {})}
      value={multiple ? labeled(refs) : labeled(refs)[0]}
      onChange={(next) => onChange(toRefs(next, sourceKey))}
    />
  );
}

export function SelectFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'select') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
