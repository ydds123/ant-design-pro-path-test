import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type {
  ConfigSnapshot,
  DateTimeField,
  SelectField,
} from '../../../../engine/types';

type EditorComponent = typeof import('../NodeValueDefaultEditor').default;
let NodeValueDefaultEditor: EditorComponent;
let createSeedState: typeof import('../../../../engine/seed').createSeedState;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  NodeValueDefaultEditor = jest.requireActual<{
    default: EditorComponent;
  }>('../NodeValueDefaultEditor').default;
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

function datetimeField(
  valueDefault: DateTimeField['valueDefault'],
): DateTimeField {
  return {
    ...BASE,
    id: 'fld-confirm-time',
    type: 'datetime',
    name: '确认时间',
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault,
  };
}

function employeeField(valueDefault: SelectField['valueDefault']): SelectField {
  return {
    ...BASE,
    id: 'fld-confirm-user',
    type: 'select',
    name: '确认人员',
    sourceType: 'employee',
    sourceId: null,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault,
  };
}

function snapshotOf(involveApproval: boolean): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  if (!l4) {
    throw new Error('种子缺少 L4');
  }
  return {
    ...l4.versions[0].snapshot,
    menu: { ...l4.versions[0].snapshot.menu, involveApproval },
  };
}

describe('节点取值配置界面', () => {
  it('涉及审批时显示取值方式与 InfoTip，可切换手动/节点取值', () => {
    const onUpdateField = jest.fn();
    const field = datetimeField({ mode: 'manual', nodeId: null });
    render(
      <NodeValueDefaultEditor
        field={field}
        snapshot={snapshotOf(true)}
        onUpdateField={onUpdateField}
      />,
    );
    expect(screen.getByText('取值方式')).toBeTruthy();
    expect(screen.getByRole('button', { name: '取值方式说明' })).toBeTruthy();
    const nodeRadio = screen.getByRole('radio', { name: '节点取值' });
    fireEvent.click(nodeRadio);
    expect(onUpdateField).toHaveBeenCalledTimes(1);
    const [fieldId, mutator] = onUpdateField.mock.calls[0] as [
      string,
      (target: DateTimeField) => void,
    ];
    expect(fieldId).toBe(field.id);
    const next = { ...field, valueDefault: { ...field.valueDefault } };
    mutator(next);
    expect(next.valueDefault).toEqual({ mode: 'node', nodeId: null });
  });

  it('绑定节点后显示「节点名称-节点类型」，节点被删除时给出提醒', () => {
    const snapshot = snapshotOf(true);
    const bound = employeeField({
      mode: 'node',
      nodeId: 'wf-l4-dept',
    });
    const { rerender } = render(
      <NodeValueDefaultEditor
        field={bound}
        snapshot={snapshot}
        onUpdateField={jest.fn()}
      />,
    );
    expect(screen.getByText('部门负责人审批-审批节点')).toBeTruthy();
    expect(
      screen.queryByText('节点取值引用的节点已删除，请重新选择'),
    ).toBeNull();

    rerender(
      <NodeValueDefaultEditor
        field={employeeField({ mode: 'node', nodeId: 'wf-l4-gone' })}
        snapshot={snapshot}
        onUpdateField={jest.fn()}
      />,
    );
    expect(
      screen.getByText(/节点取值引用的节点已删除，请重新选择/),
    ).toBeTruthy();
  });

  it('台账不涉及审批或字段不是人员/日期时不显示取值方式', () => {
    const { container, rerender } = render(
      <NodeValueDefaultEditor
        field={datetimeField({ mode: 'manual', nodeId: null })}
        snapshot={snapshotOf(false)}
        onUpdateField={jest.fn()}
      />,
    );
    expect(container.textContent).not.toContain('取值方式');

    const deptField = {
      ...employeeField({ mode: 'manual', nodeId: null }),
      sourceType: 'dept' as const,
    };
    rerender(
      <NodeValueDefaultEditor
        field={deptField}
        snapshot={snapshotOf(true)}
        onUpdateField={jest.fn()}
      />,
    );
    expect(container.textContent).not.toContain('取值方式');
  });
});
