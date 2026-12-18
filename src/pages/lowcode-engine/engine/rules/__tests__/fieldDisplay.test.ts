import { __resetStoreForTest, getState } from '../../store';
import type {
  AttachmentField,
  DateTimeField,
  MapField,
  NumberField,
  RichTextField,
  SelectField,
  TextField,
} from '../../types';
import { formatFieldValue, formatSystemValue } from '../fieldDisplay';

const BASE = {
  name: '字段',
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
    columnStatus: 'pending' as const,
  },
};

function ctx(currentVersion = 2) {
  const state = getState();
  return {
    users: state.platform.users,
    depts: state.platform.depts,
    currentVersion,
  };
}

describe('5. formatFieldValue', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('数值带单位，负数用 U+2212', () => {
    const number: NumberField = {
      ...BASE,
      id: 'fld-number',
      type: 'number',
      intDigits: 10,
      unit: 'MPa',
      allowDecimal: true,
      allowNegative: true,
      defaultValue: null,
    };
    expect(formatFieldValue(number, 0.65, ctx())).toBe('0.65 MPa');
    expect(formatFieldValue({ ...number, unit: '℃' }, -5, ctx())).toBe(
      '\u22125 ℃',
    );
    expect(formatFieldValue({ ...number, unit: '' }, -5, ctx())).toBe(
      '\u22125',
    );
  });

  it('多选两项用「、」连接', () => {
    const select: SelectField = {
      ...BASE,
      id: 'fld-status',
      type: 'select',
      sourceType: 'dict',
      sourceId: 'src-equip-status',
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
    const value = [
      { sourceId: 'src-equip-status', id: 'oi-es-normal', label: '正常' },
      { sourceId: 'src-equip-status', id: 'oi-es-repair', label: '维修中' },
    ];
    expect(formatFieldValue(select, value, ctx())).toBe('正常、维修中');
  });

  it('附件显示数量，空值显示「—」', () => {
    const attachment: AttachmentField = {
      ...BASE,
      id: 'fld-file',
      type: 'attachment',
      maxCount: 10,
      accept: ['PDF'],
      forcePhoto: false,
      displayImages: true,
    };
    expect(
      formatFieldValue(
        attachment,
        [
          { id: 'att-1', fileName: 'a.pdf', ext: 'PDF', size: 1 },
          { id: 'att-2', fileName: 'b.pdf', ext: 'PDF', size: 1 },
          { id: 'att-3', fileName: 'c.pdf', ext: 'PDF', size: 1 },
        ],
        ctx(),
      ),
    ).toBe('3 个附件');
    expect(formatFieldValue(attachment, null, ctx())).toBe('—');
  });

  it('日期两种格式', () => {
    const date: DateTimeField = {
      ...BASE,
      id: 'fld-date',
      type: 'datetime',
      format: 'date',
      range: { min: null, max: null },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    };
    expect(formatFieldValue(date, '2026-11-23 00:00:00', ctx())).toBe(
      '2026-11-23',
    );
    expect(
      formatFieldValue(
        { ...date, format: 'datetime' },
        '2026-11-23 09:30:00',
        ctx(),
      ),
    ).toBe('2026-11-23 09:30');
  });

  it('富文本去标签，超过 50 字截断加「…」；地图显示已标点/已标范围；文本显示原文', () => {
    const rich: RichTextField = { ...BASE, id: 'fld-rich', type: 'richText' };
    expect(formatFieldValue(rich, '<p>泵体无渗漏</p>', ctx())).toBe(
      '泵体无渗漏',
    );
    const long =
      '<p>01234567890123456789012345678901234567890123456789012345</p>';
    expect(formatFieldValue(rich, long, ctx())).toBe(
      '01234567890123456789012345678901234567890123456789…',
    );
    const map: MapField = {
      ...BASE,
      id: 'fld-map',
      type: 'map',
      widthRatio: 100,
      enablePoint: true,
      enableArea: true,
    };
    expect(
      formatFieldValue(
        map,
        { mode: 'point', points: [{ x: 0.5, y: 0.5 }] },
        ctx(),
      ),
    ).toBe('已标点');
    expect(
      formatFieldValue(
        map,
        {
          mode: 'area',
          points: [
            { x: 0.1, y: 0.1 },
            { x: 0.2, y: 0.2 },
            { x: 0.3, y: 0.1 },
          ],
        },
        ctx(),
      ),
    ).toBe('已标范围');
    const text: TextField = {
      ...BASE,
      id: 'fld-text',
      type: 'text',
      maxLength: 32,
      defaultValue: '',
      unique: false,
    };
    expect(formatFieldValue(text, '一号消防泵', ctx())).toBe('一号消防泵');
    expect(formatFieldValue(text, '', ctx())).toBe('—');
  });
});

describe('6. formatSystemValue', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('数据版本显示 V号与当前/历史，未写入显示 —；创建人显示姓名', () => {
    const state = getState();
    const v1 = state.records.find(
      (record) => record.ledgerId === 'L1' && record.sys.version === 1,
    );
    const v2 = state.records.find(
      (record) => record.ledgerId === 'L1' && record.sys.version === 2,
    );
    if (!v1 || !v2) {
      throw new Error('seed 缺少 L1 的 V1/V2 记录');
    }
    expect(formatSystemValue('version', v1, ctx(2))).toBe('V1 · 历史');
    expect(formatSystemValue('version', v2, ctx(2))).toBe('V2 · 当前');
    expect(formatSystemValue('createBy', v1, ctx(2))).toBe('李四');
    expect(formatSystemValue('createDept', v1, ctx(2))).toBe('设备部');
  });

  it('record 为 null 时全部为「—」', () => {
    expect(formatSystemValue('id', null, ctx())).toBe('—');
    expect(formatSystemValue('businessNo', null, ctx())).toBe('—');
    expect(formatSystemValue('version', null, ctx())).toBe('—');
  });
});
