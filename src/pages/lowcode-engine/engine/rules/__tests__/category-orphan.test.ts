import { deepClone } from '../../clone';
import { __resetStoreForTest, getState } from '../../store';
import type { CategoryTreeField, ConfigSnapshot } from '../../types';
import { resolveCategoryNodes } from '../category';

function l1Snapshot(): ConfigSnapshot {
  const ledger = getState().ledgers.find((item) => item.id === 'L1');
  const version = ledger?.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('L1 没有正式版本');
  }
  return deepClone(version.snapshot);
}

function categoryTreeField(): CategoryTreeField {
  return {
    id: 'fld-category-tree',
    type: 'categoryTree',
    name: '巡检分类',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: true,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-10 10:00:00',
    binding: {
      kind: 'column',
      column: 'f_abcdef_1765000000000',
      columnStatus: 'ready',
    },
    nodes: [
      { id: 'n1', label: '生产区域', parentId: null, order: 10 },
      { id: 'n-orphan', label: '孤儿节点', parentId: 'n-missing', order: 20 },
      { id: 'n2', label: 'LNG罐区', parentId: 'n1', order: 10 },
      { id: 'n-deep', label: '孤儿子节点', parentId: 'n-orphan', order: 10 },
    ],
    defaultOptionIds: [],
    conditionalDefaults: [],
    requiredLockedByCategory: false,
    requiredBeforeLock: false,
  };
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('resolveCategoryNodes 自定义来源', () => {
  it('丢弃 parentId 指向不存在节点的孤儿节点及其下级', () => {
    const snapshot = l1Snapshot();
    const field = categoryTreeField();
    snapshot.form.fields[field.id] = field;
    const group = snapshot.form.canvas[0];
    if (group?.kind === 'group') {
      group.fieldIds.push(field.id);
    }
    snapshot.list.category = {
      source: 'custom',
      fieldId: field.id,
      structure: 'tree',
      maxDepth: 'unlimited',
      duplicateRule: 'forbidSameLevel',
      countScope: 'selfAndChildren',
      showTree: true,
      showCount: true,
    };

    const resolved = resolveCategoryNodes(
      snapshot,
      getState().platform.optionSources,
    );
    expect(resolved?.nodes.map((node) => node.id)).toEqual(['n1', 'n2']);
  });
});
