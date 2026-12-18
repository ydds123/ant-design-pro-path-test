import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type {
  FieldConfig,
  FormConfig,
  NumberField,
  SelectField,
} from '../../../../engine/types';

let ConditionalDefaultsEditor: typeof import('../ConditionalDefaultsEditor').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ConditionalDefaultsEditor = jest.requireActual<{
    default: typeof ConditionalDefaultsEditor;
  }>('../ConditionalDefaultsEditor').default;
});

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-17 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function selectField(
  id: string,
  name: string,
  overrides: Partial<SelectField> = {},
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: [
      { id: `${id}-a`, label: '选项 A', order: 10, enabled: true },
      { id: `${id}-b`, label: '选项 B', order: 20, enabled: true },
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

function numberField(id: string, name: string): NumberField {
  return {
    ...BASE,
    id,
    type: 'number',
    name,
    intDigits: 10,
    unit: '',
    allowDecimal: false,
    allowNegative: true,
    defaultValue: null,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-cd',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

describe('条件默认编辑器（契约 v2.2 取值来源）', () => {
  it('换了目标字段后来源不再兼容时清空来源并就地提示', async () => {
    const owner = selectField('fld-owner', '整改方式', {
      conditionalDefaults: [
        {
          id: 'cdr-1',
          triggerOptionId: 'fld-owner-a',
          assignments: [
            {
              targetFieldId: 'fld-employee',
              source: { kind: 'currentUser' },
            },
          ],
        },
      ],
    });
    const employee = selectField('fld-employee', '人员选择器', {
      sourceType: 'employee',
    });
    const number = numberField('fld-number', '数量字段');
    const form = formOf([owner, employee, number]);

    render(
      <ConditionalDefaultsEditor
        field={owner}
        form={form}
        optionSources={[]}
        onUpdateField={jest.fn()}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /配\s*置/ }));
    const targetSelect = await screen.findByRole('combobox', {
      name: '目标字段',
    });
    fireEvent.mouseDown(targetSelect);
    fireEvent.click(await screen.findByText('数量字段'));

    expect(
      await screen.findByText('来源与新的目标字段不兼容，已清空来源'),
    ).toBeTruthy();
  });
});
