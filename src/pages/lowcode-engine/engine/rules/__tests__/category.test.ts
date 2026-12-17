import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  CategoryConfig,
  CategoryTreeField,
  ConfigSnapshot,
  LedgerRecord,
  OptionSource,
} from '../../types';
import {
  applyCategoryConfig,
  buildCategoryTree,
  CATEGORY_COMPONENT_INVALID_MESSAGE,
  CATEGORY_FIELD_REQUIRED_MESSAGE,
  CATEGORY_REQUIRED_LOCK_MESSAGE,
  CATEGORY_SELECT_MULTIPLE_MESSAGE,
  CATEGORY_SOURCE_INVALID_MESSAGE,
  categoryAvailability,
  categoryTightening,
  countCategories,
  descendantIds,
  effectiveCountScope,
  matchCategory,
  normalizeCategoryDepth,
  resolveCategoryNodes,
  validateCategoryForPublish,
} from '../category';
import type { DraftValidationInput } from '../draftValidation';
import {
  collectListWarnings,
  validateListForSave,
} from '../draftValidation.list';
import { emptySelectSourceCtx } from '../selectSource';

const L1_AREA = 'fld-l1-area';
const L1_CYCLE = 'fld-l1-cycle';
const CUSTOM_FIELD = 'fld-l1-category';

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

function ctx(list: OptionSource[] = sources()) {
  return emptySelectSourceCtx(list);
}

function l1Records(): LedgerRecord[] {
  return deepClone(
    createSeedState().records.filter(
      (record) => record.ledgerId === 'L1' && !record.deleted,
    ),
  );
}

function selectorConfig(snapshot: ConfigSnapshot): CategoryConfig {
  const category = snapshot.list.category;
  if (!category) {
    throw new Error('L1 的 V2 配置缺少分类树');
  }
  return category;
}

function addCategoryTree(
  snapshot: ConfigSnapshot,
  required = false,
): CategoryTreeField {
  const field: CategoryTreeField = {
    id: CUSTOM_FIELD,
    type: 'categoryTree',
    name: '设备分类',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-01 10:00:00',
    binding: { kind: 'column', column: 'f_category', columnStatus: 'ready' },
    nodes: [
      { id: 'cat-prod', label: '生产设备', parentId: null, order: 10 },
      { id: 'cat-pump', label: '泵类', parentId: 'cat-prod', order: 10 },
    ],
    defaultOptionIds: [],
    conditionalDefaults: [],
    requiredLockedByCategory: false,
    requiredBeforeLock: false,
  };
  snapshot.form.fields[field.id] = field;
  for (const node of snapshot.form.canvas) {
    if (node.kind === 'group') {
      node.fieldIds.push(field.id);
      break;
    }
  }
  return field;
}

function areaIdOf(record: LedgerRecord): string | null {
  const value = record.values[L1_AREA];
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const first = value[0] as { id?: string };
  return typeof first.id === 'string' ? first.id : null;
}

function inputOf(snapshot: ConfigSnapshot): DraftValidationInput {
  return { snapshot, ledgerId: 'L1', menus: [], ledgers: [] };
}

describe('分类来源与解析（PRD 5.5）', () => {
  it('1. categoryAvailability：L1 无分类树组件，单选选择器按画布顺序；来源改多选后不再出现', () => {
    const snapshot = l1Snapshot();
    const availability = categoryAvailability(snapshot.form, ctx());
    expect(availability.customFieldId).toBeNull();
    expect(availability.selectorCandidates).toEqual([
      { fieldId: L1_AREA, name: '所属区域', hierarchical: true },
      { fieldId: L1_CYCLE, name: '巡检周期', hierarchical: false },
    ]);

    const multipleSnapshot = l1Snapshot();
    const areaField = multipleSnapshot.form.fields[L1_AREA];
    if (areaField?.type !== 'select') {
      throw new Error('L1 缺少所属区域选择器');
    }
    areaField.selectMode = 'multiple';
    expect(
      categoryAvailability(multipleSnapshot.form, ctx()).selectorCandidates.map(
        (candidate) => candidate.fieldId,
      ),
    ).toEqual([L1_CYCLE]);
  });

  it('2. resolveCategoryNodes：所属区域为分级来源，停用的空压站、变配电所不出现', () => {
    const resolved = resolveCategoryNodes(l1Snapshot(), sources());
    expect(resolved).not.toBeNull();
    expect(resolved?.sourceKey).toBe('src-area');
    expect(resolved?.fieldId).toBe(L1_AREA);
    expect(resolved?.hierarchical).toBe(true);
    const labels = resolved?.nodes.map((node) => node.label) ?? [];
    expect(labels).toContain('LNG罐区');
    expect(labels).not.toContain('空压站');
    expect(labels).not.toContain('变配电所');
    expect(labels).toHaveLength(10);
  });
});

describe('分类计数与匹配（PRD 5.5「Web／APP 运行」）', () => {
  it('3. countCategories self：全部 25、未分类 5、生产区域 0、LNG罐区 5', () => {
    const resolved = resolveCategoryNodes(l1Snapshot(), sources());
    if (!resolved) {
      throw new Error('L1 的分类来源应可解析');
    }
    const records = l1Records();
    expect(records).toHaveLength(25);
    const counts = countCategories(records, resolved, 'self');
    expect(counts.all).toBe(25);
    expect(counts.uncategorized).toBe(5);
    expect(counts['oi-area-prod']).toBe(0);
    expect(counts['oi-area-lng']).toBe(5);
  });

  it('4. countCategories selfAndChildren：生产区域 13、公用工程 2、辅助设施 5，三者加未分类等于全部', () => {
    const resolved = resolveCategoryNodes(l1Snapshot(), sources());
    if (!resolved) {
      throw new Error('L1 的分类来源应可解析');
    }
    const counts = countCategories(l1Records(), resolved, 'selfAndChildren');
    expect(counts['oi-area-prod']).toBe(13);
    expect(counts['oi-area-util']).toBe(2);
    expect(counts['oi-area-aux']).toBe(5);
    expect(
      counts['oi-area-prod'] +
        counts['oi-area-util'] +
        counts['oi-area-aux'] +
        counts.uncategorized,
    ).toBe(counts.all);
    expect(counts.all).toBe(25);
  });

  it('5. matchCategory：未分类命中未填区域与停用区域，全部命中所有记录', () => {
    const resolved = resolveCategoryNodes(l1Snapshot(), sources());
    if (!resolved) {
      throw new Error('L1 的分类来源应可解析');
    }
    const records = l1Records();
    const emptyArea = records.find((record) => areaIdOf(record) === null);
    const disabledArea = records.find(
      (record) => areaIdOf(record) === 'oi-area-air',
    );
    const lngArea = records.find(
      (record) => areaIdOf(record) === 'oi-area-lng',
    );
    if (!emptyArea || !disabledArea || !lngArea) {
      throw new Error('种子记录缺少未分类或停用区域的数据');
    }
    expect(matchCategory(emptyArea, 'uncategorized', resolved, 'self')).toBe(
      true,
    );
    expect(matchCategory(disabledArea, 'uncategorized', resolved, 'self')).toBe(
      true,
    );
    expect(matchCategory(lngArea, 'uncategorized', resolved, 'self')).toBe(
      false,
    );
    expect(
      records.every((record) => matchCategory(record, 'all', resolved, 'self')),
    ).toBe(true);
  });

  it('6. effectiveCountScope：平铺来源固定返回 self', () => {
    const config = selectorConfig(l1Snapshot());
    expect(
      effectiveCountScope({ ...config, countScope: 'selfAndChildren' }, false),
    ).toBe('self');
    expect(
      effectiveCountScope({ ...config, countScope: 'selfAndChildren' }, true),
    ).toBe('selfAndChildren');
  });
});

describe('分类配置应用与发布校验（PRD 5.5「配置」、2.3）', () => {
  it('7. applyCategoryConfig：自定义来源锁定必填，切走或置空时恢复', () => {
    const snapshot = l1Snapshot();
    const field = addCategoryTree(snapshot, false);
    const custom: CategoryConfig = {
      ...selectorConfig(snapshot),
      source: 'custom',
      fieldId: field.id,
    };

    applyCategoryConfig(snapshot, custom);
    expect(snapshot.list.category).toEqual(custom);
    expect(field.required).toBe(true);
    expect(field.requiredLockedByCategory).toBe(true);
    expect(field.requiredBeforeLock).toBe(false);

    applyCategoryConfig(snapshot, {
      ...custom,
      source: 'selector',
      fieldId: L1_AREA,
    });
    expect(field.required).toBe(false);
    expect(field.requiredLockedByCategory).toBe(false);

    applyCategoryConfig(snapshot, custom);
    expect(field.required).toBe(true);
    applyCategoryConfig(snapshot, null);
    expect(field.required).toBe(false);
    expect(field.requiredLockedByCategory).toBe(false);
  });

  it('7b. applyCategoryConfig：组件原本必填时解锁后仍为必填', () => {
    const snapshot = l1Snapshot();
    const field = addCategoryTree(snapshot, true);
    const custom: CategoryConfig = {
      ...selectorConfig(snapshot),
      source: 'custom',
      fieldId: field.id,
    };
    applyCategoryConfig(snapshot, custom);
    expect(field.required).toBe(true);
    expect(field.requiredBeforeLock).toBe(true);

    applyCategoryConfig(snapshot, null);
    expect(field.required).toBe(true);
    expect(field.requiredLockedByCategory).toBe(false);
  });

  it('8. validateCategoryForPublish：L1 返回空，各类失效各报对应文案', () => {
    const snapshot = l1Snapshot();
    expect(validateCategoryForPublish(snapshot, sources())).toEqual([]);

    const deleted = l1Snapshot();
    deleted.form.fields[L1_AREA].pendingDelete = true;
    expect(validateCategoryForPublish(deleted, sources())).toEqual([
      {
        tab: 'list',
        target: 'list.category',
        message: CATEGORY_SOURCE_INVALID_MESSAGE,
      },
    ]);

    const disabled = l1Snapshot();
    disabled.form.fields[L1_AREA].status = 'disabled';
    expect(validateCategoryForPublish(disabled, sources())[0].message).toBe(
      CATEGORY_SOURCE_INVALID_MESSAGE,
    );

    const disabledSource = sources();
    const areaSource = disabledSource.find((item) => item.id === 'src-area');
    if (!areaSource) {
      throw new Error('种子缺少所属区域来源');
    }
    areaSource.enabled = false;
    expect(
      validateCategoryForPublish(l1Snapshot(), disabledSource)[0].message,
    ).toBe(CATEGORY_SOURCE_INVALID_MESSAGE);

    const multipleSnapshot = l1Snapshot();
    const multipleArea = multipleSnapshot.form.fields[L1_AREA];
    if (multipleArea?.type !== 'select') {
      throw new Error('L1 缺少所属区域选择器');
    }
    multipleArea.selectMode = 'multiple';
    expect(
      validateCategoryForPublish(multipleSnapshot, sources())[0].message,
    ).toBe(CATEGORY_SELECT_MULTIPLE_MESSAGE);

    const customSnapshot = l1Snapshot();
    const field = addCategoryTree(customSnapshot);
    const custom: CategoryConfig = {
      ...selectorConfig(customSnapshot),
      source: 'custom',
      fieldId: field.id,
    };
    customSnapshot.list.category = custom;
    field.requiredLockedByCategory = true;
    expect(validateCategoryForPublish(customSnapshot, sources())).toEqual([]);

    field.status = 'disabled';
    expect(validateCategoryForPublish(customSnapshot, sources())).toEqual([
      {
        tab: 'list',
        target: 'list.category',
        message: CATEGORY_COMPONENT_INVALID_MESSAGE,
      },
    ]);

    field.status = 'enabled';
    field.requiredLockedByCategory = false;
    expect(
      validateCategoryForPublish(customSnapshot, sources())[0].message,
    ).toBe(CATEGORY_REQUIRED_LOCK_MESSAGE);

    const empty = l1Snapshot();
    empty.list.category = { ...selectorConfig(empty), fieldId: null };
    expect(validateCategoryForPublish(empty, sources())).toEqual([
      {
        tab: 'list',
        target: 'list.category',
        message: CATEGORY_FIELD_REQUIRED_MESSAGE,
      },
    ]);
  });

  it('9b. normalizeCategoryDepth：只保留 1–4 层，历史不限/5 层收敛为 4 层', () => {
    expect(normalizeCategoryDepth(1)).toBe(1);
    expect(normalizeCategoryDepth(2)).toBe(2);
    expect(normalizeCategoryDepth(3)).toBe(3);
    expect(normalizeCategoryDepth(4)).toBe(4);
    expect(normalizeCategoryDepth(5)).toBe(4);
    expect(normalizeCategoryDepth('unlimited')).toBe(4);
    expect(normalizeCategoryDepth(undefined)).toBe(4);
  });

  it('9. categoryTightening：收紧为 true，放宽、切换来源或换组件为 false', () => {
    const base: CategoryConfig = {
      source: 'custom',
      fieldId: CUSTOM_FIELD,
      structure: 'tree',
      maxDepth: 4,
      duplicateRule: 'allow',
      countScope: 'selfAndChildren',
      showTree: true,
      showCount: true,
    };
    expect(categoryTightening(base, { ...base, maxDepth: 3 })).toEqual({
      depth: true,
      duplicate: false,
    });
    expect(categoryTightening(base, { ...base, structure: 'flat' })).toEqual({
      depth: true,
      duplicate: false,
    });
    expect(
      categoryTightening(base, { ...base, duplicateRule: 'forbidSameLevel' }),
    ).toEqual({ depth: false, duplicate: true });

    expect(categoryTightening({ ...base, maxDepth: 3 }, base)).toEqual({
      depth: false,
      duplicate: false,
    });
    expect(categoryTightening(base, { ...base, maxDepth: 1 })).toEqual({
      depth: true,
      duplicate: false,
    });
    expect(categoryTightening({ ...base, maxDepth: 1 }, base)).toEqual({
      depth: false,
      duplicate: false,
    });
    expect(
      categoryTightening({ ...base, duplicateRule: 'forbidSameLevel' }, base),
    ).toEqual({ depth: false, duplicate: false });
    expect(
      categoryTightening(
        { ...base, source: 'selector', fieldId: L1_AREA },
        { ...base, structure: 'flat' },
      ),
    ).toEqual({ depth: false, duplicate: false });
    expect(
      categoryTightening(base, {
        ...base,
        fieldId: 'f-other',
        structure: 'flat',
      }),
    ).toEqual({ depth: false, duplicate: false });
  });
});

describe('分类树构建（PRD 5.5：同级按来源顺序）', () => {
  it('10. buildCategoryTree 同级按 order 排序并丢弃孤儿；descendantIds 返回全部子孙', () => {
    const nodes = [
      { id: 'c', label: 'C', parentId: 'a', order: 20 },
      { id: 'a', label: 'A', parentId: null, order: 10 },
      { id: 'b', label: 'B', parentId: null, order: 5 },
      { id: 'a1', label: 'A1', parentId: 'a', order: 10 },
      { id: 'orphan', label: '孤儿', parentId: 'missing', order: 1 },
      { id: 'orphanChild', label: '孤儿下级', parentId: 'orphan', order: 1 },
    ];
    expect(buildCategoryTree(nodes)).toEqual([
      { id: 'b', label: 'B', children: [] },
      {
        id: 'a',
        label: 'A',
        children: [
          { id: 'a1', label: 'A1', children: [] },
          { id: 'c', label: 'C', children: [] },
        ],
      },
    ]);
    expect(descendantIds(nodes, 'a').sort()).toEqual(['a1', 'c']);
    expect(descendantIds(nodes, 'b')).toEqual([]);
  });
});

describe('分类的保存校验与提醒（PRD 3.4 页面异常、2.3）', () => {
  it('11. 未选分类来源阻止保存；引用字段被标记删除时给出发布前提醒', () => {
    const empty = l1Snapshot();
    empty.list.category = { ...selectorConfig(empty), fieldId: null };
    expect(validateListForSave(inputOf(empty))).toEqual([
      {
        tab: 'list',
        target: 'list.category',
        message: CATEGORY_FIELD_REQUIRED_MESSAGE,
      },
    ]);

    const deleted = l1Snapshot();
    deleted.form.fields[L1_AREA].pendingDelete = true;
    expect(collectListWarnings(inputOf(deleted))).toContainEqual({
      tab: 'list',
      target: 'list.category',
      message: CATEGORY_SOURCE_INVALID_MESSAGE,
    });

    expect(collectListWarnings(inputOf(l1Snapshot()))).toEqual([]);
  });
});
