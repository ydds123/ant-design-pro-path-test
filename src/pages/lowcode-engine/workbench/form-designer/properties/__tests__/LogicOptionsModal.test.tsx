import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { FormConfig, SelectField } from '../../../../engine/types';

type ModalComponent = typeof import('../LogicOptionsModal').default;
let LogicOptionsModal: ModalComponent;
let emptySelectSourceCtx: typeof import('../../../../engine/rules/selectSource').emptySelectSourceCtx;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  LogicOptionsModal = jest.requireActual<{ default: ModalComponent }>(
    '../LogicOptionsModal',
  ).default;
  emptySelectSourceCtx = jest.requireActual<
    typeof import('../../../../engine/rules/selectSource')
  >('../../../../engine/rules/selectSource').emptySelectSourceCtx;
});

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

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

function customSelect(
  id: string,
  name: string,
  options: Array<{ id: string; label: string }>,
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: options.map((option, index) => ({
      ...option,
      order: (index + 1) * 10,
      enabled: true,
    })),
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function buildFixtures() {
  const opinion = customSelect('fld-opinion', '属地意见', [
    { id: 'co-none', label: '非隐患' },
    { id: 'co-valid', label: '隐患属实，整改有效' },
  ]);
  const handled = customSelect('fld-handled', '现场是否处理', [
    { id: 'co-handled-yes', label: '已处理' },
    { id: 'co-handled-no', label: '未处理' },
  ]);
  const form: FormConfig = {
    canvas: [
      {
        kind: 'group',
        id: 'grp-modal',
        name: '基本信息',
        fieldIds: [handled.id, opinion.id],
      },
    ],
    fields: { [handled.id]: handled, [opinion.id]: opinion },
  };
  return { opinion, handled, form };
}

describe('逻辑选项配置弹窗（契约 v3.0）', () => {
  it('显示说明文案，可为选项新增条件并保存为 optionRules', async () => {
    const { opinion, form } = buildFixtures();
    const onSave = jest.fn();
    render(
      <LogicOptionsModal
        open
        field={opinion}
        form={form}
        selectCtx={emptySelectSourceCtx()}
        onCancel={jest.fn()}
        onSave={onSave}
      />,
    );
    expect(
      screen.getByText('不满足条件时不提供该选项，已有的值照常显示'),
    ).toBeTruthy();

    // 选项顺序：非隐患（0）、隐患属实，整改有效（1）
    fireEvent.click(screen.getAllByRole('button', { name: /新增条件/ })[1]);
    const fieldSelect = await screen.findByRole('combobox', {
      name: '条件字段',
    });
    fireEvent.mouseDown(fieldSelect);
    fireEvent.click(await screen.findByText('现场是否处理'));

    const optionSelect = await screen.findByRole('combobox', {
      name: '条件选项',
    });
    fireEvent.mouseDown(optionSelect);
    fireEvent.click(await screen.findByText('已处理'));

    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0] as SelectField['optionRules'];
    expect(saved).toHaveLength(1);
    expect(saved[0].optionId).toBe('co-valid');
    expect(saved[0].conditions).toEqual([
      {
        fieldId: 'fld-handled',
        op: 'in',
        optionIds: ['co-handled-yes'],
      },
    ]);
  });

  it('可以删除已有条件，保存后规则清空', async () => {
    const { opinion, form } = buildFixtures();
    opinion.optionRules = [
      {
        id: 'or-1',
        optionId: 'co-valid',
        conditions: [
          {
            fieldId: 'fld-handled',
            op: 'in',
            optionIds: ['co-handled-yes'],
          },
        ],
      },
    ];
    const onSave = jest.fn();
    render(
      <LogicOptionsModal
        open
        field={opinion}
        form={form}
        selectCtx={emptySelectSourceCtx()}
        onCancel={jest.fn()}
        onSave={onSave}
      />,
    );
    expect(screen.getByText('隐患属实，整改有效')).toBeTruthy();
    expect(screen.getByText('已处理')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '删除条件' }));
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(onSave).toHaveBeenCalledWith([]);
  });

  it('条件缺少字段或选项时拦截保存并就地提示', async () => {
    const { opinion, form } = buildFixtures();
    const onSave = jest.fn();
    render(
      <LogicOptionsModal
        open
        field={opinion}
        form={form}
        selectCtx={emptySelectSourceCtx()}
        onCancel={jest.fn()}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /新增条件/ })[0]);
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(await screen.findByText(/请选择字段/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});
