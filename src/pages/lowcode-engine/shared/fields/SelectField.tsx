import { Select, TreeSelect } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import {
  isOptionRefArray,
  validOptionItems,
} from '../../engine/rules/formValues';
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

/** 选择器：分级来源用 TreeSelect，平铺来源用 Select；沿用来源的单选/多选与数量上限。 */
export default function SelectField({
  field,
  value,
  onChange,
  error,
  optionSources,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'select') {
    return null;
  }
  const sourceId = field.sourceId ?? '';
  const source = field.sourceId
    ? optionSources.find((item) => item.id === field.sourceId)
    : undefined;
  const items = source ? validOptionItems(source) : [];
  const refs = isOptionRefArray(value) ? value : [];
  const multiple = source?.selectMode === 'multiple';
  const maxCount = multiple ? source?.maxCount : undefined;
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
  if (source?.hierarchical) {
    return (
      <TreeSelect
        {...common}
        treeData={buildTree(items)}
        treeDefaultExpandAll
        showSearch={{ treeNodeFilterProp: 'title' }}
        labelInValue
        multiple={multiple}
        maxCount={multiple ? maxCount : undefined}
        value={multiple ? labeled(refs) : labeled(refs)[0]}
        onChange={(next) => onChange(toRefs(next, sourceId))}
      />
    );
  }
  return (
    <Select
      {...common}
      options={items.map((item) => ({ value: item.id, label: item.label }))}
      showSearch={{ optionFilterProp: 'label' }}
      labelInValue
      {...(multiple ? { mode: 'multiple' as const, maxCount } : {})}
      value={multiple ? labeled(refs) : labeled(refs)[0]}
      onChange={(next) => onChange(toRefs(next, sourceId))}
    />
  );
}

export function SelectFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'select') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
