import { render } from '@testing-library/react';
import React from 'react';
import type { FormConfig, TextField } from '../../types';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let FormRenderer: typeof import('../../../shared/FormRenderer').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  FormRenderer = jest.requireActual<{
    default: typeof FormRenderer;
  }>('../../../shared/FormRenderer').default;
});

function textField(id: string, name: string): TextField {
  return {
    id,
    type: 'text',
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: true,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-01-01 00:00:00',
    binding: { kind: 'column', column: `f_${id}`, columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

const form: FormConfig = {
  canvas: [
    {
      kind: 'group',
      id: 'grp-1',
      name: '基本信息',
      fieldIds: ['fld-name', 'fld-area'],
    },
  ],
  fields: {
    'fld-name': textField('fld-name', '巡检点名称'),
    'fld-area': textField('fld-area', '所属区域'),
  },
};

const ctx = { users: [], depts: [], currentVersion: 1 };

function cols(container: HTMLElement): Element[] {
  return [...container.querySelectorAll('.ant-col')];
}

describe('FormRenderer 布局（PRD 3.3、4.2）', () => {
  it('layout="app" 时所有字段整行（span=24），忽略字段占比', () => {
    const { container } = render(
      <FormRenderer
        form={form}
        mode="create"
        values={{}}
        record={null}
        optionSources={[]}
        ctx={ctx}
        layout="app"
      />,
    );
    const found = cols(container);
    expect(found).toHaveLength(2);
    for (const col of found) {
      expect(col.className).toContain('ant-col-24');
    }
    expect(container.querySelectorAll('.ant-col-12')).toHaveLength(0);
  });

  it('默认 web 布局仍按字段占比排版', () => {
    const { container } = render(
      <FormRenderer
        form={form}
        mode="create"
        values={{}}
        record={null}
        optionSources={[]}
        ctx={ctx}
      />,
    );
    expect(cols(container)).toHaveLength(2);
    expect(container.querySelectorAll('.ant-col-12')).toHaveLength(2);
  });
});
