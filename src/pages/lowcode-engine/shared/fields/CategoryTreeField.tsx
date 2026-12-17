import { TreeSelect } from 'antd';
import { formatFieldValue } from '../../engine/rules/fieldDisplay';
import { isOptionRefArray } from '../../engine/rules/formValues';
import type { CategoryNode, ID, OptionRef } from '../../engine/types';
import type { FieldEditProps, FieldViewProps } from './registry';

interface TreeOption {
  value: string;
  title: string;
  children?: TreeOption[];
}

function buildTree(nodes: CategoryNode[]): TreeOption[] {
  const children = new Map<ID | null, CategoryNode[]>();
  for (const node of nodes) {
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const build = (parentId: ID | null): TreeOption[] =>
    (children.get(parentId) ?? [])
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((node) => {
        const next = build(node.id);
        return {
          value: node.id,
          title: node.label,
          children: next.length > 0 ? next : undefined,
        };
      });
  return build(null);
}

function isLabeledValue(
  item: unknown,
): item is { value: unknown; label?: unknown } {
  return typeof item === 'object' && item !== null && 'value' in item;
}

function toRefs(next: unknown, fieldId: ID): OptionRef[] {
  if (!isLabeledValue(next)) {
    return [];
  }
  const value = String(next.value);
  return [
    {
      sourceId: fieldId,
      id: value,
      label: typeof next.label === 'string' ? next.label : value,
    },
  ];
}

/** 分类树：固定单选，选项由配置人员自定义新增（PRD 3.3）。 */
export default function CategoryTreeField({
  field,
  value,
  onChange,
  error,
  disabled,
  controlId,
  describedBy,
  invalid,
}: FieldEditProps) {
  if (field.type !== 'categoryTree') {
    return null;
  }
  const refs = isOptionRefArray(value) ? value : [];
  const current = refs[0];
  return (
    <TreeSelect
      id={controlId}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : undefined}
      aria-required={field.required || undefined}
      style={{ width: '100%' }}
      placeholder={`请选择${field.name}`}
      treeData={buildTree(field.nodes)}
      treeDefaultExpandAll
      showSearch={{ treeNodeFilterProp: 'title' }}
      labelInValue
      value={current ? { value: current.id, label: current.label } : undefined}
      disabled={disabled}
      status={error ? 'error' : undefined}
      notFoundContent="暂无可选项"
      onChange={(next) => onChange(toRefs(next, field.id))}
    />
  );
}

export function CategoryTreeFieldView({ field, value, ctx }: FieldViewProps) {
  if (field.type !== 'categoryTree') {
    return null;
  }
  return <span>{formatFieldValue(field, value, ctx)}</span>;
}
