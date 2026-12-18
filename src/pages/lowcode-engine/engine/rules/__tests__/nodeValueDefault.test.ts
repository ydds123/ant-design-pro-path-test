import type {
  DateTimeField,
  FieldConfig,
  FieldValue,
  FormConfig,
  SelectField,
  TextField,
} from '../../types';
import {
  applyNodeValueDefaults,
  nodeValueServerWrites,
  resetNodeValueDefaultsForRemovedNodes,
  resolveNodeValueDefault,
  supportsNodeValueDefault,
} from '../nodeValueDefault';

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-18 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function selectField(
  id: string,
  name: string,
  sourceType: SelectField['sourceType'],
  overrides: Partial<SelectField> = {},
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType,
    sourceId: null,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function datetimeField(
  id: string,
  name: string,
  format: DateTimeField['format'],
  overrides: Partial<DateTimeField> = {},
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format,
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function textField(id: string, name: string): TextField {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-nvd',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

describe('字段节点取值（契约 v3.0）', () => {
  it('仅人员类选择器与日期字段支持节点取值', () => {
    expect(
      supportsNodeValueDefault(selectField('f1', '员工', 'employee')),
    ).toBe(true);
    expect(
      supportsNodeValueDefault(selectField('f2', '承包商', 'contractorPerson')),
    ).toBe(true);
    expect(
      supportsNodeValueDefault(selectField('f3', '混合人员', 'mixPerson')),
    ).toBe(true);
    expect(supportsNodeValueDefault(datetimeField('f4', '日期', 'date'))).toBe(
      true,
    );
    expect(supportsNodeValueDefault(selectField('f5', '部门', 'dept'))).toBe(
      false,
    );
    expect(
      supportsNodeValueDefault(
        selectField('f6', '自定义', 'custom', { sourceId: null }),
      ),
    ).toBe(false);
    expect(supportsNodeValueDefault(textField('f7', '文本'))).toBe(false);
  });

  it('人员取办理人，日期按格式取办理时间', () => {
    const person = selectField('f-person', '确认人员', 'employee', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    expect(
      resolveNodeValueDefault(
        person,
        { id: 'u-lisi', name: '李四' },
        '2026-12-18 10:20:30',
      ),
    ).toEqual([{ sourceId: 'employee', id: 'u-lisi', label: '李四' }]);
    expect(
      resolveNodeValueDefault(person, null, '2026-12-18 10:20:30'),
    ).toBeUndefined();

    const date = datetimeField('f-date', '登记时间', 'date', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    expect(resolveNodeValueDefault(date, null, '2026-12-18 10:20:30')).toBe(
      '2026-12-18',
    );
    const datetime = datetimeField('f-datetime', '审批时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    expect(resolveNodeValueDefault(datetime, null, '2026-12-18 10:20:30')).toBe(
      '2026-12-18 10:20:30',
    );
  });

  it('打开表单预填：只填本节点可编辑且为空的字段', () => {
    const person = selectField('f-person', '确认人员', 'employee', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const date = datetimeField('f-date', '确认时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const otherNode = datetimeField('f-other', '登记时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    const form = formOf([person, date, otherNode]);
    const initialValues: Record<string, FieldValue | undefined> = {
      'f-other': '2026-12-01 00:00:00',
    };
    const next = applyNodeValueDefaults({
      form,
      values: initialValues,
      nodeId: 'wf-dept',
      actor: { id: 'u-sunqi', name: '孙七' },
      time: '2026-12-18 10:20:30',
      editableFieldIds: ['f-person', 'f-date', 'f-other'],
    });
    expect(next['f-person']).toEqual([
      { sourceId: 'employee', id: 'u-sunqi', label: '孙七' },
    ]);
    expect(next['f-date']).toBe('2026-12-18 10:20:30');
    expect(next['f-other']).toBe('2026-12-01 00:00:00');

    // 已有值不覆盖；不可编辑字段不预填
    const kept = applyNodeValueDefaults({
      form,
      values: {
        'f-person': [{ sourceId: 'employee', id: 'u-lisi', label: '李四' }],
        'f-date': '2026-12-01 00:00:00',
      },
      nodeId: 'wf-dept',
      actor: { id: 'u-sunqi', name: '孙七' },
      time: '2026-12-18 10:20:30',
      editableFieldIds: ['f-person'],
    });
    expect(kept['f-person']).toEqual([
      { sourceId: 'employee', id: 'u-lisi', label: '李四' },
    ]);
    expect(kept['f-date']).toBe('2026-12-01 00:00:00');
  });

  it('服务端写入：只写本节点不可编辑或不可见的字段', () => {
    const person = selectField('f-person', '确认人员', 'employee', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const date = datetimeField('f-date', '确认时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const editableBound = datetimeField('f-editable', '验收时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const otherNode = datetimeField('f-other', '登记时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    const form = formOf([person, date, editableBound, otherNode]);
    const writes = nodeValueServerWrites({
      form,
      nodeId: 'wf-dept',
      actor: { id: 'u-sunqi', name: '孙七' },
      time: '2026-12-18 10:20:30',
      editableFieldIds: ['f-editable'],
    });
    expect(writes).toEqual({
      'f-person': [{ sourceId: 'employee', id: 'u-sunqi', label: '孙七' }],
      'f-date': '2026-12-18 10:20:30',
    });
  });

  it('节点删除后把指向已删除节点的节点取值置回 manual', () => {
    const person = selectField('f-person', '确认人员', 'employee', {
      valueDefault: { mode: 'node', nodeId: 'wf-dept' },
    });
    const date = datetimeField('f-date', '确认时间', 'datetime', {
      valueDefault: { mode: 'node', nodeId: 'wf-start' },
    });
    const form = formOf([person, date]);
    const reset = resetNodeValueDefaultsForRemovedNodes(
      form,
      new Set(['wf-start']),
    );
    expect(reset).toBe(1);
    expect(person.valueDefault).toEqual({ mode: 'manual', nodeId: null });
    expect(date.valueDefault).toEqual({ mode: 'node', nodeId: 'wf-start' });
  });
});
