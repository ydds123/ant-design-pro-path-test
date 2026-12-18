import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  ConfigSnapshot,
  DateTimeField,
  SelectField,
  TextField,
} from '../../types';
import {
  deleteFieldWithRefCleanup,
  fieldRefCleanupMessage,
  removeOptionRuleRefs,
} from '../fieldRefCleanup';
import { pendingDeleteImpacts } from '../publishPreview';

const NEW_FIELD = 'fld-h01-new';

function l4Snapshot(): ConfigSnapshot {
  const l4 = createSeedState().ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return deepClone(snapshot);
}

function newTextField(): TextField {
  return {
    id: NEW_FIELD,
    type: 'text',
    name: '新增被引用字段',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-17 09:00:00',
    binding: {
      kind: 'column',
      column: 'f_h01_new_1768000000000',
      columnStatus: 'ready',
    },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

describe('字段引用清理与发布影响清单（契约 v3.0）', () => {
  it('删除被日期范围与逻辑选项引用的字段：影响清单列出联动，引用被清理且 toast 计数', () => {
    const snapshot = l4Snapshot();
    const field = newTextField();
    snapshot.form.fields[field.id] = field;
    const group = snapshot.form.canvas.find((node) => node.kind === 'group');
    if (!group || group.kind !== 'group') {
      throw new Error('缺少分组');
    }
    group.fieldIds.push(field.id);

    const date = snapshot.form.fields['fld-l4-plan-date'] as DateTimeField;
    date.range = {
      min: null,
      max: {
        kind: 'field',
        fieldId: field.id,
        offset: { value: 1, unit: 'day' },
      },
    };
    const level = snapshot.form.fields['fld-l4-level'] as SelectField;
    level.optionRules = [
      {
        id: 'or-1',
        optionId: 'co-l4-major',
        conditions: [
          { fieldId: field.id, op: 'in', optionIds: ['co-l4-general'] },
          { fieldId: 'fld-l4-device', op: 'notIn', optionIds: [] },
        ],
      },
    ];

    expect(pendingDeleteImpacts(snapshot, field.id)).toContain('联动');

    const cleaned = deleteFieldWithRefCleanup(snapshot, field.id);
    const nextDate = cleaned.snapshot.form.fields[
      'fld-l4-plan-date'
    ] as DateTimeField;
    expect(nextDate.range.max).toBeNull();
    const nextLevel = cleaned.snapshot.form.fields[
      'fld-l4-level'
    ] as SelectField;
    expect(nextLevel.optionRules).toEqual([
      {
        id: 'or-1',
        optionId: 'co-l4-major',
        conditions: [{ fieldId: 'fld-l4-device', op: 'notIn', optionIds: [] }],
      },
    ]);
    expect(cleaned.summary.form).toBe(2);
    expect(fieldRefCleanupMessage('新增被引用字段', cleaned.summary)).toContain(
      '并同步清理 2 处引用：表单规则 2',
    );
  });

  it('删除自定义选项时清理逻辑选项规则中的引用', () => {
    const level: SelectField = {
      id: 'fld-level',
      type: 'select',
      name: '检修等级',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-17 09:00:00',
      binding: { kind: 'column', column: 'c', columnStatus: 'ready' },
      sourceType: 'custom',
      sourceId: null,
      customOptions: [
        { id: 'co-a', label: '一般', order: 10, enabled: true },
        { id: 'co-b', label: '重大', order: 20, enabled: true },
      ],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [
        {
          id: 'or-1',
          optionId: 'co-major',
          conditions: [
            { fieldId: 'fld-other', op: 'in', optionIds: ['co-a', 'co-b'] },
          ],
        },
        {
          id: 'or-2',
          optionId: 'co-b',
          conditions: [{ fieldId: 'fld-other', op: 'in', optionIds: ['co-a'] }],
        },
      ],
      valueDefault: { mode: 'manual', nodeId: null },
    };
    const removed = removeOptionRuleRefs(level, new Set(['co-b']));
    expect(removed).toBe(2);
    expect(level.optionRules).toEqual([
      {
        id: 'or-1',
        optionId: 'co-major',
        conditions: [{ fieldId: 'fld-other', op: 'in', optionIds: ['co-a'] }],
      },
    ]);
  });
});
