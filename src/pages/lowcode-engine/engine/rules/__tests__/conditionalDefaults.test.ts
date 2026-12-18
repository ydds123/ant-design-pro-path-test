import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  CategoryTreeField,
  DateTimeField,
  FieldConfig,
  FormConfig,
  NumberField,
  OptionSource,
  SelectField,
  SystemField,
  TextareaField,
  TextField,
} from '../../types';
import {
  applyConditionalDefaults,
  sourceCandidates,
  targetCandidates,
  validateConditionalDefaultsForPublish,
  validateConditionalDefaultsForSave,
} from '../conditionalDefaults';
import { validateFieldForPublish } from '../fieldProps';
import { emptySelectSourceCtx } from '../selectSource';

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
    column: '',
    columnStatus: 'pending' as const,
  },
};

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

function textareaField(
  id: string,
  name: string,
  overrides: Partial<TextareaField> = {},
): TextareaField {
  return {
    ...BASE,
    id,
    type: 'textarea',
    name,
    maxLength: 512,
    defaultValue: '',
    unique: false,
    ...overrides,
  };
}

function numberField(
  id: string,
  name: string,
  overrides: Partial<NumberField> = {},
): NumberField {
  return {
    ...BASE,
    id,
    type: 'number',
    name,
    intDigits: 10,
    unit: '',
    allowDecimal: false,
    allowNegative: true,
    defaultValue: null,
    ...overrides,
  };
}

function datetimeField(
  id: string,
  name: string,
  overrides: Partial<DateTimeField> = {},
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format: 'date',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function selectField(
  id: string,
  name: string,
  sourceId: string | null,
  overrides: Partial<SelectField> = {},
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: sourceId ? 'dict' : null,
    sourceId,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function categoryTreeField(
  id: string,
  name: string,
  overrides: Partial<CategoryTreeField> = {},
): CategoryTreeField {
  return {
    ...BASE,
    id,
    type: 'categoryTree',
    name,
    nodes: [
      { id: 'node-a', label: '分类 A', parentId: null, order: 10 },
      { id: 'node-b', label: '分类 B', parentId: null, order: 20 },
    ],
    defaultOptionIds: [],
    conditionalDefaults: [],
    requiredLockedByCategory: false,
    requiredBeforeLock: false,
    ...overrides,
  };
}

function systemField(
  id: string,
  key: SystemField['systemKey'],
  name: string,
): SystemField {
  return {
    ...BASE,
    id,
    type: 'system',
    name,
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  const form: FormConfig = {
    canvas: [
      {
        kind: 'group',
        id: 'grp-cd',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: {},
  };
  for (const field of fields) {
    form.fields[field.id] = field;
  }
  return form;
}

function fieldRef(fieldId: string) {
  return { kind: 'field' as const, fieldId };
}

function systemRef(key: SystemField['systemKey']) {
  return { kind: 'system' as const, key };
}

const L3 = {
  desc: 'fld-l3-desc',
  registrar: 'fld-l3-registrar',
  registerDate: 'fld-l3-register-date',
  rectifyMode: 'fld-l3-rectify-mode',
  rectifier: 'fld-l3-rectifier',
  rectifyDate: 'fld-l3-rectify-date',
} as const;

function l3Draft(): FormConfig {
  const ledger = createSeedState().ledgers.find((item) => item.id === 'L3');
  if (!ledger?.draft) {
    throw new Error('种子缺少隐患登记草稿');
  }
  return ledger.draft.form;
}

describe('条件默认候选（PRD 5.4）', () => {
  const owner = selectField('fld-owner', '整改方式', 'src-rectify');
  const text = textField('fld-text', '登记人');
  const textarea = textareaField('fld-textarea', '备注');
  const number = numberField('fld-number', '数量');
  const number2 = numberField('fld-number-2', '数量 2');
  const date = datetimeField('fld-date', '登记日期');
  const date2 = datetimeField('fld-date-2', '整改日期');
  const sameSource = selectField('fld-same', '同类选择', 'src-rectify');
  const otherSource = selectField('fld-other', '其他选择', 'src-cycle');
  const category = categoryTreeField('fld-category', '分类');
  const systemCreateBy = systemField('fld-sys-create-by', 'createBy', '创建人');
  const systemCreateTime = systemField(
    'fld-sys-create-time',
    'createTime',
    '创建时间',
  );
  const systemUpdateTime = systemField(
    'fld-sys-update-time',
    'updateTime',
    '最近更新时间',
  );
  const systemBusinessNo = systemField(
    'fld-sys-business-no',
    'businessNo',
    '业务编号',
  );
  const form = formOf([
    owner,
    text,
    textarea,
    number,
    number2,
    date,
    date2,
    sameSource,
    otherSource,
    category,
    systemCreateBy,
    systemCreateTime,
    systemUpdateTime,
    systemBusinessNo,
  ]);

  it('目标候选排除系统、单据编号、自定义表格、附件、富文本、地图与分类树，并排除自身', () => {
    const candidates = targetCandidates(form, owner.id);
    expect(candidates.map((field) => field.id)).toEqual([
      text.id,
      textarea.id,
      number.id,
      number2.id,
      date.id,
      date2.id,
      sameSource.id,
      otherSource.id,
    ]);
  });

  it('单行文本目标可来源：单行文本、多行文本与 5 个系统字段，系统字段排在后面', () => {
    const refs = sourceCandidates(form, text);
    expect(refs[0]).toEqual(fieldRef(textarea.id));
    expect(refs).toContainEqual(systemRef('createBy'));
    expect(refs).toContainEqual(systemRef('businessNo'));
    expect(refs).not.toContainEqual(fieldRef(number.id));
    const last = refs[refs.length - 1];
    expect(last).toEqual(systemRef('businessNo'));
  });

  it('多行文本目标只可来源单行/多行文本（不含自身）', () => {
    expect(sourceCandidates(form, textarea)).toEqual([fieldRef(text.id)]);
  });

  it('数值目标只可来源其他数值字段', () => {
    expect(sourceCandidates(form, number)).toEqual([fieldRef(number2.id)]);
  });

  it('日期时间目标可来源其他日期时间与创建/最近更新时间', () => {
    const refs = sourceCandidates(form, date);
    expect(refs).toContainEqual(fieldRef(date2.id));
    expect(refs).toContainEqual(systemRef('createTime'));
    expect(refs).toContainEqual(systemRef('updateTime'));
    expect(refs).not.toContainEqual(fieldRef(text.id));
  });

  it('选择器只可来源同一来源的选择器', () => {
    expect(sourceCandidates(form, owner)).toEqual([fieldRef(sameSource.id)]);
  });

  it('分类树不可作为目标，也没有来源候选', () => {
    expect(
      targetCandidates(form, 'fld-none').some((f) => f.id === category.id),
    ).toBe(false);
    expect(sourceCandidates(form, category)).toEqual([]);
  });
});

describe('条件默认保存校验（PRD 5.4）', () => {
  const targetA = textField('fld-a', '登记人');
  const targetB = textField('fld-b', '整改人');
  const owner = selectField('fld-owner', '整改方式', 'src-rectify');
  const second = selectField('fld-second', '整改方式 2', 'src-rectify');

  it('同一条规则重复写同一目标报错', () => {
    const duplicated = selectField('fld-owner', '整改方式', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-duplicate',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: targetA.id,
              source: { kind: 'field', ref: fieldRef(targetB.id) },
            },
            {
              targetFieldId: targetA.id,
              source: { kind: 'field', ref: fieldRef(targetA.id) },
            },
          ],
        },
      ],
    });
    const issues = validateConditionalDefaultsForSave(
      formOf([duplicated, targetA, targetB]),
    );
    expect(issues).toContainEqual({
      tab: 'form',
      target: duplicated.id,
      message: '同一条件不能重复写同一目标，请调整目标字段',
    });
  });

  it('A←B、B←A 两条规则形成循环引用', () => {
    const firstRule = selectField('fld-owner', '整改方式', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-a',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: targetA.id,
              source: { kind: 'field', ref: fieldRef(targetB.id) },
            },
          ],
        },
      ],
    });
    const secondRule = selectField('fld-second', '整改方式 2', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-b',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: targetB.id,
              source: { kind: 'field', ref: fieldRef(targetA.id) },
            },
          ],
        },
      ],
    });
    const issues = validateConditionalDefaultsForSave(
      formOf([firstRule, secondRule, targetA, targetB]),
    );
    const cycleIssues = issues.filter(
      (issue) => issue.message === '条件默认形成循环引用，请调整目标或来源字段',
    );
    expect(cycleIssues.map((issue) => issue.target)).toEqual([
      firstRule.id,
      secondRule.id,
    ]);
  });

  it('正常规则不报错', () => {
    const normal = selectField('fld-owner', '整改方式', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-normal',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: targetA.id,
              source: { kind: 'field', ref: fieldRef(targetB.id) },
            },
          ],
        },
      ],
    });
    expect(
      validateConditionalDefaultsForSave(formOf([normal, targetA, targetB])),
    ).toEqual([]);
    expect(owner.conditionalDefaults).toEqual([]);
    expect(second.id).toBe('fld-second');
  });
});

describe('条件默认发布提醒（PRD 5.4）', () => {
  const target = textField('fld-target', '整改人');
  const source = textField('fld-source', '登记人');
  const sources = createSeedState().platform.optionSources;

  function selectWithRule(
    overrides: Partial<SelectField> = {},
    triggerOptionId = 'oi-rc-now',
  ): SelectField {
    return selectField('fld-select', '整改方式', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-publish',
          triggerOptionId,
          assignments: [
            {
              targetFieldId: target.id,
              source: { kind: 'field', ref: fieldRef(source.id) },
            },
          ],
        },
      ],
      ...overrides,
    });
  }

  function disabledOptionSources(): OptionSource[] {
    return deepClone(sources).map((item) => ({
      ...item,
      items: item.items.map((option) =>
        option.id === 'oi-rc-now' ? { ...option, enabled: false } : option,
      ),
    }));
  }

  it('触发选项已失效', () => {
    const field = selectWithRule();
    expect(
      validateConditionalDefaultsForPublish(
        field,
        formOf([field, target, source]),
        emptySelectSourceCtx(disabledOptionSources()),
      ),
    ).toEqual(['触发选项已失效，请重新选择或移除该规则']);
  });

  it('目标字段已停用', () => {
    const field = selectWithRule();
    const disabledTarget = { ...target, status: 'disabled' as const };
    expect(
      validateConditionalDefaultsForPublish(
        field,
        formOf([field, disabledTarget, source]),
        emptySelectSourceCtx(sources),
      ),
    ).toEqual(['条件默认引用的整改人已不可用，请重新选择或取消该规则']);
  });

  it('来源字段待删除', () => {
    const field = selectWithRule();
    const deletedSource = { ...source, pendingDelete: true };
    expect(
      validateConditionalDefaultsForPublish(
        field,
        formOf([field, target, deletedSource]),
        emptySelectSourceCtx(sources),
      ),
    ).toEqual(['条件默认引用的登记人已不可用，请重新选择或取消该规则']);
  });

  it('分类树的触发节点被删除', () => {
    const category = categoryTreeField('fld-category', '分类', {
      nodes: [],
      conditionalDefaults: [
        {
          id: 'cdr-category',
          triggerOptionId: 'node-gone',
          assignments: [
            {
              targetFieldId: target.id,
              source: { kind: 'field', ref: fieldRef(source.id) },
            },
          ],
        },
      ],
    });
    expect(
      validateConditionalDefaultsForPublish(
        category,
        formOf([category, target, source]),
        emptySelectSourceCtx(sources),
      ),
    ).toEqual(['触发选项已失效，请重新选择或移除该规则']);
  });

  it('并入 validateFieldForPublish 的 conditionalDefaults 提醒', () => {
    const field = selectWithRule();
    const form = formOf([field, target, source]);
    expect(
      validateFieldForPublish(
        field,
        form,
        emptySelectSourceCtx(disabledOptionSources()),
      ).conditionalDefaults,
    ).toBe('触发选项已失效，请重新选择或移除该规则');
  });
});

describe('applyConditionalDefaults（PRD 5.4）', () => {
  const nowOption = [
    { sourceId: 'src-rectify', id: 'oi-rc-now', label: '即查即改' },
  ];
  const dueOption = [
    { sourceId: 'src-rectify', id: 'oi-rc-due', label: '限期整改' },
  ];
  const platformCtx = {
    optionSources: createSeedState().platform.optionSources,
  };

  it('选「即查即改」时空的整改人、整改日期被赋值', () => {
    const values = applyConditionalDefaults(
      l3Draft(),
      {
        [L3.registrar]: '张三',
        [L3.registerDate]: '2026-12-10',
        [L3.rectifyMode]: nowOption,
        [L3.rectifier]: null,
        [L3.rectifyDate]: null,
      },
      L3.rectifyMode,
      platformCtx,
    );
    expect(values[L3.rectifier]).toBe('张三');
    expect(values[L3.rectifyDate]).toBe('2026-12-10');
  });

  it('整改人已有值时保留', () => {
    const values = applyConditionalDefaults(
      l3Draft(),
      {
        [L3.registrar]: '张三',
        [L3.registerDate]: '2026-12-10',
        [L3.rectifyMode]: nowOption,
        [L3.rectifier]: '李四',
        [L3.rectifyDate]: null,
      },
      L3.rectifyMode,
      platformCtx,
    );
    expect(values[L3.rectifier]).toBe('李四');
    expect(values[L3.rectifyDate]).toBe('2026-12-10');
  });

  it('登记日期为空时整改日期保持为空', () => {
    const values = applyConditionalDefaults(
      l3Draft(),
      {
        [L3.registrar]: '张三',
        [L3.registerDate]: null,
        [L3.rectifyMode]: nowOption,
        [L3.rectifier]: null,
        [L3.rectifyDate]: null,
      },
      L3.rectifyMode,
      platformCtx,
    );
    expect(values[L3.rectifier]).toBe('张三');
    expect(values[L3.rectifyDate]).toBeNull();
  });

  it('改选「限期整改」不清空已赋的值', () => {
    const values = applyConditionalDefaults(
      l3Draft(),
      {
        [L3.registrar]: '张三',
        [L3.registerDate]: '2026-12-10',
        [L3.rectifyMode]: dueOption,
        [L3.rectifier]: '张三',
        [L3.rectifyDate]: '2026-12-10',
      },
      L3.rectifyMode,
      platformCtx,
    );
    expect(values[L3.rectifier]).toBe('张三');
    expect(values[L3.rectifyDate]).toBe('2026-12-10');
  });

  it('系统字段可作为来源：创建人姓名写入文本目标', () => {
    const owner = selectField('fld-owner', '整改方式', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-system',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: 'fld-target',
              source: { kind: 'field', ref: systemRef('createBy') },
            },
          ],
        },
      ],
    });
    const target = textField('fld-target', '整改人');
    const createBy = systemField('fld-sys-create-by', 'createBy', '创建人');
    const values = applyConditionalDefaults(
      formOf([owner, target, createBy]),
      { 'fld-owner': nowOption, 'fld-target': null },
      'fld-owner',
      { sysValues: { createBy: '张三' } },
    );
    expect(values['fld-target']).toBe('张三');
  });

  it('被赋值的字段若自身也有规则，不再连锁执行', () => {
    const first = selectField('fld-first', '第一层', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-first',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: 'fld-second',
              source: { kind: 'field', ref: fieldRef('fld-third') },
            },
          ],
        },
      ],
    });
    const second = selectField('fld-second', '第二层', 'src-rectify', {
      conditionalDefaults: [
        {
          id: 'cdr-second',
          triggerOptionId: 'oi-rc-now',
          assignments: [
            {
              targetFieldId: 'fld-target',
              source: { kind: 'field', ref: fieldRef('fld-source') },
            },
          ],
        },
      ],
    });
    const third = selectField('fld-third', '来源选择', 'src-rectify');
    const target = textField('fld-target', '整改人');
    const source = textField('fld-source', '登记人');
    const values = applyConditionalDefaults(
      formOf([first, second, third, target, source]),
      {
        'fld-first': nowOption,
        'fld-second': null,
        'fld-third': nowOption,
        'fld-target': null,
        'fld-source': '张三',
      },
      'fld-first',
      platformCtx,
    );
    expect(values['fld-second']).toEqual(nowOption);
    expect(values['fld-target']).toBeNull();
  });
});
