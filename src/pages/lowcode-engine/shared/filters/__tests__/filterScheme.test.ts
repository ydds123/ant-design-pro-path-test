import type { FilterValue } from '../../../engine/serviceContract';
import type {
  CategoryTreeField,
  FormConfig,
  SelectField,
} from '../../../engine/types';
import {
  activeFilterEntries,
  describeFilterValue,
  type FilterLabelContext,
  type FilterSchemeEntry,
  isFilterValueEmpty,
  mergeFilterValues,
  omitFilterValue,
  splitFilterEntries,
  validateFilterEntries,
  validateFilterValue,
} from '../filterScheme';
import type { FilterSpec } from '../filterSpec';

const textSpec: FilterSpec = {
  kind: 'containsText',
  label: '名称',
  placeholder: '请输入名称关键词',
};

describe('UX6 筛选区方案 A 规则', () => {
  const makeEntries = (count: number): FilterSchemeEntry[] =>
    Array.from({ length: count }, (_, index) => ({
      key: `e${index + 1}`,
      label: `条件${index + 1}`,
      controlId: `lc-filter-e${index + 1}`,
      tagText: (value: FilterValue) =>
        value.kind === 'text' ? value.keyword : '',
    }));

  it('第一行最多 3 个筛选项，其余进入更多筛选', () => {
    const entries = makeEntries(5);
    const { primary, more } = splitFilterEntries(entries);
    expect(primary.map((entry) => entry.key)).toEqual(['e1', 'e2', 'e3']);
    expect(more.map((entry) => entry.key)).toEqual(['e4', 'e5']);
    expect(splitFilterEntries(makeEntries(2)).more).toEqual([]);
  });

  it('数值、日期区间校验沿用原查询区提示', () => {
    expect(
      validateFilterValue(
        { kind: 'numberRange', label: '温度', placeholder: '' },
        { kind: 'numberRange', min: 10, max: 5 },
      ),
    ).toBe('最小值不能大于最大值');
    expect(
      validateFilterValue(
        { kind: 'dateRange', label: '日期', placeholder: '' },
        { kind: 'dateRange', start: '2026-12-10', end: '2026-12-01' },
      ),
    ).toBe('开始日期不能晚于结束日期');
    expect(
      validateFilterValue(
        { kind: 'dateTimeRange', label: '时间', placeholder: '' },
        {
          kind: 'dateRange',
          start: '2026-12-10 10:00',
          end: '2026-12-10 09:00',
        },
      ),
    ).toBe('开始时间不能晚于结束时间');

    const entries = makeEntries(1);
    entries[0].validate = () => '校验失败';
    expect(
      validateFilterEntries(entries, {
        e1: { kind: 'text', keyword: 'abc' },
      }),
    ).toEqual({ e1: '校验失败' });
    expect(validateFilterEntries(entries, {})).toEqual({});
  });

  it('浮层「确定」只合并浮层内条件；移除单个条件与清空', () => {
    const base: Record<string, FilterValue> = {
      e1: { kind: 'text', keyword: '保留' },
      e4: { kind: 'text', keyword: '旧值' },
    };
    const draft: Record<string, FilterValue> = {
      e1: { kind: 'text', keyword: '草稿不影响主区' },
      e4: { kind: 'text', keyword: '新值' },
      e5: { kind: 'text', keyword: '新增' },
    };
    expect(mergeFilterValues(base, draft, ['e4', 'e5'])).toEqual({
      e1: { kind: 'text', keyword: '保留' },
      e4: { kind: 'text', keyword: '新值' },
      e5: { kind: 'text', keyword: '新增' },
    });
    expect(
      mergeFilterValues(base, { e4: { kind: 'text', keyword: '  ' } }, ['e4']),
    ).toEqual({ e1: { kind: 'text', keyword: '保留' } });
    expect(omitFilterValue(base, 'e1')).toEqual({
      e4: { kind: 'text', keyword: '旧值' },
    });
  });

  it('已生效条件按筛选项顺序生成 Tag，空值不显示', () => {
    const entries = makeEntries(4);
    const tags = activeFilterEntries(entries, {
      e3: { kind: 'text', keyword: '第三个' },
      e1: { kind: 'text', keyword: '第一个' },
      e2: { kind: 'text', keyword: '   ' },
    });
    expect(tags.map((tag) => `${tag.entry.key}:${tag.text}`)).toEqual([
      'e1:第一个',
      'e3:第三个',
    ]);
    expect(isFilterValueEmpty({ kind: 'options', ids: [] })).toBe(true);
    expect(isFilterValueEmpty({ kind: 'numberRange' })).toBe(true);
    expect(isFilterValueEmpty({ kind: 'numberRange', min: 0 })).toBe(false);
  });

  it('Tag 值文案覆盖文本、数值、日期与选项来源', () => {
    const selectField: SelectField = {
      id: 'f-select',
      name: '所属区域',
      type: 'select',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-18 09:00:00',
      binding: { kind: 'column', column: 'f_select', columnStatus: 'ready' },
      sourceType: 'dict',
      sourceId: 'src-area',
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
    const categoryField: CategoryTreeField = {
      id: 'f-category',
      name: '分类',
      type: 'categoryTree',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-18 09:00:00',
      binding: { kind: 'column', column: 'f_category', columnStatus: 'ready' },
      nodes: [{ id: 'n1', label: '安全', parentId: null, order: 10 }],
      defaultOptionIds: [],
      conditionalDefaults: [],
      requiredLockedByCategory: false,
      requiredBeforeLock: false,
    };
    const form: FormConfig = {
      canvas: [
        {
          kind: 'group',
          id: 'g1',
          name: '基本信息',
          fieldIds: ['f-select', 'f-category'],
        },
      ],
      fields: {
        'f-select': selectField,
        'f-category': categoryField,
      },
    };
    const ctx: FilterLabelContext = {
      form,
      optionSources: [
        {
          id: 'src-area',
          name: '区域',
          kind: 'dict',
          selectMode: 'single',
          hierarchical: false,
          enabled: true,
          items: [
            {
              id: 'oi-lng',
              label: 'LNG罐区',
              parentId: null,
              order: 10,
              enabled: true,
              selectable: true,
            },
          ],
        },
      ],
      users: [],
      depts: [],
    };
    expect(
      describeFilterValue(textSpec, { kind: 'text', keyword: ' 名称 ' }, ctx),
    ).toBe('名称');
    expect(
      describeFilterValue(
        { kind: 'numberRange', label: '温度', placeholder: '' },
        { kind: 'numberRange', min: 1, max: 9 },
        ctx,
      ),
    ).toBe('1 ~ 9');
    expect(
      describeFilterValue(
        { kind: 'dateRange', label: '日期', placeholder: '' },
        {
          kind: 'dateRange',
          start: '2026-12-01 00:00:00',
          end: '2026-12-18 00:00:00',
        },
        ctx,
      ),
    ).toBe('2026-12-01 ~ 2026-12-18');
    expect(
      describeFilterValue(
        {
          kind: 'options',
          label: '所属区域',
          placeholder: '',
          fieldId: 'f-select',
        },
        { kind: 'options', ids: ['oi-lng'] },
        ctx,
      ),
    ).toBe('LNG罐区');
    expect(
      describeFilterValue(
        {
          kind: 'options',
          label: '分类',
          placeholder: '',
          fieldId: 'f-category',
        },
        { kind: 'options', ids: ['n1'] },
        ctx,
      ),
    ).toBe('安全');
  });
});
