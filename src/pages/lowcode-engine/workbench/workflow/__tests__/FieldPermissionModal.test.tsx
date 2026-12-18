import { fireEvent, render, screen, within } from '@testing-library/react';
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
  createdAt: '2026-12-17 09:00:00',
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

describe('表单内容弹窗「隐藏选项」（契约 v2.2）', () => {
  it('全部勾选隐藏时确定按钮禁用并说明原因；只勾一项可以确定', async () => {
    const field = selectField();
    const onChange = jest.fn();
    render(
      <FieldPermissionModal
        open
        form={formOf(field)}
        permissions={PERMS}
        categoryFieldId={null}
        nodeName="排查节点"
        onCancel={jest.fn()}
        onChange={onChange}
      />,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: '隐藏选项：隐患等级' }),
    );
    const dialog = (await screen.findByText('隐藏选项 · 隐患等级')).closest(
      '.ant-modal',
    ) as HTMLElement | null;
    if (!dialog) {
      throw new Error('缺少隐藏选项弹窗');
    }
    const boxes = within(dialog).getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    const ok = within(dialog).getByRole('button', {
      name: buttonName('确定'),
    }) as HTMLButtonElement;

    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(
      await screen.findByText('不能隐藏全部选项，至少保留一个可选选项'),
    ).toBeTruthy();
    expect(ok.disabled).toBe(true);

    // 取消一项后恢复可用，确定后写回权限
    fireEvent.click(boxes[1]);
    await screen.findByText('一般隐患');
    expect(ok.disabled).toBe(false);
    fireEvent.click(ok);
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls.at(-1)?.[0] as NodeFieldPermission[];
    expect(next[0].hiddenOptionIds).toEqual(['co-a']);
  });

  it('未勾选可编辑时隐藏选项入口不可用', async () => {
    const field = selectField();
    render(
      <FieldPermissionModal
        open
        form={formOf(field)}
        permissions={[
          {
            ...PERMS[0],
            editable: false,
          },
        ]}
        categoryFieldId={null}
        nodeName="排查节点"
        onCancel={jest.fn()}
        onChange={jest.fn()}
      />,
    );
    const entry = await screen.findByRole('button', {
      name: '隐藏选项：隐患等级',
    });
    expect((entry as HTMLButtonElement).disabled).toBe(true);
  });
});
