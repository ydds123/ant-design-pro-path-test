import { createSeedState } from '../../seed';
import type {
  CategoryNode,
  CategoryTreeField,
  FieldConfig,
  FormConfig,
  OptionSource,
  SelectField,
  TextField,
} from '../../types';
import { type FormValues, validateFormValues } from '../formValues';
import {
  applyLogicVisibility,
  hiddenByLogic,
  logicControllers,
  logicTargetCandidates,
} from '../logicRules';
import { emptySelectSourceCtx } from '../selectSource';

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

function customSelect(
  id: string,
  name: string,
  options: Array<{ id: string; label: string }>,
  logicRules: SelectField['logicRules'],
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: options.map((option, index) => ({
      id: option.id,
      label: option.label,
      order: (index + 1) * 10,
      enabled: true,
    })),
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules,
    optionRules: [],
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function textField(
  id: string,
  name: string,
  overrides: Partial<TextField> = {},
): TextField {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    maxLength: 32,
    defaultValue: '',
    unique: false,
    ...overrides,
  };
}

function categoryTreeField(
  id: string,
  name: string,
  nodes: CategoryNode[],
  logicRules: CategoryTreeField['logicRules'],
): CategoryTreeField {
  return {
    ...BASE,
    id,
    type: 'categoryTree',
    name,
    nodes,
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules,
    requiredLockedByCategory: false,
    requiredBeforeLock: false,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-logic',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function refSource(sourceId: string, id: string, label: string) {
  return [{ sourceId: `${sourceId}`, id, label }];
}

function l3Form(): FormConfig {
  const ledger = createSeedState().ledgers.find((item) => item.id === 'L3');
  if (!ledger?.draft) {
    throw new Error('种子缺少隐患登记草稿');
  }
  return ledger.draft.form;
}

const L3_LEVEL = 'fld-l3-hazard-level';
const L3_SUPERVISE = 'fld-l3-supervise-unit';

describe('hiddenByLogic（契约 v1.2 逻辑表单）', () => {
  it('3. L3「隐患等级」未选或选「一般隐患」时「挂牌督办单位」隐藏，选「重大隐患」时显示', () => {
    const form = l3Form();
    expect(hiddenByLogic(form, {}).has(L3_SUPERVISE)).toBe(true);
    expect(
      hiddenByLogic(form, {
        [L3_LEVEL]: refSource(
          `custom:${L3_LEVEL}`,
          'co-l3-general',
          '一般隐患',
        ),
      }).has(L3_SUPERVISE),
    ).toBe(true);
    expect(
      hiddenByLogic(form, {
        [L3_LEVEL]: refSource(`custom:${L3_LEVEL}`, 'co-l3-major', '重大隐患'),
      }).has(L3_SUPERVISE),
    ).toBe(false);
  });

  it('3. 多选时指定选项须全部选中才算命中；多条规则之间为「或」', () => {
    const level = customSelect(
      'fld-level',
      '等级',
      [
        { id: 'co-a', label: 'A' },
        { id: 'co-b', label: 'B' },
      ],
      [{ id: 'lr-1', triggerOptionIds: ['co-a', 'co-b'], targetFieldIds: [] }],
    );
    const other = customSelect(
      'fld-other',
      '其它',
      [{ id: 'co-x', label: 'X' }],
      [{ id: 'lr-2', triggerOptionIds: ['co-x'], targetFieldIds: [] }],
    );
    const target = textField('fld-target', '目标');
    const form = formOf([
      {
        ...level,
        logicRules: [
          { ...level.logicRules[0], targetFieldIds: ['fld-target'] },
        ],
      },
      {
        ...other,
        logicRules: [
          { ...other.logicRules[0], targetFieldIds: ['fld-target'] },
        ],
      },
      target,
    ]);
    const both = {
      'fld-level': [
        ...refSource('custom:fld-level', 'co-a', 'A'),
        ...refSource('custom:fld-level', 'co-b', 'B'),
      ],
    };
    expect(hiddenByLogic(form, {}).has('fld-target')).toBe(true);
    expect(
      hiddenByLogic(form, {
        'fld-level': refSource('custom:fld-level', 'co-a', 'A'),
      }).has('fld-target'),
    ).toBe(true);
    expect(hiddenByLogic(form, both).has('fld-target')).toBe(false);
    expect(
      hiddenByLogic(form, {
        'fld-other': refSource('custom:fld-other', 'co-x', 'X'),
      }).has('fld-target'),
    ).toBe(false);
  });

  it('3. 逻辑目标候选按画布顺序，排除系统字段、单据编号与自身', () => {
    const self = customSelect(
      'fld-self',
      '自我',
      [{ id: 'co-a', label: 'A' }],
      [],
    );
    const text = textField('fld-text', '文本');
    const system: FieldConfig = {
      ...BASE,
      id: 'fld-sys',
      type: 'system',
      name: '创建人',
      binding: { kind: 'system', systemKey: 'createBy' },
      systemKey: 'createBy',
    };
    const serial: FieldConfig = {
      ...BASE,
      id: 'fld-serial',
      type: 'serialNo',
      name: '编号',
      binding: { kind: 'system', systemKey: 'businessNo' },
      prefix: '',
      suffix: '',
      vars: ['SEQ'],
      ruleSource: 'createTime',
    };
    const form = formOf([self, text, system, serial]);
    expect(logicTargetCandidates(form, self.id).map((item) => item.id)).toEqual(
      ['fld-text'],
    );
    expect(logicControllers(form, text.id)).toEqual([]);
  });
});

describe('applyLogicVisibility（契约 v1.2）', () => {
  it('4. 从显示变隐藏时清空并回填默认值', () => {
    const level = customSelect(
      'fld-level',
      '等级',
      [
        { id: 'co-a', label: '一般' },
        { id: 'co-b', label: '重大' },
      ],
      [
        {
          id: 'lr-1',
          triggerOptionIds: ['co-b'],
          targetFieldIds: ['fld-target'],
        },
      ],
    );
    const target = textField('fld-target', '督办单位', {
      defaultValue: '默认督办单位',
    });
    const form = formOf([level, target]);
    const hiddenValue = refSource('custom:fld-level', 'co-a', '一般');
    const shownValue = refSource('custom:fld-level', 'co-b', '重大');

    const prev: FormValues = {
      'fld-level': shownValue,
      'fld-target': '市应急管理局',
    };
    const next: FormValues = {
      'fld-level': hiddenValue,
      'fld-target': '市应急管理局',
    };
    const result = applyLogicVisibility(
      form,
      prev,
      next,
      emptySelectSourceCtx(),
    );
    expect(result['fld-target']).toBe('默认督办单位');
  });

  it('4. 原本就隐藏的目标不会被重复回填', () => {
    const level = customSelect(
      'fld-level',
      '等级',
      [{ id: 'co-a', label: '一般' }],
      [
        {
          id: 'lr-1',
          triggerOptionIds: ['co-a'],
          targetFieldIds: ['fld-target'],
        },
      ],
    );
    const target = textField('fld-target', '目标');
    const form = formOf([level, target]);
    const next = { 'fld-target': '手填' };
    expect(
      applyLogicVisibility(form, {}, next, emptySelectSourceCtx()),
    ).toEqual(next);
  });

  it('分类树节点可作为逻辑表单触发项', () => {
    const tree = categoryTreeField(
      'fld-category',
      '隐患类型',
      [
        { id: 'cat-a', label: '设备设施', parentId: null, order: 10 },
        { id: 'cat-b', label: '作业行为', parentId: null, order: 20 },
      ],
      [
        {
          id: 'lr-cat',
          triggerOptionIds: ['cat-a'],
          targetFieldIds: ['fld-target'],
        },
      ],
    );
    const target = textField('fld-target', '整改措施');
    const form = formOf([tree, target]);

    expect(
      hiddenByLogic(form, {
        'fld-category': refSource('category:fld-category', 'cat-a', '设备设施'),
      }).has('fld-target'),
    ).toBe(false);
    expect(
      hiddenByLogic(form, {
        'fld-category': refSource('category:fld-category', 'cat-b', '作业行为'),
      }).has('fld-target'),
    ).toBe(true);
    expect(hiddenByLogic(form, {}).has('fld-target')).toBe(true);
  });
});

describe('validateFormValues 与逻辑表单（PRD 3.3「不显示、不校验」）', () => {
  const optionSources: OptionSource[] = [];

  it('5. 被隐藏的必填字段不报错；显示后为空则报错', () => {
    const level = customSelect(
      'fld-level',
      '等级',
      [
        { id: 'co-a', label: '一般' },
        { id: 'co-b', label: '重大' },
      ],
      [
        {
          id: 'lr-1',
          triggerOptionIds: ['co-b'],
          targetFieldIds: ['fld-target'],
        },
      ],
    );
    const target = textField('fld-target', '督办单位', { required: true });
    const form = formOf([level, target]);

    const hiddenErrors = validateFormValues(
      form,
      {
        'fld-level': refSource('custom:fld-level', 'co-a', '一般'),
      },
      { mode: 'create', optionSources },
    );
    expect(hiddenErrors['fld-target']).toBeUndefined();

    const shownErrors = validateFormValues(
      form,
      {
        'fld-level': refSource('custom:fld-level', 'co-b', '重大'),
      },
      { mode: 'create', optionSources },
    );
    expect(shownErrors['fld-target']).toBe('请输入督办单位');
  });
});
