import { ledgerService } from '../../service';
import { __resetStoreForTest, getState } from '../../store';
import type {
  AttachmentField,
  ConfigSnapshot,
  DateTimeField,
  FieldConfig,
  FormConfig,
  ID,
  MapField,
  NumberField,
  OptionSource,
  SelectField,
  SerialNoField,
  TextareaField,
  TextField,
} from '../../types';
import { validateFormForSave } from '../draftValidation.form';
import {
  dateRefCandidates,
  validateFieldForPublish,
  validateFieldForSave,
  validateFormFieldsForPublish,
} from '../fieldProps';
import { emptySelectSourceCtx } from '../selectSource';

const NOW = '2026-12-10 10:00:00';

/** 发布提醒只需要自定义选项/数据字典时的选择器上下文。 */
const ctxOf = (optionSources: OptionSource[] = []) =>
  emptySelectSourceCtx(optionSources);

const BASE = {
  name: '字段',
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: NOW,
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'pending' as const,
  },
};

function textField(overrides: Partial<TextField>): TextField {
  return {
    ...BASE,
    id: 'fld-text',
    type: 'text',
    maxLength: 32,
    defaultValue: '',
    unique: false,
    ...overrides,
  };
}

function textareaField(overrides: Partial<TextareaField>): TextareaField {
  return {
    ...BASE,
    id: 'fld-textarea',
    type: 'textarea',
    maxLength: 512,
    defaultValue: '',
    unique: false,
    ...overrides,
  };
}

function numberField(overrides: Partial<NumberField>): NumberField {
  return {
    ...BASE,
    id: 'fld-number',
    type: 'number',
    intDigits: 10,
    unit: '',
    allowDecimal: false,
    allowNegative: true,
    defaultValue: null,
    ...overrides,
  };
}

function datetimeField(overrides: Partial<DateTimeField>): DateTimeField {
  return {
    ...BASE,
    id: 'fld-datetime',
    type: 'datetime',
    format: 'date',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function serialNoField(overrides: Partial<SerialNoField>): SerialNoField {
  return {
    ...BASE,
    id: 'fld-serial',
    type: 'serialNo',
    binding: { kind: 'system', systemKey: 'businessNo' },
    prefix: '',
    suffix: '',
    vars: ['Y', 'M', 'D', 'SEQ'],
    ruleSource: 'createTime',
    ...overrides,
  };
}

function selectField(overrides: Partial<SelectField>): SelectField {
  return {
    ...BASE,
    id: 'fld-select',
    type: 'select',
    sourceType: 'dict',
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

function attachmentField(overrides: Partial<AttachmentField>): AttachmentField {
  return {
    ...BASE,
    id: 'fld-attachment',
    type: 'attachment',
    maxCount: 10,
    accept: ['DOCX'],
    forcePhoto: false,
    displayImages: true,
    ...overrides,
  };
}

function mapField(overrides: Partial<MapField>): MapField {
  return {
    ...BASE,
    id: 'fld-map',
    type: 'map',
    enablePoint: false,
    enableArea: false,
    ...overrides,
  };
}

function formWith(fields: FieldConfig[]): FormConfig {
  const form: FormConfig = {
    canvas: [
      {
        kind: 'group',
        id: 'grp-test',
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

function disabledSource(): OptionSource {
  return {
    id: 'src-disabled',
    name: '已停用来源',
    kind: 'dict',
    selectMode: 'single',
    hierarchical: false,
    enabled: false,
    items: [],
  };
}

describe('字段属性保存校验（PRD 3.3、5.2）', () => {
  it('1. 字段名称空与超长', () => {
    expect(validateFieldForSave(textField({ name: '  ' }))).toEqual({
      name: '请输入字段名称',
    });
    expect(validateFieldForSave(textField({ name: '名'.repeat(33) }))).toEqual({
      name: '字段名称最多 32 个字符',
    });
    expect(validateFieldForSave(textField({ name: '名'.repeat(32) }))).toEqual(
      {},
    );
  });

  it('1. 单行、多行文本的字数限制边界', () => {
    expect(validateFieldForSave(textField({ maxLength: 0 }))).toEqual({
      maxLength: '请输入 1–100 的整数',
    });
    expect(validateFieldForSave(textField({ maxLength: 101 }))).toEqual({
      maxLength: '请输入 1–100 的整数',
    });
    expect(validateFieldForSave(textField({ maxLength: 1 }))).toEqual({});
    expect(validateFieldForSave(textField({ maxLength: 100 }))).toEqual({});
    expect(validateFieldForSave(textareaField({ maxLength: 2001 }))).toEqual({
      maxLength: '请输入 1–2000 的整数',
    });
    expect(validateFieldForSave(textareaField({ maxLength: 2000 }))).toEqual(
      {},
    );
  });

  it('1. 文本默认值按规范化后的字符数检查', () => {
    expect(
      validateFieldForSave(
        textField({ maxLength: 32, defaultValue: '字'.repeat(33) }),
      ),
    ).toEqual({ defaultValue: '默认值不能超过字数限制' });
    expect(
      validateFieldForSave(
        textField({ maxLength: 32, defaultValue: `  ${'字'.repeat(32)}  ` }),
      ),
    ).toEqual({});
    // 多行默认值每个换行计 1 个字符：a\nb\nc 共 5 个字符。
    expect(
      validateFieldForSave(
        textareaField({ maxLength: 4, defaultValue: 'a\nb\nc' }),
      ),
    ).toEqual({ defaultValue: '默认值不能超过字数限制' });
    expect(
      validateFieldForSave(
        textareaField({ maxLength: 5, defaultValue: 'a\nb\nc' }),
      ),
    ).toEqual({});
  });

  it('1. 数值的整数位、小数与负数分级', () => {
    expect(
      validateFieldForSave(
        numberField({ intDigits: 2, allowDecimal: true, defaultValue: 100 }),
      ),
    ).toEqual({ defaultValue: '整数部分最多 2 位' });
    expect(
      validateFieldForSave(
        numberField({ intDigits: 2, allowDecimal: false, defaultValue: 1.5 }),
      ),
    ).toEqual({ defaultValue: '不允许小数' });
    expect(
      validateFieldForSave(
        numberField({ intDigits: 2, allowDecimal: true, defaultValue: 1.234 }),
      ),
    ).toEqual({ defaultValue: '最多 2 位小数' });
    expect(
      validateFieldForSave(
        numberField({
          intDigits: 2,
          allowDecimal: false,
          allowNegative: false,
          defaultValue: -5,
        }),
      ),
    ).toEqual({});
    expect(validateFieldForSave(numberField({ intDigits: 0 }))).toEqual({
      intDigits: '请输入 1–10 的整数',
    });
    expect(
      validateFieldForSave(numberField({ unit: '单'.repeat(33) })),
    ).toEqual({ unit: '单位最多 32 个字符' });
  });

  it('1. 日期「年月日」格式下带时分默认值报错', () => {
    const invalid = datetimeField({
      format: 'date',
      defaultValue: '2026-11-23 09:30:00',
    });
    expect(validateFieldForSave(invalid)).toEqual({
      defaultValue: '默认值与显示格式不符，请重新选择',
    });
    expect(
      validateFieldForSave({
        ...invalid,
        format: 'datetime',
      }),
    ).toEqual({});
    expect(
      validateFieldForSave({
        ...invalid,
        defaultValue: '2026-11-23 00:00:00',
      }),
    ).toEqual({});
  });

  it('1. 单据编号前后缀超长与变量组合不合法', () => {
    expect(
      validateFieldForSave(serialNoField({ prefix: '前'.repeat(33) })),
    ).toEqual({ prefix: '前缀可留空，填写时限 1 至 32 个字符' });
    expect(
      validateFieldForSave(serialNoField({ suffix: '后'.repeat(33) })),
    ).toEqual({ suffix: '后缀可留空，填写时限 1 至 32 个字符' });
    expect(validateFieldForSave(serialNoField({ vars: ['SEQ'] }))).toEqual({
      vars: '请保留序列号并至少选择一个日期变量',
    });
    expect(validateFieldForSave(serialNoField({ vars: ['Y', 'M'] }))).toEqual({
      vars: '请保留序列号并至少选择一个日期变量',
    });
    expect(validateFieldForSave(serialNoField({ prefix: 'SB-' }))).toEqual({});
  });

  it('1. 附件支持类型为空、地图两项同时开启报保存错误', () => {
    expect(validateFieldForSave(attachmentField({ accept: [] }))).toEqual({
      accept: '请至少选择一种支持类型',
    });
    expect(validateFieldForSave(attachmentField({ maxCount: 0 }))).toEqual({
      maxCount: '请输入 1–10 的整数',
    });
    expect(
      validateFieldForSave(mapField({ enablePoint: true, enableArea: true })),
    ).toEqual({ map: '标点与标范围只能启用一项' });
  });
});

describe('字段属性发布提醒（PRD 3.3、5.3、5.4）', () => {
  const form = formWith([]);

  it('2. 选择器：未选来源、来源停用、默认选项失效', () => {
    expect(validateFieldForPublish(selectField({}), form, ctxOf())).toEqual({
      sourceId: '请选择选项来源',
    });
    expect(
      validateFieldForPublish(
        selectField({ sourceId: 'src-disabled' }),
        form,
        ctxOf([disabledSource()]),
      ),
    ).toEqual({ sourceId: '选项来源已失效，请重新选择' });

    __resetStoreForTest();
    const sources = getState().platform.optionSources;
    expect(
      validateFieldForPublish(
        selectField({
          sourceId: 'src-equip-status',
          defaultOptionIds: ['oi-es-scrap'],
        }),
        form,
        ctxOf(sources),
      ),
    ).toEqual({ defaultOptionIds: '默认选项已失效，请重新选择' });
    expect(
      validateFieldForPublish(
        selectField({
          sourceId: 'src-equip-status',
          defaultOptionIds: ['oi-es-normal'],
        }),
        form,
        ctxOf(sources),
      ),
    ).toEqual({});
  });

  it('2. 日期范围：参考字段被删除或不存在时提示', () => {
    expect(
      validateFieldForPublish(datetimeField({}), formWith([]), ctxOf()),
    ).toEqual({});

    const reference = datetimeField({ id: 'fld-ref' });
    const self = datetimeField({
      id: 'fld-self',
      range: {
        min: {
          kind: 'field',
          fieldId: 'fld-ref',
          offset: { value: 0, unit: 'day' },
        },
        max: null,
      },
    });
    expect(
      validateFieldForPublish(self, formWith([reference, self]), ctxOf()),
    ).toEqual({});
    expect(
      validateFieldForPublish(
        self,
        formWith([{ ...reference, pendingDelete: true }, self]),
        ctxOf(),
      ),
    ).toEqual({
      range: '参考日期字段已不可用，请重选参考字段或修改取值范围',
    });
  });

  it('2. 数值负数默认值与地图两项都关闭', () => {
    expect(
      validateFieldForPublish(
        numberField({ allowNegative: false, defaultValue: -5 }),
        form,
        ctxOf(),
      ),
    ).toEqual({ defaultValue: '不允许负数' });
    expect(validateFieldForPublish(mapField({}), form, ctxOf())).toEqual({
      map: '请启用标点或标范围',
    });
  });

  it('3. L1 种子草稿（V2 快照）的发布提醒为空', async () => {
    __resetStoreForTest();
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    expect(
      validateFormFieldsForPublish(
        data.snapshot,
        getState().platform.optionSources,
      ),
    ).toEqual([]);
  });
});

describe('日期参考字段候选（PRD 3.3）', () => {
  it('4. 按画布顺序列出未停用、未删除的其他日期时间字段', () => {
    const a = datetimeField({ id: 'fld-a', name: 'A' });
    const b = datetimeField({ id: 'fld-b', name: 'B', status: 'disabled' });
    const c = datetimeField({ id: 'fld-c', name: 'C' });
    const text = textField({ id: 'fld-text' });
    const form = formWith([a, b, c, text]);
    expect(dateRefCandidates(form, 'fld-a').map((field) => field.id)).toEqual([
      'fld-c',
    ]);
  });
});

describe('字段属性并入保存校验（PRD 2.3）', () => {
  function input(snapshot: ConfigSnapshot) {
    return {
      snapshot,
      ledgerId: 'L1' as ID | null,
      menus: [],
      ledgers: [],
    };
  }

  it('10. 把 L1 某字段名改为空串后上报，已标记删除的字段不上报', async () => {
    __resetStoreForTest();
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = data.snapshot;
    const fields = Object.values(snapshot.form.fields);
    const nameField = fields.find((field) => field.name === '巡检点名称');
    const noteField = fields.find((field) => field.name === '备注');
    if (!nameField || !noteField) {
      throw new Error('L1 种子应有「巡检点名称」与「备注」字段');
    }
    nameField.name = '';
    const issues = validateFormForSave(input(snapshot));
    expect(issues).toContainEqual({
      tab: 'form',
      target: nameField.id,
      message: '请输入字段名称',
    });

    noteField.pendingDelete = true;
    noteField.name = '';
    const afterDelete = validateFormForSave(input(snapshot));
    expect(afterDelete.some((issue) => issue.target === noteField.id)).toBe(
      false,
    );
  });
});
