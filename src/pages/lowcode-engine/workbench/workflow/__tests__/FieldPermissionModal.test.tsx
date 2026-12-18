import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type {
  FormConfig,
  NodeFieldPermission,
  SelectField,
} from '../../../engine/types';

const buttonName = (text: string) =>
  new RegExp(
    `^${text
      .split('')
      .map((char) => `${char}\\s*`)
      .join('')}$`,
  );

let FieldPermissionModal: typeof import('../FieldPermissionModal').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  FieldPermissionModal = jest.requireActual<{
    default: typeof FieldPermissionModal;
  }>('../FieldPermissionModal').default;
});

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-01 09:00:00',
  binding: {
    kind: 'column' as const,
    column: 'f_level',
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
        id: 'grp-basic',
        name: '基本信息',
        fieldIds: [field.id],
      },
    ],
    fields: { [field.id]: field },
  };
}

const PERMS: NodeFieldPermission[] = [
  {
    ref: { kind: 'field', fieldId: 'fld-level' },
    visible: true,
    editable: true,
    required: false,
  },
];

describe('表单内容弹窗（契约 v3.0：移除节点隐藏选项列）', () => {
  it('不再显示「隐藏选项」列与入口，只保留显示/编辑/必填三列', async () => {
    render(
      <FieldPermissionModal
        open
        form={formOf(selectField())}
        permissions={PERMS}
        categoryFieldId={null}
        nodeName="排查节点"
        onCancel={jest.fn()}
        onChange={jest.fn()}
      />,
    );
    await screen.findByText('隐患等级');
    expect(screen.queryByText('隐藏选项')).toBeNull();
    expect(
      screen.queryByRole('button', { name: '隐藏选项：隐患等级' }),
    ).toBeNull();
    expect(screen.getAllByText('显示').length).toBeGreaterThan(0);
    expect(screen.getAllByText('编辑').length).toBeGreaterThan(0);
    expect(screen.getAllByText('必填').length).toBeGreaterThan(0);
  });

  it('勾选必填联动显示与编辑，并写回不含 hiddenOptionIds 的权限', async () => {
    const onChange = jest.fn();
    render(
      <FieldPermissionModal
        open
        form={formOf(selectField())}
        permissions={PERMS}
        categoryFieldId={null}
        nodeName="排查节点"
        onCancel={jest.fn()}
        onChange={onChange}
      />,
    );
    const required = await screen.findByRole('checkbox', {
      name: '隐患等级 必填',
    });
    fireEvent.click(required);
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls.at(-1)?.[0] as NodeFieldPermission[];
    expect(next[0]).toEqual({
      ref: { kind: 'field', fieldId: 'fld-level' },
      visible: true,
      editable: true,
      required: true,
    });
    expect('hiddenOptionIds' in next[0]).toBe(false);
  });

  it('确定按钮关闭弹窗并调用 onConfirm', async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    render(
      <FieldPermissionModal
        open
        form={formOf(selectField())}
        permissions={PERMS}
        categoryFieldId={null}
        nodeName="排查节点"
        onCancel={onCancel}
        onChange={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(onConfirm).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });
});
