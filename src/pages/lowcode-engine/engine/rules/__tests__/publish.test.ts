import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  CategoryNode,
  ConfigSnapshot,
  FieldConfig,
  LedgerFunction,
  PublishedVersion,
} from '../../types';
import {
  APP_TITLE_MESSAGE,
  COLUMN_INVALID_MESSAGE,
} from '../draftValidation.list';
import { applyPublish } from '../publishApply';
import {
  buildPublishPreview,
  currentSnapshotOf,
  pendingDeleteImpacts,
} from '../publishPreview';
import {
  APP_TITLE_LOST_MESSAGE,
  CATEGORY_DEPTH_CONFLICT_MESSAGE,
  COLUMN_COUNT_MESSAGE,
  COLUMN_EMPTY_MESSAGE,
  issueLabel,
  type PublishValidationInput,
  TABLE_NOT_READY_MESSAGE,
  validateForPublish,
} from '../publishValidation';

const FIELD = {
  name: 'fld-l1-name',
  area: 'fld-l1-area',
  cycle: 'fld-l1-cycle',
  start: 'fld-l1-start',
  note: 'fld-l1-note',
  group: 'grp-l1-basic',
} as const;

const L2_ITEM = 'fld-l2-item';

function getLedger(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`种子台账 ${id} 不存在`);
  }
  return ledger;
}

/** 当前正式版快照（L1 为 V2）。 */
function formalSnapshot(id: string): ConfigSnapshot {
  const ledger = getLedger(id);
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error(`台账 ${id} 没有正式版本`);
  }
  return deepClone(version.snapshot);
}

function inputFor(
  snapshot: ConfigSnapshot,
  options?: {
    ledger?: Partial<LedgerFunction>;
    published?: ConfigSnapshot | null;
  },
): PublishValidationInput {
  const state = getState();
  const ledger: LedgerFunction = {
    ...deepClone(getLedger('L1')),
    ...options?.ledger,
    draft: deepClone(snapshot),
  };
  return {
    ledger,
    snapshot: deepClone(snapshot),
    published:
      options?.published === undefined
        ? currentSnapshotOf(ledger)
        : options.published === null
          ? null
          : deepClone(options.published),
    menus: state.platform.menus,
    ledgers: state.ledgers,
    icons: state.platform.icons,
    optionSources: state.platform.optionSources,
  };
}

function inputForLedger(ledgerId: string): PublishValidationInput {
  const state = getState();
  const ledger = deepClone(getLedger(ledgerId));
  if (!ledger.draft) {
    throw new Error(`台账 ${ledgerId} 没有草稿`);
  }
  return {
    ledger,
    snapshot: deepClone(ledger.draft),
    published: currentSnapshotOf(ledger),
    menus: state.platform.menus,
    ledgers: state.ledgers,
    icons: state.platform.icons,
    optionSources: state.platform.optionSources,
  };
}

/** 直接把草稿写进 store（测试 applyPublish 用）。 */
function stageDraft(
  ledgerId: string,
  mutate: (snapshot: ConfigSnapshot) => void,
): void {
  updateState((state) => {
    const ledger = state.ledgers.find((item) => item.id === ledgerId);
    if (!ledger) {
      throw new Error(`台账 ${ledgerId} 不存在`);
    }
    const base = ledger.draft
      ? deepClone(ledger.draft)
      : deepClone(
          ledger.versions.find((item) => item.version === ledger.currentVersion)
            ?.snapshot ?? ({} as ConfigSnapshot),
        );
    mutate(base);
    ledger.draft = base;
    ledger.draftRev += 1;
  });
}

function runApply(ledgerId: string, note = ''): PublishedVersion {
  let version: PublishedVersion | null = null;
  updateState((state) => {
    version = applyPublish(state, ledgerId, {
      note,
      userId: 'u-zhangsan',
      now: '2026-12-10 10:00:00',
    });
  });
  if (!version) {
    throw new Error('applyPublish 未返回版本');
  }
  return version;
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

async function saveL1Draft(): Promise<LedgerFunction> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L1',
    snapshot: deepClone(data.snapshot),
    baseDraftRev: data.draftRev,
  });
  return saved.ledger;
}

/** L2 首发前加一列，并让保存流程把字段建列置为 ready。 */
async function savedL2WithColumn(): Promise<LedgerFunction> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L2',
  });
  const snapshot = deepClone(data.snapshot);
  snapshot.list.columns = [
    {
      ref: { kind: 'field', fieldId: L2_ITEM },
      width: 160,
      filterable: false,
      appStyle: 'hidden',
    },
  ];
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L2',
    snapshot,
    baseDraftRev: data.draftRev,
  });
  return saved.ledger;
}

function addCategoryTree(
  snapshot: ConfigSnapshot,
  maxDepth: 2 | 4,
  nodes: CategoryNode[],
): string {
  const id = 'fld-l1-category-tree';
  const field: FieldConfig = {
    id,
    type: 'categoryTree',
    name: '自定义分类',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: true,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-01 10:00:00',
    binding: {
      kind: 'column',
      column: 'f_cat_1762390800000',
      columnStatus: 'ready',
    },
    nodes,
    defaultOptionIds: [],
    conditionalDefaults: [],
    requiredLockedByCategory: true,
    requiredBeforeLock: false,
  };
  snapshot.form.fields[id] = field;
  const group = snapshot.form.canvas.find((node) => node.kind === 'group');
  if (group && group.kind === 'group') {
    group.fieldIds.push(id);
  }
  snapshot.list.category = {
    source: 'custom',
    fieldId: id,
    structure: 'tree',
    maxDepth,
    duplicateRule: 'forbidSameLevel',
    countScope: 'self',
    showTree: true,
    showCount: true,
  };
  return id;
}

describe('发布：确认框数据（PRD 3.5）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('1. pendingDeleteImpacts 按「表单、列表、筛选、APP 卡片、排序、批量、联动、分类」返回', () => {
    const snapshot = formalSnapshot('L1');
    snapshot.menu.supportApp = true;
    const note = snapshot.form.fields[FIELD.note];
    if (!note) {
      throw new Error('L1 缺少备注字段');
    }
    note.pendingDelete = true;
    const noteColumn = snapshot.list.columns.find(
      (column) =>
        column.ref.kind === 'field' && column.ref.fieldId === FIELD.note,
    );
    if (noteColumn) {
      noteColumn.appStyle = 'subtitle';
      noteColumn.filterable = true;
    } else {
      snapshot.list.columns.push({
        ref: { kind: 'field', fieldId: FIELD.note },
        width: 160,
        filterable: true,
        appStyle: 'subtitle',
      });
    }
    snapshot.list.defaultSort = {
      ref: { kind: 'field', fieldId: FIELD.note },
      order: 'desc',
    };
    snapshot.list.batchWhitelist = { web: [FIELD.note], app: [] };
    snapshot.list.category = {
      source: 'selector',
      fieldId: FIELD.note,
      structure: 'flat',
      maxDepth: 4,
      duplicateRule: 'allow',
      countScope: 'self',
      showTree: true,
      showCount: true,
    };
    snapshot.form.fields['fld-l1-ref'] = {
      id: 'fld-l1-ref',
      type: 'datetime',
      name: '参考日期',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '2026-12-01 10:00:00',
      binding: {
        kind: 'column',
        column: 'f_ref_1762390800000',
        columnStatus: 'ready',
      },
      format: 'date',
      range: {
        min: {
          kind: 'field',
          fieldId: FIELD.note,
          offset: { value: 0, unit: 'day' },
        },
        max: null,
      },
      rangeMessage: '',
      defaultValue: null,
      valueDefault: { mode: 'manual', nodeId: null },
    };
    const group = snapshot.form.canvas.find((node) => node.kind === 'group');
    if (group && group.kind === 'group') {
      group.fieldIds.push('fld-l1-ref');
    }

    expect(pendingDeleteImpacts(snapshot, FIELD.note)).toEqual([
      '表单',
      '列表',
      '筛选',
      'APP 卡片',
      '排序',
      '批量',
      '联动',
      '分类',
    ]);
  });

  it('1b. 只在表单里的待删除字段只返回「表单」', () => {
    const snapshot = formalSnapshot('L1');
    snapshot.list.columns = snapshot.list.columns.filter(
      (column) =>
        column.ref.kind !== 'field' || column.ref.fieldId !== FIELD.cycle,
    );
    snapshot.list.defaultSort = {
      ref: { kind: 'system', key: 'updateTime' },
      order: 'desc',
    };
    snapshot.list.category = null;
    // 批量白名单里没有该字段，影响清单只应剩「表单」。
    snapshot.list.batchWhitelist = { web: [], app: [] };
    snapshot.form.fields[FIELD.cycle].pendingDelete = true;
    expect(pendingDeleteImpacts(snapshot, FIELD.cycle)).toEqual(['表单']);
  });

  it('7. preparePublish：L1 无草稿报错；有草稿显示 V2/V3；L2 显示尚未发布/V1；分类来源变更', async () => {
    const noDraft = await capture(ledgerService.preparePublish('L1'));
    expect(noDraft.code).toBe('VALIDATION');
    expect(noDraft.message).toBe('没有待发布的改动');

    const saved = await saveL1Draft();
    const preview = await ledgerService.preparePublish('L1');
    expect(preview).toMatchObject({
      currentVersionLabel: 'V2',
      nextVersionLabel: 'V3',
      draftRev: saved.draftRev,
      categorySourceChanged: false,
    });

    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(data.snapshot);
    if (!snapshot.list.category) {
      throw new Error('L1 缺少分类配置');
    }
    snapshot.list.category = {
      ...snapshot.list.category,
      source: 'selector',
      fieldId: FIELD.cycle,
    };
    const changed = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    const changedPreview = await ledgerService.preparePublish('L1');
    expect(changedPreview.categorySourceChanged).toBe(true);
    expect(changedPreview.draftRev).toBe(changed.ledger.draftRev);

    const l2 = await ledgerService.preparePublish('L2');
    expect(l2.currentVersionLabel).toBe('尚未发布');
    expect(l2.nextVersionLabel).toBe('V1');
  });

  it('7b. 待删除字段进入确认框，带名称与影响', async () => {
    stageDraft('L1', (snapshot) => {
      snapshot.form.fields[FIELD.note].pendingDelete = true;
    });
    const preview = await ledgerService.preparePublish('L1');
    expect(preview.pendingDeleteFields).toEqual([
      {
        fieldId: FIELD.note,
        name: '备注',
        // 种子 L1 的「备注」只在表单里，没有加入列表列。
        impacts: ['表单'],
      },
    ]);
    const ledger = getLedger('L1');
    expect(buildPublishPreview(ledger).nextVersionLabel).toBe('V3');
  });
});

describe('发布校验（PRD 2.3、3.4、5.1、5.5）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('2. L1 的 V2 快照作为草稿且正式版也是 V2：无问题', () => {
    expect(validateForPublish(inputFor(formalSnapshot('L1')))).toEqual([]);
  });

  it('2. L2 草稿没有列：提示至少添加一个展示列', () => {
    const issues = validateForPublish(inputForLedger('L2'));
    expect(issues.some((issue) => issue.message === COLUMN_EMPTY_MESSAGE)).toBe(
      true,
    );
    expect(issues.every((issue) => issue.tab)).toBe(true);
  });

  it('2. 启用 APP 且唯一主标题字段待删除：原主标题已不可用', () => {
    const snapshot = formalSnapshot('L1');
    snapshot.form.fields[FIELD.name].pendingDelete = true;
    const issues = validateForPublish(inputFor(snapshot));
    expect(
      issues.some((issue) => issue.message === APP_TITLE_LOST_MESSAGE),
    ).toBe(true);
  });

  it('2. 首发没有 APP 主标题：通用 APP 主标题文案', () => {
    const snapshot = formalSnapshot('L1');
    snapshot.list.columns = snapshot.list.columns.map((column) => ({
      ...column,
      appStyle: 'hidden' as const,
    }));
    const issues = validateForPublish(
      inputFor(snapshot, {
        ledger: { currentVersion: 0, versions: [] },
        published: null,
      }),
    );
    expect(issues.some((issue) => issue.message === APP_TITLE_MESSAGE)).toBe(
      true,
    );
  });

  it('2. 列来源字段停用或待删除不报；未建列成功报 COLUMN_INVALID_MESSAGE', () => {
    const disabled = formalSnapshot('L1');
    disabled.form.fields[FIELD.area].status = 'disabled';
    const disabledIssues = validateForPublish(inputFor(disabled));
    expect(
      disabledIssues.some((issue) => issue.target === `column:f:${FIELD.area}`),
    ).toBe(false);

    const pending = formalSnapshot('L1');
    const cycle = pending.form.fields[FIELD.cycle];
    if (cycle.binding.kind !== 'column') {
      throw new Error('巡检周期应为自定义字段');
    }
    cycle.binding = {
      kind: 'column',
      column: cycle.binding.column,
      columnStatus: 'pending',
    };
    const pendingIssues = validateForPublish(inputFor(pending));
    const columnIssue = pendingIssues.find(
      (issue) => issue.target === `column:f:${FIELD.cycle}`,
    );
    expect(columnIssue?.message).toBe(COLUMN_INVALID_MESSAGE);
  });

  it('2. 选择器未选来源：含 T05 的发布提醒', () => {
    const snapshot = formalSnapshot('L1');
    const area = snapshot.form.fields[FIELD.area];
    if (area.type !== 'select') {
      throw new Error('所属区域应为选择器');
    }
    area.sourceId = null;
    const issues = validateForPublish(inputFor(snapshot));
    expect(issues.some((issue) => issue.message === '请选择选项来源')).toBe(
      true,
    );
  });

  it('2. 自定义分类从 4 层收紧为 2 层：报 5.5 文案并带完整路径', () => {
    const nodes: CategoryNode[] = [
      { id: 'cat-a', label: '生产区域', parentId: null, order: 10 },
      { id: 'cat-b', label: 'LNG罐区', parentId: 'cat-a', order: 10 },
      { id: 'cat-c', label: '3号罐', parentId: 'cat-b', order: 10 },
    ];
    const draft = formalSnapshot('L1');
    addCategoryTree(draft, 2, nodes);
    const published = deepClone(draft);
    if (published.list.category) {
      published.list.category = {
        ...published.list.category,
        maxDepth: 4,
      };
    }
    const issues = validateForPublish(inputFor(draft, { published }));
    const conflict = issues.find(
      (issue) =>
        issue.target === 'list.category' &&
        issue.message.startsWith(CATEGORY_DEPTH_CONFLICT_MESSAGE),
    );
    expect(conflict).toBeDefined();
    expect(conflict?.message).toContain('生产区域 / LNG罐区 / 3号罐');
    expect(conflict?.message).toContain('（cat-c）');
  });

  it('2. 数据表未就绪：报「数据表未就绪，请先完成建表」', () => {
    const issues = validateForPublish(
      inputFor(formalSnapshot('L1'), {
        ledger: { tableStatus: 'failed' },
      }),
    );
    const issue = issues.find((item) => item.target === 'table');
    expect(issue).toMatchObject({
      tab: 'menu',
      message: TABLE_NOT_READY_MESSAGE,
    });
  });

  it('2. 列数超过 30：报列表最多 30 列', () => {
    const snapshot = formalSnapshot('L1');
    const base = snapshot.list.columns[0];
    snapshot.list.columns = Array.from({ length: 31 }, () => deepClone(base));
    const issues = validateForPublish(inputFor(snapshot));
    expect(issues.some((issue) => issue.message === COLUMN_COUNT_MESSAGE)).toBe(
      true,
    );
  });
});

describe('发布写入（PRD 2.3、2.4、3.5、5.1）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('3. L2 首发：生成 V1、新建 Web 菜单与 4 个按钮、自动授权只作用于开启的角色', async () => {
    const ledger = await savedL2WithColumn();
    const before = deepClone(getState().platform.roles);
    const version = runApply('L2', '设备点检首次发布');

    const after = getLedger('L2');
    expect(version.version).toBe(1);
    expect(after.currentVersion).toBe(1);
    expect(after.draft).toBeNull();
    expect(after.draftRev).toBe(ledger.draftRev + 1);
    expect(after.versions).toHaveLength(1);

    const menu = getState().platform.menus.find(
      (item) => item.id === 'w-ledger-LDG0002',
    );
    expect(menu).toMatchObject({
      terminal: 'web',
      parentId: 'w-equip-mgr',
      name: '设备点检',
      kind: 'menu',
      maintainedBy: 'engine',
      ledgerId: 'L2',
      allowChildLedger: true,
    });
    expect(after.registeredMenuIds.web).toBe('w-ledger-LDG0002');

    const buttons = getState().platform.menus.filter(
      (item) => item.parentId === 'w-ledger-LDG0002' && item.kind === 'button',
    );
    expect(buttons.map((item) => item.permKey).sort()).toEqual([
      'ledger:LDG0002:add',
      'ledger:LDG0002:delete',
      'ledger:LDG0002:edit',
      'ledger:LDG0002:view',
    ]);
    expect(buttons.every((item) => item.status === 'normal')).toBe(true);
    expect(after.registeredButtons.web).toEqual({
      add: 'ledger:LDG0002:add',
      view: 'ledger:LDG0002:view',
      edit: 'ledger:LDG0002:edit',
      delete: 'ledger:LDG0002:delete',
    });

    const config = getState().platform.roles.find(
      (role) => role.id === 'r-config',
    );
    expect(config?.menuIds).toContain('w-ledger-LDG0002');
    expect(config?.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0002:add',
        'ledger:LDG0002:view',
        'ledger:LDG0002:edit',
        'ledger:LDG0002:delete',
      ]),
    );
    const bizAll = getState().platform.roles.find(
      (role) => role.id === 'r-biz-all',
    );
    expect(bizAll?.menuIds).toContain('w-ledger-LDG0002');
    const readonly = getState().platform.roles.find(
      (role) => role.id === 'r-biz-dept',
    );
    expect(readonly?.menuIds).not.toContain('w-ledger-LDG0002');
    expect(before.find((role) => role.id === 'r-biz-dept')).toEqual(readonly);
  });

  it('4. L1 改版：关闭删除后发布 disabled、重开恢复 normal 且复用原按钮；改上级沿用 id；关闭 APP 全部 disabled', () => {
    // 关闭「删除」。
    stageDraft('L1', (snapshot) => {
      snapshot.list.rowOps = snapshot.list.rowOps.map((item) =>
        item.key === 'delete' ? { ...item, enabled: false } : item,
      );
    });
    const rolesBefore = deepClone(getState().platform.roles);
    runApply('L1');
    const deleteButton = getState().platform.menus.find(
      (item) => item.permKey === 'ledger:LDG0001:delete',
    );
    expect(deleteButton?.status).toBe('disabled');
    expect(deleteButton?.id).toBe('w-inspect-ledger-delete');
    expect(getState().platform.roles).toEqual(rolesBefore);

    // 重新开启并发布：同一按钮恢复 normal，没有新建按钮。
    stageDraft('L1', (snapshot) => {
      snapshot.list.rowOps = snapshot.list.rowOps.map((item) =>
        item.key === 'delete' ? { ...item, enabled: true } : item,
      );
    });
    runApply('L1');
    const restored = getState().platform.menus.find(
      (item) => item.permKey === 'ledger:LDG0001:delete',
    );
    expect(restored?.id).toBe('w-inspect-ledger-delete');
    expect(restored?.status).toBe('normal');
    expect(
      getState().platform.menus.filter(
        (item) => item.permKey === 'ledger:LDG0001:delete',
      ),
    ).toHaveLength(1);
    expect(getState().platform.roles).toEqual(rolesBefore);

    // 改 Web 上级：菜单 id 不变，parentId 更新。
    stageDraft('L1', (snapshot) => {
      snapshot.menu.webParentId = 'w-inspect-task';
    });
    runApply('L1');
    const moved = getState().platform.menus.find(
      (item) => item.id === 'w-inspect-ledger',
    );
    expect(moved?.parentId).toBe('w-inspect-task');

    // 关闭 APP：APP 菜单与按钮都 disabled，id 保留。
    stageDraft('L1', (snapshot) => {
      snapshot.menu.supportApp = false;
      snapshot.menu.appParentId = null;
    });
    runApply('L1');
    const appMenu = getState().platform.menus.find(
      (item) => item.id === 'a-inspect-ledger',
    );
    expect(appMenu?.status).toBe('disabled');
    const appButtons = getState().platform.menus.filter(
      (item) => item.parentId === 'a-inspect-ledger' && item.kind === 'button',
    );
    expect(appButtons.length).toBe(5);
    expect(appButtons.every((item) => item.status === 'disabled')).toBe(true);
    expect(getLedger('L1').registeredMenuIds.app).toBe('a-inspect-ledger');
  });

  it('5. 清除待删除字段：V3 快照与记录值都没有备注；默认排序回退到最近更新时间降序', () => {
    stageDraft('L1', (snapshot) => {
      snapshot.form.fields[FIELD.note].pendingDelete = true;
      snapshot.form.fields[FIELD.start].pendingDelete = true;
      snapshot.list.defaultSort = {
        ref: { kind: 'field', fieldId: FIELD.start },
        order: 'asc',
      };
    });
    const version = runApply('L1');
    expect(version.version).toBe(3);

    expect(version.snapshot.form.fields[FIELD.note]).toBeUndefined();
    expect(version.snapshot.form.fields[FIELD.start]).toBeUndefined();
    const group = version.snapshot.form.canvas.find(
      (node) => node.kind === 'group',
    );
    if (group && group.kind === 'group') {
      expect(group.fieldIds).not.toContain(FIELD.note);
      expect(group.fieldIds).not.toContain(FIELD.start);
    }
    expect(
      version.snapshot.list.columns.some(
        (column) =>
          column.ref.kind === 'field' &&
          (column.ref.fieldId === FIELD.note ||
            column.ref.fieldId === FIELD.start),
      ),
    ).toBe(false);
    expect(version.snapshot.list.defaultSort).toEqual({
      ref: { kind: 'system', key: 'updateTime' },
      order: 'desc',
    });

    const records = getState().records.filter(
      (record) => record.ledgerId === 'L1',
    );
    expect(records).toHaveLength(25);
    for (const record of records) {
      expect(record.values).not.toHaveProperty(FIELD.note);
      expect(record.values).not.toHaveProperty(FIELD.start);
    }
  });
});

describe('发布校验：逻辑表单目标字段（FX3 第 2 节）', () => {
  const L3_LEVEL = 'fld-l3-hazard-level';
  const L3_SUPERVISE = 'fld-l3-supervise-unit';

  beforeEach(() => {
    __resetStoreForTest();
  });

  it('目标字段待删除不拦截发布：发布成功后 V 快照里该规则已裁剪', async () => {
    stageDraft('L3', (snapshot) => {
      snapshot.form.fields[L3_SUPERVISE].pendingDelete = true;
    });
    const published = await ledgerService.publish({
      ledgerId: 'L3',
      baseDraftRev: getLedger('L3').draftRev,
      note: '',
    });

    expect(published.version).toBe(1);
    // 待删除字段被永久清除。
    expect(published.snapshot.form.fields[L3_SUPERVISE]).toBeUndefined();
    // 逻辑表单规则的目标只剩待删除字段：整条移除。
    const level = published.snapshot.form.fields[L3_LEVEL];
    expect(level?.type).toBe('select');
    if (level?.type === 'select') {
      expect(level.logicRules).toEqual([]);
    }
  });

  it('目标字段停用仍拦截发布', async () => {
    stageDraft('L3', (snapshot) => {
      snapshot.form.fields[L3_SUPERVISE].status = 'disabled';
    });
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L3',
        baseDraftRev: getLedger('L3').draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'form',
      target: L3_LEVEL,
      message: '逻辑表单引用的挂牌督办单位已不可用，请重新选择或取消该规则',
    });
  });

  it('目标字段不在画布上仍拦截发布', async () => {
    stageDraft('L3', (snapshot) => {
      snapshot.form.canvas = snapshot.form.canvas
        .map((node) =>
          node.kind === 'group'
            ? {
                ...node,
                fieldIds: node.fieldIds.filter((id) => id !== L3_SUPERVISE),
              }
            : node,
        )
        .filter(
          (node) => node.kind === 'group' || node.fieldId !== L3_SUPERVISE,
        );
    });
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L3',
        baseDraftRev: getLedger('L3').draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(
      error.issues.some(
        (issue) =>
          issue.target === L3_LEVEL &&
          issue.message.includes('逻辑表单引用的挂牌督办单位已不可用'),
      ),
    ).toBe(true);
  });
});

describe('发布 service（PRD 2.3、2.5、3.5）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('6. 版本说明 201 字：VALIDATION，target 为 note', async () => {
    const saved = await saveL1Draft();
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L1',
        baseDraftRev: saved.draftRev,
        note: '字'.repeat(201),
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toBe('版本说明最多 200 字符，请缩短后发布');
    expect(error.issues[0]).toMatchObject({ target: 'note' });
  });

  it('6. baseDraftRev 落后：CONFLICT 文案', async () => {
    const saved = await saveL1Draft();
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L1',
        baseDraftRev: saved.draftRev - 1,
        note: '',
      }),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe('草稿已更新，请核对最新草稿后重新发布');
  });

  it('6. 无发布权限的演示用户：FORBIDDEN 文案', async () => {
    const saved = await saveL1Draft();
    await ledgerService.demoSwitchUser('u-wangwu');
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L1',
        baseDraftRev: saved.draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无发布权限，请核对角色授权');
  });

  it('6. 校验不通过：VALIDATION，issues 非空且每条都有 tab', async () => {
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L2',
        baseDraftRev: 3,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toBe('发布校验未通过');
    expect(error.issues.length).toBeGreaterThan(0);
    expect(error.issues.every((issue) => issue.tab)).toBe(true);
    expect(
      error.issues.some((issue) => issue.message === COLUMN_EMPTY_MESSAGE),
    ).toBe(true);
  });

  it('6. 发布成功：发布历史可查，张三的可见 Web 菜单包含新台账', async () => {
    const saved = await savedL2WithColumn();
    const version = await ledgerService.publish({
      ledgerId: 'L2',
      baseDraftRev: saved.draftRev,
      note: '  首次发布\n设备点检  ',
    });
    expect(version.version).toBe(1);
    expect(version.note).toBe('首次发布\n设备点检');

    const history = await ledgerService.listPublishHistory('L2');
    expect(history).toHaveLength(1);
    expect(history[0].version).toBe(1);

    const menus = await ledgerService.listVisibleMenus('web');
    expect(menus.some((menu) => menu.id === 'w-ledger-LDG0002')).toBe(true);
    const appMenus = await ledgerService.listVisibleMenus('app');
    expect(appMenus.some((menu) => menu.id === 'a-ledger-LDG0002')).toBe(false);
  });
});

describe('发布问题清单的配置项名称（PRD 3.5）', () => {
  it('8. issueLabel 覆盖各类 target', () => {
    const snapshot = formalSnapshot('L1');
    const label = (target: string, tab?: 'menu' | 'form' | 'list') =>
      issueLabel({ target, message: '原因', tab }, snapshot);
    expect(label(FIELD.name)).toBe('巡检点名称');
    expect(label(FIELD.group)).toBe('基本信息');
    expect(label(`column:f:${FIELD.name}`)).toBe('列表列 · 巡检点名称');
    expect(label('column:sys:version')).toBe('列表列 · 数据版本');
    expect(label('list.columns')).toBe('列与显示');
    expect(label('list.appTitle')).toBe('APP 列表样式');
    expect(label('list.category')).toBe('分类树');
    expect(label('table')).toBe('数据表');
    expect(label('webParentId')).toBe('菜单配置');
    expect(label('appIcon')).toBe('菜单配置');
    expect(label('unknown-target', 'form')).toBe('表单与字段配置');
    expect(label('unknown-target', 'menu')).toBe('菜单配置');
    expect(label('unknown-target', 'list')).toBe('页面与列表配置');
  });
});
