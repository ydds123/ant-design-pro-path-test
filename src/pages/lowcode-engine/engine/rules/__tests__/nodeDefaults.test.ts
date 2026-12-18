import type {
  FieldConfig,
  FormConfig,
  NodeFieldPermission,
  SelectField,
  TextField,
  WorkflowNode,
} from '../../types';
import {
  isFieldEditableInNode,
  nodeEditableFieldIds,
  startNodeOf,
} from '../nodeDefaults';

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

function textField(id: string, name: string): TextField {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function selectField(id: string, name: string): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: [],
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

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-nd',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

describe('节点字段权限辅助（nodeDefaults）', () => {
  const text = textField('fld-text', '文本');
  const select = selectField('fld-select', '选择器');
  const form = formOf([text, select]);
  const perms: NodeFieldPermission[] = [
    {
      ref: { kind: 'field', fieldId: text.id },
      visible: true,
      editable: true,
      required: true,
    },
    {
      ref: { kind: 'field', fieldId: select.id },
      visible: true,
      editable: false,
      required: false,
    },
  ];

  it('nodeEditableFieldIds 只返回本节点可见且可编辑的字段', () => {
    expect(nodeEditableFieldIds(form, perms)).toEqual([text.id]);
  });

  it('isFieldEditableInNode 按节点权限判断可见且可编辑', () => {
    expect(isFieldEditableInNode(form, perms, text.id)).toBe(true);
    expect(isFieldEditableInNode(form, perms, select.id)).toBe(false);
    expect(isFieldEditableInNode(form, perms, 'fld-missing')).toBe(false);
  });

  it('startNodeOf 找到开始节点，没有时返回 null', () => {
    const nodes: WorkflowNode[] = [
      {
        id: 'wf-start',
        kind: 'start',
        name: '开始',
        position: { x: 0, y: 0 },
        statusOptionId: null,
        fieldPermissions: [],
      },
      {
        id: 'wf-end',
        kind: 'end',
        name: '结束',
        position: { x: 0, y: 0 },
        result: 'approved',
        statusOptionId: null,
      },
    ];
    expect(startNodeOf(nodes)?.id).toBe('wf-start');
    expect(startNodeOf(nodes.slice(1))).toBeNull();
  });
});
