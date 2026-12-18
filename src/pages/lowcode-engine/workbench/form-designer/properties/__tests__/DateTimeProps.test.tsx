import { fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import type {
  ConfigSnapshot,
  DateTimeField,
  FormConfig,
} from '../../../../engine/types';

type DateTimePropsComponent = typeof import('../DateTimeProps').default;
let DateTimeProps: DateTimePropsComponent;
let WorkbenchProvider: typeof import('../../../WorkbenchContext').WorkbenchProvider;
let createSeedState: typeof import('../../../../engine/seed').createSeedState;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  DateTimeProps = jest.requireActual<{ default: DateTimePropsComponent }>(
    '../DateTimeProps',
  ).default;
  WorkbenchProvider = jest.requireActual<
    typeof import('../../../WorkbenchContext')
  >('../../../WorkbenchContext').WorkbenchProvider;
  createSeedState = jest.requireActual<
    typeof import('../../../../engine/seed')
  >('../../../../engine/seed').createSeedState;
});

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

function dateField(
  id: string,
  name: string,
  overrides: Partial<DateTimeField> = {},
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function approvalSnapshot(): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  if (!l4) {
    throw new Error('种子缺少 L4');
  }
  return l4.versions[0].snapshot;
}

function formOf(...fields: DateTimeField[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-date-props',
        name: '作业时间',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function renderProps(
  field: DateTimeField,
  form: FormConfig,
  onUpdateField: jest.Mock,
) {
  return render(
    <App>
      <WorkbenchProvider
        mode="edit"
        ledger={null}
        snapshot={approvalSnapshot()}
        draftRev={1}
        gotoTab={jest.fn()}
        onFirstSave={jest.fn()}
        onLedgerChange={jest.fn()}
        getCurrentTab={() => 'form'}
      >
        <DateTimeProps
          field={field}
          form={form}
          onUpdateField={onUpdateField}
        />
      </WorkbenchProvider>
    </App>,
  );
}

describe('日期范围编辑界面（DateTimeProps）', () => {
  it('展示最早/最晚边界与自动文案占位，并可通过界面编辑为参照字段 + 72 小时', async () => {
    const start = dateField('fld-start', '开始作业时间');
    const delay = dateField('fld-delay', '延期结束时间', {
      range: {
        min: { kind: 'now' },
        max: {
          kind: 'field',
          fieldId: 'fld-start',
          offset: { value: 72, unit: 'hour' },
        },
      },
    });
    const form = formOf(start, delay);
    const onUpdateField = jest.fn();
    renderProps(delay, form, onUpdateField);

    expect(screen.getByText('最早')).toBeTruthy();
    expect(screen.getByText('最晚')).toBeTruthy();
    const messageInput = screen.getByPlaceholderText(
      '延期结束时间不能早于当前时间，不能晚于开始作业时间后 72 小时',
    );
    expect(messageInput).toBeTruthy();
    // 涉及审批时默认值区显示取值方式
    expect(screen.getByText('取值方式')).toBeTruthy();
    // 参照字段与偏移已回显
    expect(screen.getByText('开始作业时间')).toBeTruthy();

    const maxRangeSelect = screen.getByRole('combobox', { name: '最晚范围' });
    fireEvent.mouseDown(maxRangeSelect);
    const noneOptions = await screen.findAllByText('不限');
    fireEvent.click(noneOptions[noneOptions.length - 1]);
    expect(onUpdateField).toHaveBeenCalledTimes(1);
    const [fieldId, mutator] = onUpdateField.mock.calls[0] as [
      string,
      (target: DateTimeField) => void,
    ];
    expect(fieldId).toBe('fld-delay');
    const next = { ...delay, range: { ...delay.range } };
    mutator(next);
    expect(next.range.max).toBeNull();
  });

  it('最早可改为当前时间，最晚选参照字段后带出默认偏移', async () => {
    const start = dateField('fld-start', '开始作业时间');
    const delay = dateField('fld-delay', '延期结束时间');
    const form = formOf(start, delay);
    const onUpdateField = jest.fn();
    renderProps(delay, form, onUpdateField);

    const minSelect = screen.getByRole('combobox', { name: '最早范围' });
    fireEvent.mouseDown(minSelect);
    const nowOptions = await screen.findAllByText('当前时间');
    fireEvent.click(nowOptions[nowOptions.length - 1]);
    const [, firstMutator] = onUpdateField.mock.calls[0] as [
      string,
      (target: DateTimeField) => void,
    ];
    const nextMin = { ...delay, range: { ...delay.range } };
    firstMutator(nextMin);
    expect(nextMin.range.min).toEqual({ kind: 'now' });

    const maxSelect = screen.getByRole('combobox', { name: '最晚范围' });
    fireEvent.mouseDown(maxSelect);
    const fieldKindOptions = await screen.findAllByText('参照字段');
    fireEvent.click(fieldKindOptions[fieldKindOptions.length - 1]);
    const [, secondMutator] = onUpdateField.mock.calls[1] as [
      string,
      (target: DateTimeField) => void,
    ];
    const nextMax = { ...delay, range: { ...delay.range } };
    secondMutator(nextMax);
    expect(nextMax.range.max).toEqual({
      kind: 'field',
      fieldId: 'fld-start',
      offset: { value: 0, unit: 'hour' },
    });
  });
});
