import { autoSyncHazard } from '../../shared/autoSyncHazard';
import { createSeedState } from '../seed';
import { __resetStoreForTest, getState } from '../store';
import type {
  CategoryTreeField,
  ConfigSnapshot,
  FieldConfig,
  SelectField,
} from '../types';

function l5Snapshot(seed: ReturnType<typeof createSeedState>): ConfigSnapshot {
  const ledger = seed.ledgers.find((item) => item.id === 'L5');
  if (!ledger) {
    throw new Error('种子缺少 L5');
  }
  return ledger.versions[0].snapshot;
}

function fieldByName(
  snapshot: ConfigSnapshot,
  name: string,
): FieldConfig | undefined {
  return Object.values(snapshot.form.fields).find(
    (field) => field.name === name,
  );
}

describe('种子 L5「隐患治理」', () => {
  const seed = createSeedState();

  it('L5 台账与菜单：LDG0005、挂在 w-hazard / a-hazard 下、AlertOutlined、V1 且不启用审批', () => {
    const ledger = seed.ledgers.find((item) => item.id === 'L5');
    expect(ledger).toBeDefined();
    expect(ledger?.code).toBe('LDG0005');
    expect(ledger?.currentVersion).toBe(1);
    expect(ledger?.draft).toBeNull();
    expect(ledger?.versions).toHaveLength(1);
    const snapshot = ledger?.versions[0].snapshot as ConfigSnapshot;
    expect(snapshot.menu.name).toBe('隐患治理');
    expect(snapshot.menu.supportApp).toBe(true);
    expect(snapshot.menu.webParentId).toBe('w-hazard');
    expect(snapshot.menu.appParentId).toBe('a-hazard');
    expect(snapshot.menu.webIcon).toBe('AlertOutlined');
    expect(snapshot.menu.appIcon).toBe('AlertOutlined');
    expect(ledger?.registeredMenuIds).toEqual({
      web: 'w-hazard-manage',
      app: 'a-hazard-manage',
    });
    const webMenu = seed.platform.menus.find(
      (menu) => menu.id === 'w-hazard-manage',
    );
    const appMenu = seed.platform.menus.find(
      (menu) => menu.id === 'a-hazard-manage',
    );
    expect(webMenu?.parentId).toBe('w-hazard');
    expect(webMenu?.icon).toBe('AlertOutlined');
    expect(appMenu?.parentId).toBe('a-hazard');
    expect(appMenu?.icon).toBe('AlertOutlined');
    expect(webMenu?.counterpartId).toBe(appMenu?.id);
    expect(appMenu?.counterpartId).toBe(webMenu?.id);
    const appIcons = new Set(
      seed.platform.icons
        .filter((icon) => icon.terminal === 'app')
        .map((icon) => icon.key),
    );
    expect(appIcons.has('AlertOutlined')).toBe(true);
    expect(snapshot.menu.involveApproval).toBe(false);
    expect(snapshot.workflow).toEqual({
      statusSourceId: 'os-wf-status',
      actionStatus: {
        back: 'oi-wf-rejected',
        withdraw: 'oi-wf-withdrawn',
        terminate: 'oi-wf-terminated',
      },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    });
    expect(seed.sequences.ledgerCode).toBe(5);
  });

  it('L5 有 200 条确定性的记录，名称为 4 组重复（每组 50 条）', () => {
    const records = seed.records.filter((record) => record.ledgerId === 'L5');
    expect(records).toHaveLength(200);
    expect(records[0].id).toBe('10039');
    expect(records[199].id).toBe('10238');
    expect(seed.sequences.recordId).toBe(10238);
    const nameField = fieldByName(l5Snapshot(seed), '隐患名称');
    expect(nameField).toBeDefined();
    const nameCounts = new Map<string, number>();
    for (const record of records) {
      const value = String(record.values[nameField?.id ?? '']);
      nameCounts.set(value, (nameCounts.get(value) ?? 0) + 1);
    }
    expect([...nameCounts.entries()]).toEqual([
      ['设备设施隐患', 50],
      ['作业行为隐患', 50],
      ['管理缺陷隐患', 50],
      ['现场安全隐患', 50],
    ]);
    expect(JSON.stringify(createSeedState())).toBe(JSON.stringify(seed));
  });

  it('L5 配置与 autoSyncHazard 同步后的最终状态一致', () => {
    const snapshot = l5Snapshot(seed);
    expect(
      snapshot.form.canvas
        .filter((node) => node.kind === 'group')
        .map((node) => (node.kind === 'group' ? node.name : '')),
    ).toEqual(['隐患登记', '属地确认', '整改结果', '整改验收']);
    const registerGroup = snapshot.form.canvas.find(
      (node) => node.kind === 'group' && node.name === '隐患登记',
    );
    expect(registerGroup?.kind).toBe('group');
    if (registerGroup?.kind === 'group') {
      const registerNames = registerGroup.fieldIds.map(
        (fieldId) => snapshot.form.fields[fieldId]?.name,
      );
      expect(registerNames).toContain('登记人');
      expect(registerNames).toContain('登记时间');
      expect(registerNames).not.toContain('登记人姓名');
    }
    expect(fieldByName(snapshot, '隐患治理单号')?.type).toBe('serialNo');
    expect(fieldByName(snapshot, '隐患名称')?.type).toBe('text');
    const nameField = fieldByName(snapshot, '隐患名称');
    expect(nameField?.required).toBe(true);
    if (nameField?.type === 'text') {
      expect(nameField.maxLength).toBe(100);
    }
    const createBy = Object.values(snapshot.form.fields).find(
      (field) => field.type === 'system' && field.systemKey === 'createBy',
    );
    expect(createBy?.name).toBe('登记人');
    expect(snapshot.form.fields['fld-l5-create-by']?.name).toBe('登记人');
    expect(snapshot.form.fields['fld-l5-create-time']?.name).toBe('登记时间');
    expect(snapshot.form.fields['fld-l5-create-by']?.type).toBe('system');

    const typeField = fieldByName(snapshot, '隐患类型');
    expect(typeField?.type).toBe('categoryTree');
    const tree = typeField as CategoryTreeField;
    expect(tree.required).toBe(true);
    expect(tree.requiredLockedByCategory).toBe(true);
    expect(tree.nodes.some((node) => node.label === '受限空间违规')).toBe(true);
    expect(snapshot.list.category).toEqual({
      source: 'custom',
      fieldId: tree.id,
      structure: 'tree',
      maxDepth: 4,
      duplicateRule: 'forbidSameLevel',
      countScope: 'selfAndChildren',
      showTree: true,
      showCount: true,
    });

    const opinion = fieldByName(snapshot, '属地意见') as SelectField;
    expect(opinion.type).toBe('select');
    expect(opinion.logicRules.length).toBeGreaterThan(0);
    expect(opinion.conditionalDefaults.length).toBeGreaterThan(0);
    expect(opinion.customOptions.map((item) => item.label)).toEqual(
      expect.arrayContaining([
        '隐患属实，立即整改',
        '隐患属实，指定整改责任人和整改期限',
        '隐患不属实，退回',
      ]),
    );
    expect(fieldByName(snapshot, '隐患状态')?.type).toBe('select');
  });

  it('L4 的 APP 图标改为 ToolOutlined，且在 APP 图标库里', () => {
    const l4 = seed.ledgers.find((item) => item.id === 'L4');
    const snapshot = l4?.versions[0].snapshot as ConfigSnapshot;
    expect(snapshot.menu.appIcon).toBe('ToolOutlined');
    const appMenu = seed.platform.menus.find(
      (menu) => menu.id === 'a-equip-repair',
    );
    expect(appMenu?.icon).toBe('ToolOutlined');
    const appIcons = new Set(
      seed.platform.icons
        .filter((icon) => icon.terminal === 'app')
        .map((icon) => icon.key),
    );
    expect(appIcons.has('ToolOutlined')).toBe(true);
  });
});

describe('种子 L5 对 autoSyncHazard 幂等', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('跑一遍同步逻辑不产生新草稿、新版本或额外记录', async () => {
    __resetStoreForTest();
    const beforeState = getState();
    const beforeLedger = beforeState.ledgers.find((item) => item.id === 'L5');
    const beforeRecords = beforeState.records.filter(
      (record) => record.ledgerId === 'L5',
    );
    expect(beforeLedger).toBeDefined();
    expect(beforeRecords).toHaveLength(200);

    await autoSyncHazard();

    const afterState = getState();
    const afterLedger = afterState.ledgers.find((item) => item.id === 'L5');
    expect(afterState.ledgers).toHaveLength(5);
    expect(afterLedger?.draft).toBeNull();
    expect(afterLedger?.currentVersion).toBe(1);
    expect(afterLedger?.versions).toHaveLength(1);
    expect(afterLedger?.draftRev).toBe(beforeLedger?.draftRev);
    expect(afterLedger?.versions[0].snapshot).toEqual(
      beforeLedger?.versions[0].snapshot,
    );
    const afterRecords = afterState.records.filter(
      (record) => record.ledgerId === 'L5',
    );
    expect(afterRecords).toHaveLength(200);
    // 记录内容（除 id 外）与同步前一致；autoSync 的 ready 分支会调用
    // seedHazardDemoRecords(reset:true)，按新序列重建 200 条（id 前移），
    // 见报告「与规格的偏差 / 待 Claude 确认」。
    const content = (
      records: typeof beforeRecords,
    ): Array<Record<string, unknown>> =>
      records.map((record) => {
        const copy = JSON.parse(JSON.stringify(record)) as Record<
          string,
          unknown
        >;
        delete copy.id;
        return copy;
      });
    expect(content(afterRecords)).toEqual(content(beforeRecords));
  });
});
