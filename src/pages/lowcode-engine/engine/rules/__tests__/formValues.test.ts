import { deepClone } from '../../clone';
import { __resetStoreForTest, getState } from '../../store';
import type {
  AttachmentField,
  DateTimeField,
  FieldConfig,
  FormConfig,
  MapField,
  NumberField,
  OptionSource,
  RichTextField,
  SelectField,
  SerialNoField,
  SystemField,
  TextareaField,
  TextField,
} from '../../types';
import {
  initialValues,
  normalizeFormValues,
  validateFormValues,
  visibleFormLayout,
} from '../formValues';

const NOW = '2026-12-10 10:00:00';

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
    accept: ['PDF'],
    forcePhoto: false,
    displayImages: true,
    ...overrides,
  };
}

function richTextField(overrides: Partial<RichTextField>): RichTextField {
  return {
    ...BASE,
    id: 'fld-rich',
    type: 'richText',
    ...overrides,
  };
}

function mapField(overrides: Partial<MapField>): MapField {
  return {
    ...BASE,
    id: 'fld-map',
    type: 'map',
    widthRatio: 100,
    enablePoint: true,
    enableArea: false,
    ...overrides,
  };
}

function systemField(overrides: Partial<SystemField>): SystemField {
  return {
    ...BASE,
    id: 'fld-system',
    type: 'system',
    binding: { kind: 'system', systemKey: 'id' },
    systemKey: 'id',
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

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-basic',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function l1V2Form(): FormConfig {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  const version = ledger?.versions.find((item) => item.version === 2);
  if (!version) {
    throw new Error('seed 缺少 L1 V2');
  }
  return version.snapshot.form;
}

function seedOptionSources(): OptionSource[] {
  return getState().platform.optionSources;
}

describe('1. visibleFormLayout', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('L1 V2：一个「基本信息」分组，按画布顺序含六个字段', () => {
    const layout = visibleFormLayout(l1V2Form());
    expect(layout).toHaveLength(1);
    const group = layout[0];
    expect(group.kind).toBe('group');
    if (group.kind !== 'group') {
      return;
    }
    expect(group.name).toBe('基本信息');
    expect(group.fields.map((field) => field.name)).toEqual([
      '巡检点名称',
      '所属区域',
      '巡检周期',
      '启用日期',
      '备注',
      '最近编辑时间',
    ]);
  });

  it('停用字段后它从分组中消失', () => {
    const form = deepClone(l1V2Form());
    const target = form.fields['fld-l1-area'];
    if (!target) {
      throw new Error('缺少所属区域字段');
    }
    target.status = 'disabled';
    const layout = visibleFormLayout(form);
    const group = layout[0];
    if (group.kind !== 'group') {
      throw new Error('应仍为分组');
    }
    expect(group.fields.map((field) => field.name)).not.toContain('所属区域');
    expect(group.fields).toHaveLength(5);
  });

  it('分组内字段全部停用时整组不出现', () => {
    const form = deepClone(l1V2Form());
    for (const field of Object.values(form.fields)) {
      field.status = 'disabled';
    }
    expect(visibleFormLayout(form)).toEqual([]);
  });
});

describe('2. initialValues', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('文本默认值、数值默认值带入；节点取值的日期不带入手动默认值', () => {
    const form = formOf([
      textField({ id: 'fld-name', name: '巡检点名称', defaultValue: '一号泵' }),
      numberField({ id: 'fld-num', name: '数量', defaultValue: 5 }),
      datetimeField({
        id: 'fld-date',
        name: '启用日期',
        valueDefault: { mode: 'node', nodeId: 'wf-start' },
        defaultValue: '2026-11-23 00:00:00',
      }),
    ]);
    const values = initialValues(form, seedOptionSources());
    expect(values['fld-name']).toBe('一号泵');
    expect(values['fld-num']).toBe(5);
    expect(values['fld-date']).toBeNull();
  });

  it('选择器默认项指向停用项时不带入', () => {
    const form = formOf([
      selectField({
        id: 'fld-status',
        name: '设备状态',
        sourceId: 'src-equip-status',
        defaultOptionIds: ['oi-es-scrap'],
      }),
    ]);
    expect(initialValues(form, seedOptionSources())['fld-status']).toBeNull();
  });

  it('选择器默认项指向有效项时转成 OptionRef', () => {
    const form = formOf([
      selectField({
        id: 'fld-status',
        name: '设备状态',
        sourceId: 'src-equip-status',
        defaultOptionIds: ['oi-es-normal'],
      }),
    ]);
    expect(initialValues(form, seedOptionSources())['fld-status']).toEqual([
      { sourceId: 'src-equip-status', id: 'oi-es-normal', label: '正常' },
    ]);
  });
});

describe('3. normalizeFormValues', () => {
  const form = formOf([
    textField({ id: 'fld-text' }),
    textareaField({ id: 'fld-textarea' }),
    datetimeField({ id: 'fld-date', format: 'date' }),
  ]);

  it('单行文本去掉首尾空白', () => {
    expect(
      normalizeFormValues(form, { 'fld-text': '  a  ' }, 'create')['fld-text'],
    ).toBe('a');
  });

  it('处理后为空的文本存 null', () => {
    expect(
      normalizeFormValues(form, { 'fld-text': '   ' }, 'create')['fld-text'],
    ).toBeNull();
  });

  it('多行文本去首尾空白与首尾空行', () => {
    expect(
      normalizeFormValues(form, { 'fld-textarea': '\n\n a\nb \n' }, 'create')[
        'fld-textarea'
      ],
    ).toBe('a\nb');
  });

  it('新增时「年月日」字段截掉时分，编辑时保持不变', () => {
    const values = { 'fld-date': '2026-11-23 09:30:00' };
    expect(normalizeFormValues(form, values, 'create')['fld-date']).toBe(
      '2026-11-23 00:00:00',
    );
    expect(normalizeFormValues(form, values, 'edit')['fld-date']).toBe(
      '2026-11-23 09:30:00',
    );
  });
});

describe('4. validateFormValues', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('必填为空：文本、选择器、附件、富文本、地图各报对应文案', () => {
    const form = formOf([
      textField({ id: 'fld-name', name: '巡检点名称', required: true }),
      selectField({ id: 'fld-area', name: '所属区域', required: true }),
      attachmentField({ id: 'fld-file', name: '附件', required: true }),
      richTextField({ id: 'fld-rich', name: '富文本', required: true }),
      mapField({ id: 'fld-map', name: '作业位置', required: true }),
    ]);
    const errors = validateFormValues(
      form,
      {
        'fld-name': '  ',
        'fld-area': [],
        'fld-file': [],
        'fld-rich': '<p></p>',
        'fld-map': null,
      },
      { mode: 'create', optionSources: seedOptionSources() },
    );
    expect(errors['fld-name']).toBe('请输入巡检点名称');
    expect(errors['fld-area']).toBe('请选择所属区域');
    expect(errors['fld-file']).toBe('请上传附件');
    expect(errors['fld-rich']).toBe('请输入富文本');
    expect(errors['fld-map']).toBe('请在地图上标点');
  });

  it('字数超限、数值整数位超限、多选不设数量上限、选项失效', () => {
    const form = formOf([
      textField({ id: 'fld-name', name: '名称', maxLength: 5 }),
      numberField({ id: 'fld-count', name: '巡检次数', intDigits: 2 }),
      selectField({
        id: 'fld-type',
        name: '设备类型',
        sourceId: 'src-equip-type',
      }),
      selectField({
        id: 'fld-status',
        name: '设备状态',
        sourceId: 'src-equip-status',
      }),
    ]);
    const errors = validateFormValues(
      form,
      {
        'fld-name': '123456',
        'fld-count': 123,
        'fld-type': [
          { sourceId: 'src-equip-type', id: 'oi-et-pump', label: '消防泵' },
          { sourceId: 'src-equip-type', id: 'oi-et-comp', label: '压缩机' },
          { sourceId: 'src-equip-type', id: 'oi-et-tank', label: '储罐' },
          { sourceId: 'src-equip-type', id: 'oi-et-heat', label: '换热器' },
        ],
        'fld-status': [
          { sourceId: 'src-equip-status', id: 'oi-es-scrap', label: '已报废' },
        ],
      },
      { mode: 'create', optionSources: seedOptionSources() },
    );
    expect(errors['fld-name']).toBe('名称最多 5 个字符');
    expect(errors['fld-count']).toBe(
      '巡检次数须为\u221299 至 99 的整数，请修改后再保存',
    );
    // v1.2 起选择器不设数量上限。
    expect(errors['fld-type']).toBeUndefined();
    expect(errors['fld-status']).toBe('设备状态的选项已失效，请重新选择');
  });

  it('附件格式不符、超过 20 MB、超过数量上限', () => {
    const form = formOf([
      attachmentField({
        id: 'fld-ext',
        name: '资料',
        accept: ['PDF'],
      }),
      attachmentField({
        id: 'fld-size',
        name: '大文件',
        accept: ['PDF'],
      }),
      attachmentField({
        id: 'fld-count',
        name: '附件',
        maxCount: 1,
        accept: ['PDF'],
      }),
    ]);
    const errors = validateFormValues(
      form,
      {
        'fld-ext': [
          { id: 'att-1', fileName: '照片.png', ext: 'PNG', size: 1024 },
        ],
        'fld-size': [
          {
            id: 'att-2',
            fileName: 'big.pdf',
            ext: 'PDF',
            size: 20 * 1024 * 1024 + 1,
          },
        ],
        'fld-count': [
          { id: 'att-3', fileName: 'a.pdf', ext: 'PDF', size: 1024 },
          { id: 'att-4', fileName: 'b.pdf', ext: 'PDF', size: 1024 },
        ],
      },
      { mode: 'create', optionSources: seedOptionSources() },
    );
    expect(errors['fld-ext']).toBe('不支持该文件格式，请选择支持的文件');
    expect(errors['fld-size']).toBe('文件超过单件大小限制，请重新选择');
    expect(errors['fld-count']).toBe('最多可上传 1 个文件，请减少后再提交');
  });

  it('停用字段即使必填也不报；系统字段、单据编号不报', () => {
    const form = formOf([
      textField({
        id: 'fld-disabled',
        name: '已停用字段',
        required: true,
        status: 'disabled',
      }),
      systemField({ id: 'fld-system', required: true }),
      serialNoField({ id: 'fld-serial', required: true }),
    ]);
    expect(
      validateFormValues(form, {}, { mode: 'create', optionSources: [] }),
    ).toEqual({});
  });

  it('编辑旧记录：必填字段为空同样报错', () => {
    const form = formOf([
      textField({ id: 'fld-name', name: '巡检点名称', required: true }),
    ]);
    const errors = validateFormValues(
      form,
      { 'fld-name': null },
      { mode: 'edit', optionSources: [] },
    );
    expect(errors['fld-name']).toBe('请输入巡检点名称');
  });

  it('标范围少于 3 个点报错', () => {
    const form = formOf([
      mapField({
        id: 'fld-area',
        name: '作业范围',
        required: true,
        enablePoint: false,
        enableArea: true,
      }),
    ]);
    const errors = validateFormValues(
      form,
      {
        'fld-area': {
          mode: 'area',
          points: [
            { x: 0.1, y: 0.1 },
            { x: 0.2, y: 0.2 },
          ],
        },
      },
      { mode: 'create', optionSources: [] },
    );
    expect(errors['fld-area']).toBe('作业范围的范围至少需要 3 个点');
  });
});
