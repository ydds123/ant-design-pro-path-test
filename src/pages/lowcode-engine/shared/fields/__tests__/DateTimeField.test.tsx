import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import type { DateTimeField as DateTimeFieldConfig } from '../../../engine/types';

type DateTimeFieldComponent = typeof import('../DateTimeField').default;
let DateTimeField: DateTimeFieldComponent;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  DateTimeField = jest.requireActual<{ default: DateTimeFieldComponent }>(
    '../DateTimeField',
  ).default;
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

function startField(): DateTimeFieldConfig {
  return {
    ...BASE,
    id: 'fld-start',
    type: 'datetime',
    name: '开始作业时间',
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function delayField(): DateTimeFieldConfig {
  return {
    ...BASE,
    id: 'fld-delay',
    type: 'datetime',
    name: '延期结束时间',
    format: 'datetime',
    range: {
      min: null,
      max: {
        kind: 'field',
        fieldId: 'fld-start',
        offset: { value: 72, unit: 'hour' },
      },
    },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

describe('DateTimeField 手输超限拦截', () => {
  it('手输超过 72 小时上限的值被拦截并显示提示文案', async () => {
    const onChange = jest.fn();
    render(
      <DateTimeField
        field={delayField()}
        value={null}
        onChange={onChange}
        optionSources={[]}
        formValues={{ 'fld-start': '2026-12-20 08:00:00' }}
        form={{
          canvas: [],
          fields: {
            'fld-start': startField(),
            'fld-delay': delayField(),
          },
        }}
      />,
    );
    const input = screen.getByPlaceholderText('请选择延期结束时间');
    fireEvent.change(input, { target: { value: '2026-12-23 08:01' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    fireEvent.blur(input);
    await waitFor(() => {
      expect(
        screen.getByText('延期结束时间不能晚于开始作业时间后 72 小时'),
      ).toBeTruthy();
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('正好 72 小时（08:00）的值可以通过', async () => {
    const onChange = jest.fn();
    render(
      <DateTimeField
        field={delayField()}
        value={null}
        onChange={onChange}
        optionSources={[]}
        formValues={{ 'fld-start': '2026-12-20 08:00:00' }}
        form={{
          canvas: [],
          fields: {
            'fld-start': startField(),
            'fld-delay': delayField(),
          },
        }}
      />,
    );
    const input = screen.getByPlaceholderText('请选择延期结束时间');
    fireEvent.change(input, { target: { value: '2026-12-23 08:00' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    fireEvent.blur(input);
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('2026-12-23 08:00:00');
    });
  });
});
