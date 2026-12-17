import { SYSTEM_FIELDS } from '../constants';
import { createSeedState } from '../seed';

describe('种子数据', () => {
  const seed = createSeedState();

  it('基础数量：5 个台账、238 条记录、8 个选项来源、7 个用户、4 个角色、5 个岗位', () => {
    expect(seed.ledgers).toHaveLength(5);
    expect(seed.records).toHaveLength(238);
    expect(seed.platform.optionSources).toHaveLength(8);
    expect(seed.platform.users).toHaveLength(7);
    expect(seed.platform.roles).toHaveLength(4);
    expect(seed.platform.posts).toHaveLength(5);
    expect(seed.schemaVersion).toBe(7);
  });

  it('v2.2 新增隐患状态字典 os-hazard-status（不分层级、启用、七个选项）', () => {
    const hazardStatus = seed.platform.optionSources.find(
      (item) => item.id === 'os-hazard-status',
    );
    expect(hazardStatus).toMatchObject({
      name: '隐患状态',
      hierarchical: false,
      enabled: true,
    });
    expect(hazardStatus?.items.map((item) => [item.id, item.label])).toEqual([
      ['hs-pending', '待确认'],
      ['hs-assign', '待分配'],
      ['hs-rectify', '整改中'],
      ['hs-accept', '待验收'],
      ['hs-done', '已验收'],
      ['hs-not', '非隐患'],
      ['hs-terminated', '已终止'],
    ]);
  });

  it('状态字典 os-wf-status 与岗位种子符合契约 v2.0', () => {
    const status = seed.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    );
    expect(status?.items.map((item) => item.label)).toEqual([
      '草稿',
      '待审批',
      '审批中',
      '已通过',
      '已驳回',
      '已撤回',
      '已终止',
    ]);
    expect(status?.items.map((item) => item.color)).toEqual([
      'default',
      'warning',
      'processing',
      'success',
      'error',
      'default',
      'error',
    ]);
    expect(seed.platform.posts.map((item) => item.name)).toEqual([
      '部门负责人',
      '安全主管',
      '设备主管',
      '班组长',
      '安全员',
    ]);
    const sunba = seed.platform.users.find((item) => item.id === 'u-sunba');
    expect(sunba).toMatchObject({ name: '孙八', deptId: 'd-safe' });
    expect(sunba?.roleIds).toContain('r-biz-all');
  });

  it('L4 种子覆盖全部状态、openToAll、签字与转办记录，发起人含三人', () => {
    const l4Records = seed.records.filter((item) => item.ledgerId === 'L4');
    expect(l4Records.length).toBeGreaterThanOrEqual(12);
    const statuses = new Set(l4Records.map((item) => item.sys.status));
    for (const id of [
      'oi-wf-draft',
      'oi-wf-pending',
      'oi-wf-processing',
      'oi-wf-approved',
      'oi-wf-rejected',
      'oi-wf-withdrawn',
      'oi-wf-terminated',
    ]) {
      expect(statuses.has(id)).toBe(true);
    }
    expect(new Set(l4Records.map((item) => item.sys.createBy))).toEqual(
      new Set(['u-zhangsan', 'u-lisi2', 'u-wangwu']),
    );
    expect(seed.workflowTasks.some((item) => item.openToAll)).toBe(true);
    expect(
      seed.workflowActions.some((item) => item.signatures.length > 0),
    ).toBe(true);
    expect(
      seed.workflowActions.some((item) => item.action === 'transfer'),
    ).toBe(true);
  });

  it('「业务用户（本部门只读）」拥有 L5 两端查看权限与菜单', () => {
    const role = seed.platform.roles.find((item) => item.id === 'r-biz-dept');
    expect(role?.menuIds).toEqual(
      expect.arrayContaining(['w-hazard-manage', 'a-hazard-manage']),
    );
    expect(role?.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0005:view',
        'ledger:LDG0005:app:view',
      ]),
    );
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
