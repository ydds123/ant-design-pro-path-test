import { render } from '@testing-library/react';
import React from 'react';
import type { FormConfig, TextField } from '../../engine/types';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let FormRenderer: typeof import('../FormRenderer').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  FormRenderer = jest.requireActual<{
    default: typeof FormRenderer;
  }>('../FormRenderer').default;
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

const FORM: FormConfig = {
  canvas: [
    {
      kind: 'group',
      id: 'grp-1',
      name: '基本信息',
      fieldIds: ['fld-name'],
    },
  ],
  fields: {
    'fld-name': textField('fld-name', '巡检点名称'),
  },
};

const CTX = { users: [], depts: [], currentVersion: 1 };

function renderForm(options: {
  mode: 'create' | 'view';
  errors?: Record<string, string>;
}) {
  return render(
    <FormRenderer
      form={FORM}
      mode={options.mode}
      values={{}}
      record={null}
      optionSources={[]}
      ctx={CTX}
      errors={options.errors}
    />,
  );
}

describe('表单语义（R2-C R-15、R-14）', () => {
  it('字段名用 label 关联控件：htmlFor 指向控件 id，必填标 aria-required', () => {
    const { container } = renderForm({ mode: 'create' });
    const label = container.querySelector('label[for]');
    expect(label).not.toBeNull();
    expect(label?.textContent).toBe('巡检点名称');
    const control = container.querySelector(
      `#${(label as HTMLLabelElement).htmlFor}`,
    );
    expect(control?.tagName).toBe('INPUT');
    expect(control?.getAttribute('aria-required')).toBe('true');
  });

  it('校验失败时控件标 aria-invalid，并用 aria-describedby 关联错误说明', () => {
    const { container } = renderForm({
      mode: 'create',
      errors: { 'fld-name': '巡检点名称不能为空' },
    });
    const control = container.querySelector('input');
    expect(control?.getAttribute('aria-invalid')).toBe('true');
    const describedBy = control?.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const error = container.querySelector(`#${describedBy}`);
    expect(error?.textContent).toBe('巡检点名称不能为空');
    expect(error?.getAttribute('role')).toBe('alert');
  });

  it('查看模式下字段名用次要色，与值形成层级', () => {
    const { container } = renderForm({ mode: 'view' });
    const label = Array.from(container.querySelectorAll('span')).find(
      (item) => item.textContent === '巡检点名称',
    );
    expect(label?.style.color).toContain('0.45');
    expect(container.querySelector('label[for]')).toBeNull();
  });
});
