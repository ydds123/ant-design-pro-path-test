import type { FormConfig, SelectField, TextField, User } from '../../types';
import { applyAllConditionalDefaults } from '../conditionalDefaults';
import {
  applyNodeDefaults,
  hiddenOptionIdsForNode,
  nodeDefaultTargetFields,
  visibleOptionsForNode,
} from '../nodeDefaults';
import { emptySelectSourceCtx, selectCandidates } from '../selectSource';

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

function selectField(
  id: string,
  name: string,
  overrides: Partial<SelectField> = {},
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: [
      { id: `${id}-a`, label: '选项 A', order: 10, enabled: true },
      { id: `${id}-b`, label: '选项 B', order: 20, enabled: true },
    ],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    ...overrides,
  };
}

function formOf(
  fields: Array<TextField | SelectField>,
  canvasIds = fields.map((field) => field.id),
): FormConfig {
  return {
    canvas: [
      { kind: 'group', id: 'grp-nd', name: '基本信息', fieldIds: canvasIds },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

const USER: User = {
  id: 'u-zhangsan',
  name: '张三',
  deptId: 'd-it',
  roleIds: [],
  postIds: [],
  enabled: true,
};

describe('applyNodeDefaults（节点默认值）', () => {
  it('只填可编辑且为空的字段，不可编辑或已有值保持不变', () => {
    const editableEmpty = textField('fld-editable', '可编辑空值');
    const nonEditable = textField('fld-readonly', '不可编辑');
    const hasValue = textField('fld-valued', '已有值');
    const form = formOf([editableEmpty, nonEditable, hasValue]);
    const values = {
      [editableEmpty.id]: null,
      [nonEditable.id]: null,
      [hasValue.id]: '用户已填',
    };
    const next = applyNodeDefaults({
      form,
      values,
      assignments: [
        { targetFieldId: editableEmpty.id, source: { kind: 'currentUser' } },
        { targetFieldId: nonEditable.id, source: { kind: 'currentUser' } },
        { targetFieldId: hasValue.id, source: { kind: 'currentUser' } },
      ],
      editableFieldIds: [editableEmpty.id, hasValue.id],
      ctx: {
        currentUser: USER,
        now: '2026-12-17 10:00:00',
        users: [USER],
        depts: [],
      },
    });
    expect(next[editableEmpty.id]).toBe('张三');
    expect(next[nonEditable.id]).toBeNull();
    expect(next[hasValue.id]).toBe('用户已填');
  });

  it('来源为空或类型不兼容时不写，目标保持为空', () => {
    const text = textField('fld-text', '文本');
    const form = formOf([text]);
    const next = applyNodeDefaults({
      form,
      values: { [text.id]: null },
      assignments: [
        { targetFieldId: text.id, source: { kind: 'currentUser' } },
        { targetFieldId: text.id, source: { kind: 'fixed', value: 12 } },
      ],
      editableFieldIds: [text.id],
      ctx: { currentUser: null, now: '2026-12-17 10:00:00' },
    });
    expect(next[text.id]).toBeNull();
  });

  it('节点默认值的目标候选只包含本节点可编辑字段', () => {
    const editable = textField('fld-a', '可编辑');
    const readonly = textField('fld-b', '只读');
    const hidden = textField('fld-c', '不可见');
    const form = formOf([editable, readonly, hidden]);
    const targets = nodeDefaultTargetFields(form, [
      {
        ref: { kind: 'field', fieldId: editable.id },
        visible: true,
        editable: true,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: readonly.id },
        visible: true,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: hidden.id },
        visible: false,
        editable: true,
        required: false,
      },
    ]);
    expect(targets.map((field) => field.id)).toEqual([editable.id]);
  });
});

describe('applyAllConditionalDefaults（服务端落库前执行）', () => {
  it('目标不可见（不在画布上）也照写；只写空值且不连锁', () => {
    const owner = selectField('fld-owner', '触发选择器');
    const target = selectField('fld-target', '目标选择器');
    const chained = textField('fld-chained', '连锁目标');
    const triggerOption = owner.customOptions[0];
    owner.conditionalDefaults = [
      {
        id: 'cdr-server',
        triggerOptionId: triggerOption.id,
        assignments: [
          {
            targetFieldId: target.id,
            source: {
              kind: 'fixed',
              value: [
                {
                  sourceId: 'custom:fld-target',
                  id: 'fld-target-b',
                  label: '选项 B',
                },
              ],
            },
          },
        ],
      },
    ];
    target.conditionalDefaults = [
      {
        id: 'cdr-chain',
        triggerOptionId: 'fld-target-b',
        assignments: [
          {
            targetFieldId: chained.id,
            source: { kind: 'fixed', value: '连锁值' },
          },
        ],
      },
    ];
    // target 与 chained 都不在画布上：模拟当前节点不可见；服务端仍按保存值执行
    const form = formOf([owner, target, chained], [owner.id]);
    const next = applyAllConditionalDefaults(
      form,
      {
        [owner.id]: [
          {
            sourceId: 'custom:fld-owner',
            id: triggerOption.id,
            label: triggerOption.label,
          },
        ],
        [target.id]: null,
        [chained.id]: null,
      },
      {
        currentUser: USER,
        now: '2026-12-17 10:00:00',
        users: [USER],
      },
    );
    expect(next[target.id]).toEqual([
      { sourceId: 'custom:fld-target', id: 'fld-target-b', label: '选项 B' },
    ]);
    // 不连锁：target 被赋值不会触发以 target 为触发项的规则
    expect(next[chained.id]).toBeNull();
  });

  it('目标已有值时不覆盖；当前操作人进人员选择器', () => {
    const employee = selectField('fld-employee', '人员', {
      sourceType: 'employee',
    });
    const owner = selectField('fld-owner2', '触发');
    owner.conditionalDefaults = [
      {
        id: 'cdr-user',
        triggerOptionId: owner.customOptions[0].id,
        assignments: [
          {
            targetFieldId: employee.id,
            source: { kind: 'currentUser' },
          },
        ],
      },
    ];
    const form = formOf([owner, employee]);
    const next = applyAllConditionalDefaults(
      form,
      {
        [owner.id]: [
          {
            sourceId: 'custom:fld-owner2',
            id: owner.customOptions[0].id,
            label: '选项 A',
          },
        ],
        [employee.id]: null,
      },
      {
        currentUser: USER,
        now: '2026-12-17 10:00:00',
        users: [USER],
        depts: [],
      },
    );
    expect(next[employee.id]).toEqual([
      { sourceId: 'employee', id: 'u-zhangsan', label: '张三' },
    ]);

    const kept = applyAllConditionalDefaults(
      form,
      {
        [owner.id]: [
          {
            sourceId: 'custom:fld-owner2',
            id: owner.customOptions[0].id,
            label: '选项 A',
          },
        ],
        [employee.id]: [
          { sourceId: 'employee', id: 'u-keep', label: '保持不变' },
        ],
      },
      {
        currentUser: USER,
        now: '2026-12-17 10:00:00',
        users: [USER],
        depts: [],
      },
    );
    expect(kept[employee.id]).toEqual([
      { sourceId: 'employee', id: 'u-keep', label: '保持不变' },
    ]);
  });
});

describe('visibleOptionsForNode 与 hiddenOptionIdsForNode', () => {
  it('custom 选择器候选去掉隐藏选项；隐藏项已有值照常回显（不由过滤函数处理）', () => {
    const field = selectField('fld-custom', '自定义');
    const ctx = emptySelectSourceCtx();
    const view = visibleOptionsForNode(field, ['fld-custom-a'], ctx);
    const items = selectCandidates(
      view.field as SelectField,
      view.selectCtx,
    ).items.map((item) => item.id);
    expect(items).toEqual(['fld-custom-b']);
  });

  it('dict 选择器从字典候选中去掉隐藏选项；非 custom/dict 原样返回', () => {
    const dict = selectField('fld-dict', '字典', {
      sourceType: 'dict',
      sourceId: 'src-rectify',
    });
    const ctx = emptySelectSourceCtx([
      {
        id: 'src-rectify',
        name: '整改方式',
        kind: 'dict',
        selectMode: 'single',
        hierarchical: false,
        enabled: true,
        items: [
          {
            id: 'oi-rc-now',
            label: '即查即改',
            parentId: null,
            order: 10,
            enabled: true,
            selectable: true,
          },
          {
            id: 'oi-rc-due',
            label: '限期整改',
            parentId: null,
            order: 20,
            enabled: true,
            selectable: true,
          },
        ],
      },
    ]);
    const view = visibleOptionsForNode(dict, ['oi-rc-now'], ctx);
    const items = selectCandidates(dict, view.selectCtx).items.map(
      (item) => item.id,
    );
    expect(items).toEqual(['oi-rc-due']);

    const employee = selectField('fld-emp', '人员', {
      sourceType: 'employee',
    });
    const unchanged = visibleOptionsForNode(employee, ['x'], ctx);
    expect(unchanged.field).toBe(employee);
    expect(unchanged.selectCtx).toBe(ctx);
  });

  it('节点隐藏选项只收集可编辑的 custom/dict 选择器', () => {
    const custom = selectField('fld-custom-2', '自定义');
    const text = textField('fld-text-2', '文本');
    const form = formOf([custom, text]);
    const hidden = hiddenOptionIdsForNode(form, [
      {
        ref: { kind: 'field', fieldId: custom.id },
        visible: true,
        editable: true,
        required: false,
        hiddenOptionIds: ['fld-custom-2-a'],
      },
      {
        ref: { kind: 'field', fieldId: text.id },
        visible: true,
        editable: true,
        required: false,
        hiddenOptionIds: ['ignored'],
      },
    ]);
    expect(hidden).toEqual({ [custom.id]: ['fld-custom-2-a'] });
    const notEditable = hiddenOptionIdsForNode(form, [
      {
        ref: { kind: 'field', fieldId: custom.id },
        visible: true,
        editable: false,
        required: false,
        hiddenOptionIds: ['fld-custom-2-a'],
      },
    ]);
    expect(notEditable).toEqual({});
  });
});
