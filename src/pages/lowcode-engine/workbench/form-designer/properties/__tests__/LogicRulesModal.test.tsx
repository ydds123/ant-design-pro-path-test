import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { FormConfig, SelectField } from '../../../../engine/types';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
type LogicRulesModalComponent = typeof import('../LogicRulesModal').default;
type EmptyCtx = typeof import('../../../../engine/rules/selectSource');
let LogicRulesModal: LogicRulesModalComponent;
let emptySelectSourceCtx: EmptyCtx['emptySelectSourceCtx'];

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  LogicRulesModal = jest.requireActual<{ default: LogicRulesModalComponent }>(
    '../LogicRulesModal',
  ).default;
  emptySelectSourceCtx = jest.requireActual<EmptyCtx>(
    '../../../../engine/rules/selectSource',
  ).emptySelectSourceCtx;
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
  createdAt: '2026-12-10 10:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function selectField(): SelectField {
  return {
    ...BASE,
    id: 'fld-level',
    type: 'select',
    name: '隐患等级',
    sourceType: 'custom',
    sourceId: null,
    customOptions: [
      { id: 'co-a', label: '一般隐患', order: 10, enabled: true },
      { id: 'co-b', label: '重大隐患', order: 20, enabled: true },
    ],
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

function formOf(field: SelectField): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-logic',
        name: '基本信息',
        fieldIds: [field.id],
      },
    ],
    fields: { [field.id]: field },
  };
}

describe('逻辑表单配置弹窗（契约 v1.2 第 3 节）', () => {
  it('没有规则时点确定提示「请至少添加一条逻辑规则」', async () => {
    const field = selectField();
    const onSave = jest.fn();
    render(
      <LogicRulesModal
        open
        field={field}
        form={formOf(field)}
        selectCtx={emptySelectSourceCtx()}
        onCancel={jest.fn()}
        onSave={onSave}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(await screen.findByText('请至少添加一条逻辑规则')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('新增规则后指选项与目标字段都为空时逐条提示', async () => {
    const field = selectField();
    render(
      <LogicRulesModal
        open
        field={field}
        form={formOf(field)}
        selectCtx={emptySelectSourceCtx()}
        onCancel={jest.fn()}
        onSave={jest.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /新增规则/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(
      await screen.findByText('第 1 条逻辑的"指定选项"不能为空'),
    ).toBeTruthy();
  });
});
