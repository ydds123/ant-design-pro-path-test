import type {
  ConditionalDefaultRule,
  ConfigSnapshot,
  FieldRef,
  ID,
  ListColumn,
  SystemField,
  ValueSource,
} from '../types';

/** 隐患治理「隐患登记」分组名与登记人相关字段名（自动同步与规则共用）。 */
export const HAZARD_REGISTER_GROUP = '隐患登记';
export const REGISTRANT_FIELD_NAME = '登记人姓名';
export const REGIST_TIME_FIELD_NAME = '登记时间';

export const SYSTEM_REGISTRANT_NAME = '登记人';
export const SYSTEM_REGIST_TIME_NAME = '登记时间';

interface SystemFields {
  createBy: SystemField;
  createTime: SystemField;
}

function refKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `field:${ref.fieldId}`;
}

/**
 * 把「隐患登记」的登记人/登记时间收敛到系统字段：
 * - 系统「创建人」改名为「登记人」、系统「创建时间」改名为「登记时间」；
 * - 删除自定义的「登记人姓名」「登记时间」；
 * - 把条件默认、逻辑表单、列表列、排序、分类来源、批量白名单里对旧字段的引用改为系统字段。
 *
 * 纯函数：直接改传入的 snapshot，返回是否有改动。系统字段不存在时由调用方先补建。
 */
export function syncHazardRegister(
  snapshot: ConfigSnapshot,
  systemFields: SystemFields,
): boolean {
  const { form } = snapshot;
  const group = form.canvas.find(
    (node) => node.kind === 'group' && node.name === HAZARD_REGISTER_GROUP,
  );
  if (!group || group.kind !== 'group') {
    return false;
  }

  let changed = false;
  const allFields = Object.values(form.fields);

  const renamed: Array<{ field: SystemField; name: string }> = [
    { field: systemFields.createBy, name: SYSTEM_REGISTRANT_NAME },
    { field: systemFields.createTime, name: SYSTEM_REGIST_TIME_NAME },
  ];
  for (const { field, name } of renamed) {
    if (field.name !== name) {
      field.name = name;
      changed = true;
    }
    if (field.removedFromCanvas) {
      field.removedFromCanvas = false;
      changed = true;
    }
    if (field.pendingDelete) {
      field.pendingDelete = false;
      changed = true;
    }
    if (!group.fieldIds.includes(field.id)) {
      group.fieldIds.push(field.id);
      changed = true;
    }
  }

  const customRegistrant = allFields.find(
    (field) => field.type === 'select' && field.name === REGISTRANT_FIELD_NAME,
  );
  const customRegistTime = allFields.find(
    (field) =>
      field.type === 'datetime' && field.name === REGIST_TIME_FIELD_NAME,
  );

  const replacements = new Map<ID, FieldRef>();
  const removedIds = new Set<ID>();
  if (customRegistrant) {
    replacements.set(customRegistrant.id, { kind: 'system', key: 'createBy' });
    removedIds.add(customRegistrant.id);
  }
  if (customRegistTime) {
    replacements.set(customRegistTime.id, {
      kind: 'system',
      key: 'createTime',
    });
    removedIds.add(customRegistTime.id);
  }
  for (const fieldId of removedIds) {
    delete form.fields[fieldId];
    changed = true;
  }
  if (removedIds.size > 0) {
    group.fieldIds = group.fieldIds.filter(
      (fieldId) => !removedIds.has(fieldId),
    );
  }

  const mapRef = (ref: FieldRef): FieldRef => {
    if (ref.kind !== 'field' || !replacements.has(ref.fieldId)) {
      return ref;
    }
    changed = true;
    return replacements.get(ref.fieldId) as FieldRef;
  };
  const mapSource = (source: ValueSource): ValueSource => {
    if (source.kind !== 'field') {
      return source;
    }
    const ref = mapRef(source.ref);
    return ref === source.ref ? source : { ...source, ref };
  };

  for (const field of Object.values(form.fields)) {
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }
    for (const rule of field.conditionalDefaults) {
      const nextAssignments: ConditionalDefaultRule['assignments'] = [];
      for (const assignment of rule.assignments) {
        if (removedIds.has(assignment.targetFieldId)) {
          changed = true;
          continue;
        }
        nextAssignments.push({
          ...assignment,
          source: mapSource(assignment.source),
        });
      }
      rule.assignments = nextAssignments;
    }
    for (const rule of field.logicRules ?? []) {
      const nextTargets = rule.targetFieldIds.filter(
        (fieldId) => !removedIds.has(fieldId),
      );
      if (nextTargets.length !== rule.targetFieldIds.length) {
        rule.targetFieldIds = nextTargets;
        changed = true;
      }
    }
  }

  const list = snapshot.list;
  const columns: ListColumn[] = [];
  const seen = new Set<string>();
  for (const column of list.columns) {
    const ref = mapRef(column.ref);
    const key = refKey(ref);
    if (seen.has(key)) {
      changed = true;
      continue;
    }
    seen.add(key);
    columns.push(ref === column.ref ? column : { ...column, ref });
  }
  list.columns = columns;
  list.defaultSort = {
    ...list.defaultSort,
    ref: mapRef(list.defaultSort.ref),
  };
  if (
    list.category &&
    list.category.fieldId !== null &&
    removedIds.has(list.category.fieldId)
  ) {
    list.category = null;
    changed = true;
  }
  for (const terminal of ['web', 'app'] as const) {
    const whitelist = list.batchWhitelist[terminal];
    const nextWhitelist = whitelist.filter(
      (fieldId) => !removedIds.has(fieldId),
    );
    if (nextWhitelist.length !== whitelist.length) {
      list.batchWhitelist[terminal] = nextWhitelist;
      changed = true;
    }
  }

  return changed;
}
