import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type { ConfigSnapshot, OptionSource, SelectField } from '../../types';
import {
  countCategories,
  effectiveCountScope,
  resolveCategoryNodes,
} from '../category';

const L1_AREA = 'fld-l1-area';

function l1Snapshot(): ConfigSnapshot {
  const ledger = createSeedState().ledgers.find((item) => item.id === 'L1');
  const version = ledger?.versions.find((item) => item.version === 2);
  if (!version) {
    throw new Error('种子缺少 L1 的 V2 版本');
  }
  return deepClone(version.snapshot);
}

function sources(): OptionSource[] {
  return deepClone(createSeedState().platform.optionSources);
}

describe('契约 v1.2 的数据迁移（种子）', () => {
  const result = createSeedState();

  it('6. schemaVersion 为 2，13 种业务来源均有示例', () => {
    expect(result.schemaVersion).toBe(2);
    const types = Object.keys(result.platform.businessData);
    expect(types).toHaveLength(13);
    for (const type of types) {
      const items =
        result.platform.businessData[
          type as keyof typeof result.platform.businessData
        ];
      // 区域复制字典的树，数量与字典一致；其余 12 种各 3～8 条。
      if (type !== 'area') {
        expect(items.length).toBeGreaterThanOrEqual(3);
        expect(items.length).toBeLessThanOrEqual(8);
      }
    }
    expect(result.platform.businessData.contractorCompany[0].label).toBe(
      '宁波安达工程有限公司',
    );
    expect(result.platform.businessData.mobileCamera[0].label).toBe(
      '移动布控球 01',
    );
    expect(result.platform.businessData.empCert[0].label).toContain(
      ' - 高压电工作业证',
    );
  });

  it('6. 区域业务数据复制 src-area 字典的树，id 加 area- 前缀', () => {
    const dict = result.platform.optionSources.find(
      (item) => item.id === 'src-area',
    );
    const area = result.platform.businessData.area;
    expect(area).toHaveLength(dict?.items.length ?? -1);
    for (const item of area) {
      expect(item.id.startsWith('area-')).toBe(true);
      expect(item.parentId === null || item.parentId.startsWith('area-')).toBe(
        true,
      );
    }
    const lng = area.find((item) => item.label === 'LNG罐区');
    expect(lng?.parentId).toBe('area-oi-area-prod');
  });

  it('6. L1「所属区域」迁移为 dict，选择方式与原字典一致', () => {
    const snapshot = l1Snapshot();
    const field = snapshot.form.fields[L1_AREA];
    if (field?.type !== 'select') {
      throw new Error('L1 缺少所属区域选择器');
    }
    const areaSource = sources().find((item) => item.id === 'src-area');
    expect(field.sourceType).toBe('dict');
    expect(field.sourceId).toBe('src-area');
    expect(field.selectMode).toBe(areaSource?.selectMode);
    expect(field.customOptions).toEqual([]);
    expect(field.personRange).toBeNull();
    expect(field.deptRange).toBeNull();
    expect(field.logicRules).toEqual([]);
  });

  it('6. L1 的 25 条记录分类计数不变（全部 25、未分类 5）', () => {
    const snapshot = l1Snapshot();
    const resolved = resolveCategoryNodes(snapshot, sources());
    expect(resolved).not.toBeNull();
    if (!resolved) {
      return;
    }
    const config = snapshot.list.category;
    if (!config) {
      throw new Error('L1 缺少分类配置');
    }
    const scope = effectiveCountScope(config, resolved.hierarchical);
    const records = createSeedState().records.filter(
      (record) => record.ledgerId === 'L1' && !record.deleted,
    );
    const counts = countCategories(records, resolved, scope);
    expect(counts.all).toBe(25);
    expect(counts.uncategorized).toBe(5);
  });

  it('6. L3 草稿：隐患等级为自定义单选，逻辑表单指向挂牌督办单位', () => {
    const ledger = result.ledgers.find((item) => item.id === 'L3');
    const level = ledger?.draft?.form.fields['fld-l3-hazard-level'];
    if (level?.type !== 'select') {
      throw new Error('L3 缺少隐患等级');
    }
    expect(level.sourceType).toBe('custom');
    expect(level.selectMode).toBe('single');
    expect(level.customOptions.map((option) => option.label)).toEqual([
      '一般隐患',
      '重大隐患',
    ]);
    expect(level.logicRules).toHaveLength(1);
    expect(level.logicRules[0].targetFieldIds).toEqual([
      'fld-l3-supervise-unit',
    ]);
    const supervise = ledger?.draft?.form.fields['fld-l3-supervise-unit'];
    expect(supervise?.type).toBe('text');

    const rectify = ledger?.draft?.form.fields['fld-l3-rectify-mode'];
    expect((rectify as SelectField | undefined)?.sourceType).toBe('dict');
  });
});
