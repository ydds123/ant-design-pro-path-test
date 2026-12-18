import { emptySelectSourceCtx } from '../../../../engine/rules/selectSource';
import type { FormConfig, SelectField } from '../../../../engine/types';
import {
  conditionFieldCandidates,
  optionRuleSummary,
  validateOptionRulesForPublish,
} from '../optionRuleValidation';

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

function formOf(fields: SelectField[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-rules',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function ownerWithRule(): SelectField {
  const owner = customSelect('fld-opinion', '属地意见', [
    { id: 'co-none', label: '非隐患' },
    { id: 'co-valid', label: '隐患属实，整改有效' },
  ]);
  owner.optionRules = [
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
  return owner;
}

function handledField(): SelectField {
  return customSelect('fld-handled', '现场是否处理', [
    { id: 'co-handled-yes', label: '已处理' },
    { id: 'co-handled-no', label: '未处理' },
  ]);
}

describe('逻辑选项配置校验（契约 v3.0）', () => {
  it('条件字段与条件选项都有效时没有校验问题', () => {
    const owner = ownerWithRule();
    const handled = handledField();
    const form = formOf([owner, handled]);
    const ctx = emptySelectSourceCtx();
    expect(validateOptionRulesForPublish(owner, form, ctx)).toEqual([]);
    expect(
      conditionFieldCandidates(form, 'fld-opinion').map((field) => field.id),
    ).toEqual(['fld-handled']);
    expect(optionRuleSummary(owner)).toBe('已为 1 个选项配置显示条件');
  });

  it('条件字段已被删除时报出来', () => {
    const owner = ownerWithRule();
    const handled = handledField();
    const form = formOf([owner, handled]);
    delete form.fields['fld-handled'];
    expect(
      validateOptionRulesForPublish(owner, form, emptySelectSourceCtx()),
    ).toContain('逻辑选项引用的条件字段已删除，请重新选择');
  });

  it('条件字段被标记待删除或停用时也报出来', () => {
    const owner = ownerWithRule();
    const handled = handledField();
    handled.pendingDelete = true;
    const form = formOf([owner, handled]);
    expect(
      validateOptionRulesForPublish(owner, form, emptySelectSourceCtx()),
    ).toContain('逻辑选项引用的条件字段已删除，请重新选择');
  });

  it('条件选项已被删除时报出来', () => {
    const owner = ownerWithRule();
    const handled = handledField();
    handled.customOptions = handled.customOptions.filter(
      (option) => option.id !== 'co-handled-yes',
    );
    const form = formOf([owner, handled]);
    expect(
      validateOptionRulesForPublish(owner, form, emptySelectSourceCtx()),
    ).toContain('逻辑选项引用的条件选项已删除，请重新选择');
  });

  it('规则对应的选项本身已删除时也报出来', () => {
    const owner = ownerWithRule();
    owner.customOptions = owner.customOptions.filter(
      (option) => option.id !== 'co-valid',
    );
    const form = formOf([owner, handledField()]);
    const messages = validateOptionRulesForPublish(
      owner,
      form,
      emptySelectSourceCtx(),
    );
    expect(
      messages.some((message) => message.includes('对应的选项已删除')),
    ).toBe(true);
  });

  it('条件没有选择选项时提示，且入口摘要为空时为未配置', () => {
    const owner = ownerWithRule();
    owner.optionRules[0].conditions[0].optionIds = [];
    const form = formOf([owner, handledField()]);
    expect(
      validateOptionRulesForPublish(owner, form, emptySelectSourceCtx()),
    ).toContain('逻辑选项的条件未选择选项');

    const empty = customSelect('fld-empty', '空', [
      { id: 'co-a', label: '选项 A' },
    ]);
    expect(optionRuleSummary(empty)).toBe('暂未配置显示条件');
  });
});
