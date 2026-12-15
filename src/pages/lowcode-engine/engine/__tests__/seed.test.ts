import { SYSTEM_FIELDS } from '../constants';
import { createSeedState } from '../seed';

describe('种子数据', () => {
  const seed = createSeedState();

  it('基础数量：5 个台账、231 条记录、6 个选项来源、6 个用户、4 个角色', () => {
    expect(seed.ledgers).toHaveLength(5);
    expect(seed.records).toHaveLength(231);
    expect(seed.platform.optionSources).toHaveLength(6);
    expect(seed.platform.users).toHaveLength(6);
    expect(seed.platform.roles).toHaveLength(4);
  });

  it('Web 与 APP 菜单的 counterpartId 双向闭合', () => {
    const byId = new Map(seed.platform.menus.map((menu) => [menu.id, menu]));
    const webWithCounterpart = seed.platform.menus.filter(
      (menu) => menu.terminal === 'web' && menu.counterpartId,
    );
    expect(webWithCounterpart.length).toBeGreaterThan(0);
    for (const menu of webWithCounterpart) {
      const counterpart = byId.get(menu.counterpartId as string);
      expect(counterpart).toBeDefined();
      expect(counterpart?.terminal).toBe('app');
      expect(counterpart?.counterpartId).toBe(menu.id);
    }
    const appWithCounterpart = seed.platform.menus.filter(
      (menu) => menu.terminal === 'app' && menu.counterpartId,
    );
    for (const menu of appWithCounterpart) {
      const counterpart = byId.get(menu.counterpartId as string);
      expect(counterpart).toBeDefined();
      expect(counterpart?.terminal).toBe('web');
      expect(counterpart?.counterpartId).toBe(menu.id);
    }
  });

  it('L1 的 V1、V2 快照引用自洽', () => {
    const ledger = seed.ledgers.find((item) => item.code === 'LDG0001');
    expect(ledger).toBeDefined();
    expect(ledger?.versions.map((version) => version.version)).toEqual([1, 2]);

    for (const published of ledger?.versions ?? []) {
      const { fields } = published.snapshot.form;
      for (const column of published.snapshot.list.columns) {
        const ref = column.ref;
        if (ref.kind === 'field') {
          expect(fields[ref.fieldId]).toBeDefined();
        } else {
          expect(SYSTEM_FIELDS.some((field) => field.key === ref.key)).toBe(
            true,
          );
        }
      }
      const sort = published.snapshot.list.defaultSort.ref;
      if (sort.kind === 'field') {
        expect(fields[sort.fieldId]).toBeDefined();
      } else {
        expect(SYSTEM_FIELDS.some((field) => field.key === sort.key)).toBe(
          true,
        );
      }
      const category = published.snapshot.list.category;
      expect(category).not.toBeNull();
      const categoryField = fields[category?.fieldId ?? ''];
      expect(categoryField?.type).toBe('select');
    }
  });

  it('L1 的 25 条记录：10 条 V1、15 条 V2，V1 记录没有备注值', () => {
    const records = seed.records.filter((record) => record.ledgerId === 'L1');
    const v1 = records.filter((record) => record.sys.version === 1);
    const v2 = records.filter((record) => record.sys.version === 2);
    expect(v1).toHaveLength(10);
    expect(v2).toHaveLength(15);
    const noteFieldId = 'fld-l1-note';
    for (const record of v1) {
      expect(Object.keys(record.values)).not.toContain(noteFieldId);
    }
    for (const record of v2) {
      expect(Object.keys(record.values)).toContain(noteFieldId);
    }
  });

  it('记录值按 fieldId 存储，不使用字段名称做 key', () => {
    const ledger = seed.ledgers.find((item) => item.id === 'L1');
    const fieldNames = Object.values(
      ledger?.versions[1].snapshot.form.fields ?? {},
    ).map((field) => field.name);
    for (const record of seed.records) {
      for (const key of Object.keys(record.values)) {
        expect(key.startsWith('fld-')).toBe(true);
        expect(fieldNames).not.toContain(key);
      }
    }
  });
});
