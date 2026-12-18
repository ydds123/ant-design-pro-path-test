import type { FieldValue, SelectField } from '../../types';
import {
  filterVisibleOptions,
  isOptionVisible,
  visibleOptionIdSet,
} from '../optionRules';

function selectField(overrides: Partial<SelectField> = {}): SelectField {
  return {
    id: 'fld-opinion',
    type: 'select',
    name: '属地意见',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-18 09:00:00',
    binding: { kind: 'column', column: 'c', columnStatus: 'ready' },
    sourceType: 'custom',
    sourceId: null,
    customOptions: [
      { id: 'co-a', label: '非隐患', order: 10, enabled: true },
      { id: 'co-b', label: '隐患属实', order: 20, enabled: true },
      { id: 'co-c', label: '隐患属实，整改有效', order: 30, enabled: true },
    ],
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

function selected(...ids: string[]): FieldValue {
  return ids.map((id) => ({ sourceId: 'custom:fld-handled', id, label: id }));
}

const ITEMS = [
  { id: 'co-a', label: '非隐患' },
  { id: 'co-b', label: '隐患属实' },
  { id: 'co-c', label: '隐患属实，整改有效' },
];

describe('逻辑选项（契约 v3.0）', () => {
  it('无规则时全部选项可见', () => {
    const field = selectField();
    expect(isOptionVisible(field, 'co-c', {})).toBe(true);
    expect(filterVisibleOptions(field, ITEMS, {})).toHaveLength(3);
  });

  it('in 等于任一：条件字段选中任一指定选项时选项可见，否则隐藏', () => {
    const field = selectField({
      optionRules: [
        {
          id: 'or-1',
          optionId: 'co-c',
          conditions: [
            {
              fieldId: 'fld-handled',
              op: 'in',
              optionIds: ['co-handled-yes'],
            },
          ],
        },
      ],
    });
    expect(isOptionVisible(field, 'co-c', {})).toBe(false);
    expect(
      isOptionVisible(field, 'co-c', { 'fld-handled': selected('co-other') }),
    ).toBe(false);
    expect(
      isOptionVisible(field, 'co-c', {
        'fld-handled': selected('co-handled-yes'),
      }),
    ).toBe(true);
    expect(
      visibleOptionIdSet(field, ITEMS, {
        'fld-handled': selected('co-handled-yes'),
      }),
    ).toEqual(new Set(['co-a', 'co-b', 'co-c']));
    expect(
      filterVisibleOptions(field, ITEMS, {
        'fld-handled': selected('co-no'),
      }).map((item) => item.id),
    ).toEqual(['co-a', 'co-b']);
  });

  it('notIn 不等于任一：条件字段未选中任一指定选项时可见', () => {
    const field = selectField({
      optionRules: [
        {
          id: 'or-1',
          optionId: 'co-b',
          conditions: [
            {
              fieldId: 'fld-handled',
              op: 'notIn',
              optionIds: ['co-handled-yes'],
            },
          ],
        },
      ],
    });
    expect(isOptionVisible(field, 'co-b', {})).toBe(true);
    expect(
      isOptionVisible(field, 'co-b', {
        'fld-handled': selected('co-handled-no'),
      }),
    ).toBe(true);
    expect(
      isOptionVisible(field, 'co-b', {
        'fld-handled': selected('co-handled-yes'),
      }),
    ).toBe(false);
  });

  it('多个条件之间是「且」', () => {
    const field = selectField({
      optionRules: [
        {
          id: 'or-1',
          optionId: 'co-c',
          conditions: [
            {
              fieldId: 'fld-handled',
              op: 'in',
              optionIds: ['co-handled-yes'],
            },
            { fieldId: 'fld-level', op: 'notIn', optionIds: ['co-major'] },
          ],
        },
      ],
    });
    expect(
      isOptionVisible(field, 'co-c', {
        'fld-handled': selected('co-handled-yes'),
        'fld-level': selected('co-general'),
      }),
    ).toBe(true);
    expect(
      isOptionVisible(field, 'co-c', {
        'fld-handled': selected('co-handled-yes'),
        'fld-level': selected('co-major'),
      }),
    ).toBe(false);
    expect(
      isOptionVisible(field, 'co-c', {
        'fld-handled': selected('co-handled-no'),
        'fld-level': selected('co-general'),
      }),
    ).toBe(false);
  });
});
