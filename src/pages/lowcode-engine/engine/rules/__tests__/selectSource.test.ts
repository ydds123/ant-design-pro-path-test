import { SELECT_SOURCE_TYPES } from '../../constants';
import { createSeedState } from '../../seed';
import type {
  CustomOption,
  OptionSource,
  SelectField,
  SelectSourceType,
} from '../../types';
import {
  canHaveDefault,
  canHaveRules,
  emptySelectSourceCtx,
  type SelectSourceCtx,
  selectCandidates,
  selectModeLocked,
  selectSourceKey,
} from '../selectSource';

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

function seedCtx(): SelectSourceCtx {
  const state = createSeedState();
  return {
    optionSources: state.platform.optionSources,
    businessData: state.platform.businessData,
    users: state.platform.users,
    depts: state.platform.depts,
    roles: state.platform.roles,
  };
}

function selectField(
  sourceType: SelectSourceType | null,
  overrides: Partial<SelectField> = {},
): SelectField {
  return {
    ...BASE,
    id: 'fld-select',
    type: 'select',
    name: '选择器',
    sourceType,
    sourceId: sourceType === 'dict' ? 'src-equip-status' : null,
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

function customOptions(): CustomOption[] {
  return [
    { id: 'co-a', label: '一般隐患', order: 20, enabled: true },
    { id: 'co-b', label: '重大隐患', order: 10, enabled: true },
    { id: 'co-c', label: '已停用项', order: 30, enabled: false },
  ];
}

/** 13 种业务来源里逐个取第一项的名称，验证候选取自 platform.businessData。 */
function businessFirstLabels(ctx: SelectSourceCtx): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [type, items] of Object.entries(ctx.businessData)) {
    result[type] = items[0]?.label ?? '';
  }
  return result;
}

describe('selectCandidates（契约 v1.2）', () => {
  const ctx = seedCtx();

  it('1. 17 种来源各能解析出候选', () => {
    const firstLabels = businessFirstLabels(ctx);
    expect(SELECT_SOURCE_TYPES).toHaveLength(17);
    for (const option of SELECT_SOURCE_TYPES) {
      const field = selectField(option.type, {
        customOptions: customOptions(),
      });
      const { items } = selectCandidates(field, ctx);
      expect(items.length).toBeGreaterThan(0);
      if (
        option.type !== 'custom' &&
        option.type !== 'dict' &&
        option.type !== 'employee' &&
        option.type !== 'dept'
      ) {
        expect(items[0].label).toBe(firstLabels[option.type]);
      }
    }
  });

  it('1. 自定义选项只列启用的，按 order 升序', () => {
    const field = selectField('custom', { customOptions: customOptions() });
    const { items, hierarchical } = selectCandidates(field, ctx);
    expect(hierarchical).toBe(false);
    expect(items.map((item) => item.id)).toEqual(['co-b', 'co-a']);
  });

  it('1. 数据字典取有效项并沿用字典层级', () => {
    const areaField = selectField('dict', { sourceId: 'src-area' });
    const area = selectCandidates(areaField, ctx);
    expect(area.hierarchical).toBe(true);
    expect(area.items.map((item) => item.label)).not.toContain('空压站');

    const status = selectCandidates(selectField('dict'), ctx);
    expect(status.hierarchical).toBe(false);
    expect(status.items.map((item) => item.label)).toEqual([
      '正常',
      '维修中',
      '停用',
    ]);
  });

  it('1. 企业员工按部门（含下级）或角色过滤，按部门树展示', () => {
    const all = selectCandidates(selectField('employee'), ctx);
    expect(all.hierarchical).toBe(true);
    expect(all.items.filter((item) => item.selectable)).toHaveLength(7);
    expect(
      all.items.some((item) => item.id === 'd-it' && !item.selectable),
    ).toBe(true);

    const byDept = selectCandidates(
      selectField('employee', {
        personRange: { deptIds: ['d-prod'], roleIds: [] },
      }),
      ctx,
    );
    expect(
      byDept.items.filter((item) => item.selectable).map((item) => item.id),
    ).toEqual(['u-lisi2', 'u-wangwu']);

    const byRole = selectCandidates(
      selectField('employee', {
        personRange: { deptIds: [], roleIds: ['r-admin'] },
      }),
      ctx,
    );
    expect(
      byRole.items.filter((item) => item.selectable).map((item) => item.id),
    ).toEqual(['u-zhaoliu']);
  });

  it('1. 企业部门范围只保留所选部门，不自动含下级', () => {
    const all = selectCandidates(selectField('dept'), ctx);
    expect(all.hierarchical).toBe(true);
    expect(all.items.map((item) => item.id)).toEqual([
      'd-root',
      'd-equip',
      'd-power',
      'd-prod',
      'd-safe',
      'd-it',
    ]);

    const ranged = selectCandidates(
      selectField('dept', { deptRange: { deptIds: ['d-prod'] } }),
      ctx,
    );
    expect(
      ranged.items.filter((item) => item.selectable).map((item) => item.id),
    ).toEqual(['d-prod']);
    expect(ranged.items.some((item) => item.id === 'd-power')).toBe(false);
  });

  it('1. 停用的自定义选项不在候选里', () => {
    const custom = selectCandidates(
      selectField('custom', { customOptions: customOptions() }),
      ctx,
    );
    expect(custom.items.map((item) => item.label)).not.toContain('已停用项');
  });

  it('1. 区域来自业务数据且为层级数据', () => {
    const area = selectCandidates(selectField('area'), ctx);
    expect(area.hierarchical).toBe(true);
    expect(area.items.every((item) => item.id.startsWith('area-'))).toBe(true);
    expect(area.items.map((item) => item.label)).toContain('LNG罐区');
  });
});

describe('selectSourceKey（契约 OptionRef.sourceId 规则）', () => {
  it('2. custom 为 custom:{fieldId}，dict 为字典 id，其余为类型名', () => {
    expect(selectSourceKey(selectField('custom'))).toBe('custom:fld-select');
    expect(selectSourceKey(selectField('dict'))).toBe('src-equip-status');
    expect(selectSourceKey(selectField('employee'))).toBe('employee');
    expect(selectSourceKey(selectField('area'))).toBe('area');
    expect(selectSourceKey(selectField('deptOrCompany'))).toBe('deptOrCompany');
    expect(selectSourceKey(selectField(null))).toBeNull();
  });
});

describe('来源能力（契约 v1.2）', () => {
  it('默认选项、条件默认与选择方式锁定按类型开放', () => {
    expect(canHaveDefault('custom')).toBe(true);
    expect(canHaveDefault('dict')).toBe(true);
    expect(canHaveDefault('analysisObject')).toBe(true);
    expect(canHaveDefault('analysisUnit')).toBe(true);
    expect(canHaveDefault('measure')).toBe(true);
    expect(canHaveDefault('employee')).toBe(false);
    expect(canHaveRules('custom')).toBe(true);
    expect(canHaveRules('dict')).toBe(true);
    expect(canHaveRules('area')).toBe(false);
    expect(selectModeLocked('area')).toBe('single');
    expect(selectModeLocked('custom')).toBeNull();
    expect(emptySelectSourceCtx().businessData.area).toEqual([]);
  });
});

describe('未选来源的兜底', () => {
  it('sourceType 为 null 时没有候选，来源键为空', () => {
    const field = selectField(null);
    expect(selectCandidates(field, seedCtx()).items).toEqual([]);
    expect(selectSourceKey(field)).toBeNull();
  });

  it('数据字典不存在或停用时没有候选', () => {
    const disabledSource: OptionSource = {
      id: 'src-off',
      name: '停用字典',
      kind: 'dict',
      selectMode: 'single',
      hierarchical: false,
      enabled: false,
      items: [
        {
          id: 'oi-x',
          label: 'X',
          parentId: null,
          order: 10,
          enabled: true,
          selectable: true,
        },
      ],
    };
    const ctx = { ...seedCtx(), optionSources: [disabledSource] };
    expect(
      selectCandidates(selectField('dict', { sourceId: 'src-off' }), ctx).items,
    ).toEqual([]);
    expect(
      selectCandidates(selectField('dict', { sourceId: 'src-none' }), ctx)
        .items,
    ).toEqual([]);
  });
});
