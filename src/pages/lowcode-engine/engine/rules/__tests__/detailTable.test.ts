import type { CustomTableField, DetailColumn, OptionSource } from '../../types';
import {
  DETAIL_COLUMN_ERRORS,
  DETAIL_COLUMN_NAME_MAX,
  rowsFromTemplate,
  validateDetailColumns,
  validateDetailRows,
} from '../detailTable';

function column(
  id: string,
  overrides: Partial<DetailColumn> = {},
): DetailColumn {
  return {
    id,
    name: id,
    type: 'text',
    appPosition: 'detail',
    required: false,
    editable: true,
    batchEditable: false,
    removed: false,
    ...overrides,
  };
}

const SOURCE: OptionSource = {
  id: 'src-status',
  name: '设备状态',
  kind: 'dict',
  selectMode: 'single',
  hierarchical: false,
  enabled: true,
  items: [
    {
      id: 'oi-normal',
      label: '正常',
      parentId: null,
      order: 1,
      enabled: true,
      selectable: true,
    },
    {
      id: 'oi-off',
      label: '停用',
      parentId: null,
      order: 2,
      enabled: false,
      selectable: true,
    },
  ],
};

describe('validateDetailColumns（PRD 5.6 表头校验）', () => {
  it('合法表头返回空对象', () => {
    const columns = [
      column('c1', { name: '检查项目', required: true }),
      column('c2', { name: '标准值', type: 'number' }),
      column('c3', {
        name: '结果',
        type: 'select',
        sourceId: SOURCE.id,
      }),
    ];
    expect(validateDetailColumns(columns)).toEqual({});
  });

  it('列名为空、超长、重名各报错', () => {
    const columns = [
      column('c1', { name: '  ' }),
      column('c2', { name: '列'.repeat(DETAIL_COLUMN_NAME_MAX + 1) }),
      column('c3', { name: '检查项目' }),
      column('c4', { name: '检查项目' }),
    ];
    const errors = validateDetailColumns(columns);
    expect(errors.c1).toBe(DETAIL_COLUMN_ERRORS.nameRequired);
    expect(errors.c2).toBe(DETAIL_COLUMN_ERRORS.nameMax);
    expect(errors.c3).toBeUndefined();
    expect(errors.c4).toBe(DETAIL_COLUMN_ERRORS.nameDuplicate);
  });

  it('选择器缺来源、可批量但不可编辑各报错', () => {
    const errors = validateDetailColumns([
      column('c1', { name: '结果', type: 'select' }),
      column('c2', {
        name: '备注',
        type: 'textarea',
        editable: false,
        batchEditable: true,
      }),
    ]);
    expect(errors.c1).toBe(DETAIL_COLUMN_ERRORS.sourceRequired);
    expect(errors.c2).toBe(DETAIL_COLUMN_ERRORS.batchEditable);
  });

  it('已移除的列不参与校验', () => {
    const errors = validateDetailColumns([
      column('c1', { name: '有效列' }),
      column('c2', { name: '', removed: true }),
    ]);
    expect(errors).toEqual({});
  });
});

describe('validateDetailRows（PRD 5.6 明细校验）', () => {
  const columns = [
    column('c1', { name: '检查项目', required: true }),
    column('c2', { name: '标准值', type: 'number' }),
    column('c3', { name: '结果', type: 'select', sourceId: SOURCE.id }),
    column('c4', { name: '已移除列', required: true, removed: true }),
  ];

  it('必填为空、数值非法、选项失效各报「{列名}：…」', () => {
    const errors = validateDetailRows(
      columns,
      [
        {
          id: 'r1',
          cells: {
            c1: '   ',
            c2: 'abc',
            c3: { sourceId: SOURCE.id, id: 'oi-off', label: '停用' },
          },
        },
        {
          id: 'r2',
          cells: {
            c1: '出口压力',
            c2: '0.6',
            c3: { sourceId: SOURCE.id, id: 'oi-normal', label: '正常' },
          },
        },
      ],
      [SOURCE],
    );
    expect(errors).toEqual({
      'r1:c1': '检查项目：请填写',
      'r1:c2': '标准值：请输入有效数值',
      'r1:c3': '结果：选项已失效，请重新选择',
    });
  });

  it('已移除的列不校验必填', () => {
    const errors = validateDetailRows(
      columns,
      [{ id: 'r1', cells: { c1: '出口压力', c2: 1 } }],
      [SOURCE],
    );
    expect(errors).toEqual({});
  });

  it('选择器来源不存在或值不是 OptionRef 时按选项失效处理', () => {
    const errors = validateDetailRows(
      [column('c1', { name: '结果', type: 'select', sourceId: 'missing' })],
      [{ id: 'r1', cells: { c1: 'oi-normal' } }],
      [SOURCE],
    );
    expect(errors['r1:c1']).toBe('结果：选项已失效，请重新选择');
  });
});

describe('rowsFromTemplate（PRD 5.6 模板初始化）', () => {
  function customTable(): CustomTableField {
    return {
      id: 'fld-ct',
      type: 'customTable',
      name: '检查明细',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 100,
      tipHtml: '',
      createdAt: '2026-12-01 10:00:00',
      binding: { kind: 'none' },
      columns: [
        column('c1', { name: '检查项目' }),
        column('c2', { name: '标准值', type: 'number' }),
        column('c3', { name: '旧列', removed: true }),
      ],
      presetRows: [
        { c1: '出口压力', c2: 0.6, c3: '保留值' },
        { c1: '电机温度', c2: 75 },
      ],
    };
  }

  it('行数、顺序与预置一致，id 由调用方生成，只含未移除列', () => {
    let sequence = 0;
    const now = '2026-12-10 10:00:00';
    const rows = rowsFromTemplate(customTable(), '10001', now, () => {
      sequence += 1;
      return `detail-${sequence}`;
    });
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.order)).toEqual([0, 1]);
    expect(rows.map((row) => row.id)).toEqual(['detail-1', 'detail-2']);
    expect(rows[0]).toMatchObject({
      recordId: '10001',
      fieldId: 'fld-ct',
      deleted: false,
      updatedAt: now,
      cells: { c1: '出口压力', c2: 0.6 },
    });
    expect(rows[1].cells).toEqual({ c1: '电机温度', c2: 75 });
    expect(rows[0].cells).not.toHaveProperty('c3');
  });
});
