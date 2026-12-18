import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import type {
  FieldConfig,
  FormConfig,
  ListConfig,
} from '../../../engine/types';
import BatchFieldsModal from '../BatchFieldsModal';
import ColumnsEditor from '../ColumnsEditor';
import PagingSortEditor from '../PagingSortEditor';

Object.assign(globalThis, { React });

function baseField(
  id: string,
  name: string,
  patch: Partial<FieldConfig> = {},
): FieldConfig {
  return {
    id,
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-18 09:00:00',
    binding: {
      kind: 'column',
      column: `f_${id}`,
      columnStatus: 'ready',
    },
    type: 'text',
    maxLength: 32,
    defaultValue: '',
    unique: false,
    ...patch,
  } as FieldConfig;
}

function buildForm(): FormConfig {
  const name = baseField('f-name', '设备名称');
  const photo = baseField('f-photo', '现场照片', {
    type: 'attachment',
    maxCount: 10,
    accept: ['JPG', 'PNG'],
    forcePhoto: false,
    displayImages: true,
  } as Partial<FieldConfig>);
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-basic',
        name: '基本信息',
        fieldIds: ['f-name', 'f-photo'],
      },
    ],
    fields: { 'f-name': name, 'f-photo': photo },
  };
}

function buildList(): ListConfig {
  return {
    columns: [
      {
        ref: { kind: 'field', fieldId: 'f-name' },
        width: 160,
        filterable: true,
        appStyle: 'title',
      },
      {
        ref: { kind: 'field', fieldId: 'f-photo' },
        width: 160,
        filterable: true,
        appStyle: 'hidden',
      },
    ],
    rowOpsWidth: 160,
    pageSize: 50,
    fixFirstColumn: true,
    defaultSort: {
      ref: { kind: 'system', key: 'updateTime' },
      order: 'desc',
    },
    toolbarOps: [
      { key: 'add', enabled: true },
      { key: 'batchEdit', enabled: true },
    ],
    rowOps: [
      { key: 'view', enabled: true },
      { key: 'edit', enabled: true },
      { key: 'delete', enabled: true },
    ],
    batchWhitelist: { web: [], app: [] },
    category: null,
  };
}

describe('UX6 列表配置', () => {
  it('列与显示固定有「操作」行：只能改宽度（80–400），不能删除和拖动排序', async () => {
    const form = buildForm();
    const list = buildList();
    const onChange = jest.fn();
    render(
      <ColumnsEditor
        list={list}
        form={form}
        supportApp={false}
        issues={[]}
        onChange={onChange}
      />,
    );

    const widthInput = screen.getByLabelText('操作 列宽') as HTMLInputElement;
    expect(widthInput.value).toBe('160');
    expect(screen.queryByRole('button', { name: /删除列：操作/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /拖动排序：操作/ })).toBeNull();
    // 普通列仍可删除、拖动排序。
    expect(
      screen.getByRole('button', { name: '删除列：设备名称' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /拖动排序：设备名称/ }),
    ).toBeTruthy();

    fireEvent.change(widthInput, { target: { value: '200' } });
    await waitFor(() => {
      const last = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as
        | ListConfig
        | undefined;
      expect(last?.rowOpsWidth).toBe(200);
    });
  });

  it('分页与排序不再提供「固定表头」配置', () => {
    const form = buildForm();
    const list = buildList();
    render(<PagingSortEditor list={list} form={form} onChange={jest.fn()} />);
    expect(screen.queryByText('固定表头')).toBeNull();
    expect(screen.getByText('固定首列')).toBeTruthy();
    expect(screen.getByText('每页条数')).toBeTruthy();
  });

  it('批量操作配置弹窗不显示「系统默认字段」分组，只列业务字段', () => {
    const form = buildForm();
    const list = buildList();
    render(
      <BatchFieldsModal
        open
        form={form}
        list={list}
        supportApp={false}
        onOk={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.queryByText('系统默认字段')).toBeNull();
    expect(screen.queryByText('记录 ID')).toBeNull();
    expect(screen.getByText('基本信息')).toBeTruthy();
    expect(screen.getByText('设备名称')).toBeTruthy();
    expect(screen.getByText('现场照片')).toBeTruthy();
  });
});
