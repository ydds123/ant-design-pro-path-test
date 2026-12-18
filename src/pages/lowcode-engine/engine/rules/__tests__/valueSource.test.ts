import { createSeedState } from '../../seed';
import type {
  DateTimeField,
  Dept,
  FieldConfig,
  FormConfig,
  NumberField,
  OptionSource,
  SelectField,
  SystemField,
  TextField,
  User,
  ValueSource,
} from '../../types';
import {
  checkValueAssignment,
  resolveValueSource,
  valueSourceCandidates,
} from '../valueSource';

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

function numberField(id: string, name: string): NumberField {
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
  };
}

function datetimeField(
  id: string,
  name: string,
  format: 'date' | 'datetime',
): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format,
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
  };
}

function selectField(
  id: string,
  name: string,
  overrides: Partial<SelectField>,
): SelectField {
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
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-vs',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

const seed = createSeedState();
const USERS: User[] = seed.platform.users;
const DEPTS: Dept[] = seed.platform.depts;
const OPTION_SOURCES: OptionSource[] = seed.platform.optionSources;
const CURRENT_USER = USERS.find((user) => user.id === 'u-zhangsan');
if (!CURRENT_USER) {
  throw new Error('种子缺少当前用户');
}
const OTHER_USER = USERS.find((user) => user.id === 'u-lisi');
if (!OTHER_USER) {
  throw new Error('种子缺少其他用户');
}

const textTarget = textField('fld-text', '文本目标');
const textareaTarget = {
  ...textField('fld-textarea', '多行目标'),
  type: 'textarea' as const,
  maxLength: 200,
};
const numberTarget = numberField('fld-number', '数值目标');
const dateTarget = datetimeField('fld-date', '日期目标', 'date');
const datetimeTarget = datetimeField(
  'fld-datetime',
  '日期时间目标',
  'datetime',
);
const employeeTarget = selectField('fld-employee', '人员选择器', {
  sourceType: 'employee',
  personRange: { deptIds: ['d-it'], roleIds: [] },
});
const mixPersonTarget = selectField('fld-mix', '人员或承包商', {
  sourceType: 'mixPerson',
});
const deptTarget = selectField('fld-dept', '部门选择器', {
  sourceType: 'dept',
  deptRange: { deptIds: ['d-it'] },
});
const deptOrCompanyTarget = selectField('fld-dept-company', '部门或承包商', {
  sourceType: 'deptOrCompany',
});
const customTarget = selectField('fld-custom', '自定义选择器', {
  sourceType: 'custom',
  customOptions: [
    { id: 'co-a', label: '选项 A', order: 10, enabled: true },
    { id: 'co-b', label: '选项 B', order: 20, enabled: true },
  ],
});
const dictTarget = selectField('fld-dict', '字典选择器', {
  sourceType: 'dict',
  sourceId: 'src-rectify',
});
const sourceText = textField('fld-source-text', '来源文本');
const sourceDict = selectField('fld-source-dict', '来源字典', {
  sourceType: 'dict',
  sourceId: 'src-rectify',
});
const sourceNumber = numberField('fld-source-number', '来源数值');
const sourceDate = datetimeField('fld-source-date', '来源日期', 'datetime');
const sysCreateBy = systemField('fld-sys-create-by', 'createBy', '创建人');
const sysCreateTime = systemField(
  'fld-sys-create-time',
  'createTime',
  '创建时间',
);

const form = formOf([
  textTarget,
  textareaTarget,
  numberTarget,
  dateTarget,
  datetimeTarget,
  employeeTarget,
  mixPersonTarget,
  deptTarget,
  deptOrCompanyTarget,
  customTarget,
  dictTarget,
  sourceText,
  sourceDict,
  sourceNumber,
  sourceDate,
  sysCreateBy,
  sysCreateTime,
]);

const platform = {
  optionSources: OPTION_SOURCES,
  businessData: seed.platform.businessData,
  users: USERS,
  depts: DEPTS,
  roles: seed.platform.roles,
};

function ctxOf(overrides: {
  values?: Record<string, unknown>;
  currentUser?: User | null;
  now?: string;
  sysValues?: Record<string, unknown>;
}) {
  return {
    form,
    values: (overrides.values ?? {}) as never,
    sysValues: (overrides.sysValues ?? {}) as never,
    currentUser:
      overrides.currentUser === undefined
        ? CURRENT_USER
        : overrides.currentUser,
    now: overrides.now ?? '2026-12-17 10:20:30',
    ...platform,
  };
}

describe('valueSourceCandidates 兼容规则（契约 v2.2）', () => {
  it('文本目标：字段、当前操作人、当前部门、固定值', () => {
    const result = valueSourceCandidates(textTarget, form, platform);
    expect(result.kinds).toEqual([
      'field',
      'currentUser',
      'currentDept',
      'fixed',
    ]);
    expect(result.fields).toContainEqual({
      kind: 'field',
      fieldId: sourceText.id,
    });
    expect(result.fields).toContainEqual({ kind: 'system', key: 'createBy' });
  });

  it('数值目标只允许字段与固定值', () => {
    expect(valueSourceCandidates(numberTarget, form, platform).kinds).toEqual([
      'field',
      'fixed',
    ]);
  });

  it('日期目标允许字段、当前时间与固定值；日期时间目标不兼容当前操作人/部门', () => {
    expect(valueSourceCandidates(dateTarget, form, platform).kinds).toEqual([
      'field',
      'now',
      'fixed',
    ]);
    expect(valueSourceCandidates(datetimeTarget, form, platform).kinds).toEqual(
      ['field', 'now', 'fixed'],
    );
  });

  it('人员选择器允许当前操作人；部门选择器允许当前部门（字段拷贝沿用原规则）', () => {
    expect(valueSourceCandidates(employeeTarget, form, platform).kinds).toEqual(
      ['currentUser'],
    );
    expect(valueSourceCandidates(deptTarget, form, platform).kinds).toEqual([
      'currentDept',
    ]);
  });

  it('custom 选择器只允许固定值；字典选择器允许同来源字段与固定值', () => {
    expect(valueSourceCandidates(customTarget, form, platform).kinds).toEqual([
      'fixed',
    ]);
    expect(valueSourceCandidates(dictTarget, form, platform).kinds).toEqual([
      'field',
      'fixed',
    ]);
  });
});

describe('resolveValueSource：5 种来源 × 兼容与不兼容目标', () => {
  it('field：拷贝同类型字段与系统字段；类型不兼容返回 undefined', () => {
    const ctx = ctxOf({
      values: {
        [sourceText.id]: '登记人文本',
        [sourceNumber.id]: 12,
        [sourceDate.id]: '2026-12-10 00:00:00',
        [sourceDict.id]: [
          { sourceId: 'src-rectify', id: 'oi-rc-now', label: '即查即改' },
        ],
      },
      sysValues: { createBy: '张三', createTime: '2026-12-15 08:30:00' },
    });
    const fieldSource = (fieldId: string): ValueSource => ({
      kind: 'field',
      ref: { kind: 'field', fieldId },
    });
    expect(
      resolveValueSource(fieldSource(sourceText.id), textTarget, ctx),
    ).toBe('登记人文本');
    expect(
      resolveValueSource(fieldSource(sourceText.id), textareaTarget, ctx),
    ).toBe('登记人文本');
    expect(
      resolveValueSource(fieldSource(sourceNumber.id), numberTarget, ctx),
    ).toBe(12);
    expect(
      resolveValueSource(fieldSource(sourceText.id), numberTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource(fieldSource(sourceNumber.id), textTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource(fieldSource(sourceDict.id), dictTarget, ctx),
    ).toEqual([
      { sourceId: 'src-rectify', id: 'oi-rc-now', label: '即查即改' },
    ]);
    expect(
      resolveValueSource(
        { kind: 'field', ref: { kind: 'system', key: 'createBy' } },
        textTarget,
        ctx,
      ),
    ).toBe('张三');
    expect(
      resolveValueSource(
        { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
        datetimeTarget,
        ctx,
      ),
    ).toBe('2026-12-15 08:30:00');
    expect(
      resolveValueSource(fieldSource('fld-missing'), textTarget, ctx),
    ).toBeUndefined();
  });

  it('currentUser：人员选择器写用户 id、文本写姓名；不在人员范围不写', () => {
    const ctx = ctxOf({});
    expect(
      resolveValueSource({ kind: 'currentUser' }, employeeTarget, ctx),
    ).toEqual([{ sourceId: 'employee', id: 'u-zhangsan', label: '张三' }]);
    expect(
      resolveValueSource({ kind: 'currentUser' }, mixPersonTarget, ctx),
    ).toEqual([{ sourceId: 'mixPerson', id: 'u-zhangsan', label: '张三' }]);
    expect(resolveValueSource({ kind: 'currentUser' }, textTarget, ctx)).toBe(
      '张三',
    );
    expect(
      resolveValueSource({ kind: 'currentUser' }, textareaTarget, ctx),
    ).toBe('张三');
    // 李四在设备部，不在 employeeTarget 的人员范围（信息部）内
    expect(
      resolveValueSource(
        { kind: 'currentUser' },
        employeeTarget,
        ctxOf({ currentUser: OTHER_USER }),
      ),
    ).toBeUndefined();
    // 不兼容目标
    expect(
      resolveValueSource({ kind: 'currentUser' }, numberTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource({ kind: 'currentUser' }, deptTarget, ctx),
    ).toBeUndefined();
    // 来源为空
    expect(
      resolveValueSource(
        { kind: 'currentUser' },
        textTarget,
        ctxOf({ currentUser: null }),
      ),
    ).toBeUndefined();
  });

  it('currentDept：部门选择器写部门 id、文本写名称；不在部门范围不写', () => {
    const ctx = ctxOf({});
    expect(
      resolveValueSource({ kind: 'currentDept' }, deptTarget, ctx),
    ).toEqual([{ sourceId: 'dept', id: 'd-it', label: '信息部' }]);
    expect(
      resolveValueSource({ kind: 'currentDept' }, deptOrCompanyTarget, ctx),
    ).toEqual([{ sourceId: 'deptOrCompany', id: 'd-it', label: '信息部' }]);
    expect(resolveValueSource({ kind: 'currentDept' }, textTarget, ctx)).toBe(
      '信息部',
    );
    // 李四在设备部，不在 deptTarget 的部门范围（信息部）内
    expect(
      resolveValueSource(
        { kind: 'currentDept' },
        deptTarget,
        ctxOf({ currentUser: OTHER_USER }),
      ),
    ).toBeUndefined();
    expect(
      resolveValueSource({ kind: 'currentDept' }, numberTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource(
        { kind: 'currentDept' },
        textTarget,
        ctxOf({ currentUser: null }),
      ),
    ).toBeUndefined();
  });

  it('now：日期字段按格式写当天或到秒；不兼容目标不写', () => {
    const ctx = ctxOf({ now: '2026-12-17 10:20:30' });
    expect(resolveValueSource({ kind: 'now' }, dateTarget, ctx)).toBe(
      '2026-12-17',
    );
    expect(resolveValueSource({ kind: 'now' }, datetimeTarget, ctx)).toBe(
      '2026-12-17 10:20:30',
    );
    expect(
      resolveValueSource({ kind: 'now' }, textTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource({ kind: 'now' }, numberTarget, ctx),
    ).toBeUndefined();
  });

  it('fixed：文本、数值、日期、custom/dict 选择器；类型不兼容不写', () => {
    const ctx = ctxOf({});
    expect(
      resolveValueSource({ kind: 'fixed', value: '固定文本' }, textTarget, ctx),
    ).toBe('固定文本');
    expect(
      resolveValueSource({ kind: 'fixed', value: 88 }, numberTarget, ctx),
    ).toBe(88);
    expect(
      resolveValueSource(
        { kind: 'fixed', value: '2026-12-17 10:20:30' },
        dateTarget,
        ctx,
      ),
    ).toBe('2026-12-17');
    expect(
      resolveValueSource(
        { kind: 'fixed', value: '2026-12-17 10:20:30' },
        datetimeTarget,
        ctx,
      ),
    ).toBe('2026-12-17 10:20:30');
    expect(
      resolveValueSource(
        {
          kind: 'fixed',
          value: [
            { sourceId: 'custom:fld-custom', id: 'co-a', label: '选项 A' },
            { sourceId: 'custom:fld-custom', id: 'co-b', label: '选项 B' },
          ],
        },
        customTarget,
        ctx,
      ),
    ).toEqual([{ sourceId: 'custom:fld-custom', id: 'co-a', label: '选项 A' }]);
    expect(
      resolveValueSource(
        {
          kind: 'fixed',
          value: [
            { sourceId: 'src-rectify', id: 'oi-rc-now', label: '即查即改' },
          ],
        },
        dictTarget,
        ctx,
      ),
    ).toEqual([
      { sourceId: 'src-rectify', id: 'oi-rc-now', label: '即查即改' },
    ]);
    expect(
      resolveValueSource(
        {
          kind: 'fixed',
          value: [
            {
              sourceId: 'custom:fld-custom',
              id: 'co-missing',
              label: '不存在',
            },
          ],
        },
        customTarget,
        ctx,
      ),
    ).toBeUndefined();
    expect(
      resolveValueSource({ kind: 'fixed', value: 12 }, textTarget, ctx),
    ).toBeUndefined();
    expect(
      resolveValueSource(
        {
          kind: 'fixed',
          value: [{ sourceId: 'employee', id: 'u-zhangsan', label: '张三' }],
        },
        employeeTarget,
        ctx,
      ),
    ).toBeUndefined();
  });
});

describe('checkValueAssignment 发布校验问题', () => {
  it('目标字段已删除、来源字段已删除、类型不兼容都会报问题', () => {
    expect(
      checkValueAssignment(
        {
          targetFieldId: 'fld-missing',
          source: { kind: 'currentUser' },
        },
        form,
        platform,
      ),
    ).toContain('默认值引用的目标字段已删除');
    expect(
      checkValueAssignment(
        {
          targetFieldId: textTarget.id,
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'fld-gone' },
          },
        },
        form,
        platform,
      )[0],
    ).toContain('已删除');
    expect(
      checkValueAssignment(
        {
          targetFieldId: textTarget.id,
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: sourceNumber.id },
          },
        },
        form,
        platform,
      )[0],
    ).toContain('类型不兼容');
    expect(
      checkValueAssignment(
        {
          targetFieldId: numberTarget.id,
          source: { kind: 'currentUser' },
        },
        form,
        platform,
      )[0],
    ).toContain('类型不兼容');
    expect(
      checkValueAssignment(
        {
          targetFieldId: textTarget.id,
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: sourceText.id },
          },
        },
        form,
        platform,
      ),
    ).toEqual([]);
  });
});
