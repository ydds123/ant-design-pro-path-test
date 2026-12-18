import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import {
  __resetStoreForTest,
  getState,
  importStateText,
  updateState,
} from '../../store';
import type { ConfigSnapshot, DemoState } from '../../types';
import { buildWorkflowCardModel } from '../workflowCard';
import {
  buildWorkflowLedgerQuery,
  EMPTY_WORKFLOW_FLOW_FILTERS,
  hasWorkflowFlowFilters,
  normalizeWorkflowTab,
} from '../workflowLedgerQuery';

const L4 = 'L4';
const LEVEL = 'fld-l4-level';
const GENERAL = 'co-l4-general';
const MAJOR = 'co-l4-major';
const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

function snapshotOf(ledgerId: string): ConfigSnapshot {
  const ledger = getState().ledgers.find((item) => item.id === ledgerId);
  const snapshot = ledger?.versions.find(
    (version) => version.version === ledger.currentVersion,
  )?.snapshot;
  if (!snapshot) {
    throw new Error(`未找到正式版快照：${ledgerId}`);
  }
  return deepClone(snapshot);
}

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

function readFixture(): DemoState {
  return JSON.parse(readFileSync(HAZARD_FIXTURE_PATH, 'utf-8')) as DemoState;
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('UX2 服务端：listWorkflowDocs 按台账限定（v2.4）', () => {
  it('不传 ledgerId 时与旧结果一致（集中页快照对比，行不带 record）', async () => {
    const page = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(page.rows.every((row) => !Object.hasOwn(row, 'record'))).toBe(true);
    expect(page).toMatchSnapshot('center-workflow-docs-without-ledgerId');
    const filters = await ledgerService.listWorkflowDocFilters('web');
    expect(filters).toMatchSnapshot('center-workflow-doc-filters');
  });

  it('传 ledgerId 只返回本台账记录、每行带 record，tabCounts 按本台账计算', async () => {
    const fixture = readFixture();
    importStateText(JSON.stringify(fixture));
    const center = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const scoped = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: 'ledger-1',
      page: 1,
      pageSize: 50,
    });
    expect(scoped.total).toBe(13);
    expect(scoped.rows).toHaveLength(13);
    expect(scoped.rows.every((row) => row.ledgerId === 'ledger-1')).toBe(true);
    expect(scoped.rows.every((row) => Boolean(row.record))).toBe(true);
    expect(scoped.tabCounts).toEqual({
      draft: 0,
      started: 0,
      todo: 1,
      done: 12,
      all: 13,
    });
    // 集中页跨 L4 与 LDG0006 两个审批台账，计数大于单台账。
    expect(center.total).toBeGreaterThan(scoped.total);
    expect(center.tabCounts.all).toBeGreaterThan(scoped.tabCounts.all);

    for (const tab of ['draft', 'started', 'todo', 'done', 'all'] as const) {
      const page = await ledgerService.listWorkflowDocs({
        tab,
        terminal: 'web',
        ledgerId: 'ledger-1',
        page: 1,
        pageSize: 100,
      });
      expect(page.total).toBe(scoped.tabCounts[tab]);
      expect(page.rows.every((row) => row.ledgerId === 'ledger-1')).toBe(true);
    }
    const todo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      ledgerId: 'ledger-1',
      page: 1,
      pageSize: 50,
    });
    expect(todo.rows.map((row) => row.recordId)).toEqual(['10246']);
  });

  it('台账筛选叠加流程筛选，且不传 ledgerId 时不生效', async () => {
    const filter = {
      [`f:${LEVEL}`]: { kind: 'options' as const, ids: [GENERAL] },
    };
    const byLedgerFilter = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      filters: filter,
      page: 1,
      pageSize: 100,
    });
    expect(byLedgerFilter.total).toBeGreaterThan(0);
    for (const row of byLedgerFilter.rows) {
      expect(JSON.stringify(row.record?.values[LEVEL])).toContain(GENERAL);
    }

    const byFlowFilter = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      statusOptionIds: ['oi-wf-pending'],
      page: 1,
      pageSize: 100,
    });
    expect(byFlowFilter.total).toBeGreaterThan(0);

    const combined = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      filters: filter,
      statusOptionIds: ['oi-wf-pending'],
      page: 1,
      pageSize: 100,
    });
    expect(combined.total).toBeGreaterThan(0);
    expect(combined.total).toBeLessThanOrEqual(byLedgerFilter.total);
    expect(combined.total).toBeLessThanOrEqual(byFlowFilter.total);
    for (const row of combined.rows) {
      expect(JSON.stringify(row.record?.values[LEVEL])).toContain(GENERAL);
      expect(row.status?.optionId).toBe('oi-wf-pending');
    }

    // 不传 ledgerId 时 filters/statusOptionIds 仍按集中页原有筛选生效，
    // 但台账筛选 filters 不生效（集中页不读取 filters）。
    const center = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      filters: filter,
      statusOptionIds: ['oi-wf-pending'],
      page: 1,
      pageSize: 100,
    });
    expect(center.rows.some((row) => row.ledgerId !== L4)).toBe(false);
    expect(center.rows.every((row) => !Object.hasOwn(row, 'record'))).toBe(
      true,
    );
  });

  it('分类树叠加页签：行与 tabCounts 都只统计当前分类', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === L4);
      const snapshot = ledger?.versions.find(
        (version) => version.version === ledger.currentVersion,
      )?.snapshot;
      if (snapshot) {
        snapshot.list.category = {
          source: 'selector',
          fieldId: LEVEL,
          structure: 'flat',
          maxDepth: 4,
          duplicateRule: 'allow',
          countScope: 'self',
          showTree: true,
          showCount: true,
        };
      }
    });
    const major = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      category: MAJOR,
      page: 1,
      pageSize: 100,
    });
    const general = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      category: GENERAL,
      page: 1,
      pageSize: 100,
    });
    expect(major.total).toBeGreaterThan(0);
    expect(general.total).toBeGreaterThan(0);
    expect(major.total + general.total).toBeLessThanOrEqual(14);
    for (const row of major.rows) {
      expect(JSON.stringify(row.record?.values[LEVEL])).toContain(MAJOR);
    }
    for (const row of general.rows) {
      expect(JSON.stringify(row.record?.values[LEVEL])).toContain(GENERAL);
    }
    expect(major.tabCounts.all).toBe(major.total);
    expect(general.tabCounts.all).toBe(general.total);
    for (const tab of ['draft', 'started', 'todo', 'done', 'all'] as const) {
      const page = await ledgerService.listWorkflowDocs({
        tab,
        terminal: 'web',
        ledgerId: L4,
        category: MAJOR,
        page: 1,
        pageSize: 100,
      });
      expect(page.total).toBe(major.tabCounts[tab]);
      expect(page.rows.every((row) => row.ledgerId === L4)).toBe(true);
    }
  });

  it('sort 复用记录排序规则（台账业务日期列升降序）', async () => {
    const desc = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      sort: { refKey: `f:${LEVEL}`, order: 'asc' },
      page: 1,
      pageSize: 100,
    });
    const asc = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: L4,
      sort: { refKey: `f:${LEVEL}`, order: 'desc' },
      page: 1,
      pageSize: 100,
    });
    expect(desc.total).toBe(asc.total);
    const labels = (rows: typeof desc.rows) =>
      rows.map((row) => JSON.stringify(row.record?.values[LEVEL] ?? ''));
    expect(labels(desc.rows)).not.toEqual(labels(asc.rows));
  });

  it('listWorkflowDocFilters 传 ledgerId 只返回本台账候选，状态取本台账状态字典', async () => {
    const fixture = readFixture();
    importStateText(JSON.stringify(fixture));
    const filters = await ledgerService.listWorkflowDocFilters(
      'web',
      'ledger-1',
    );
    expect(filters.initiators).toEqual([{ id: 'u-lisi', name: '李四' }]);
    expect(filters.nodeNames).toEqual(['待分配整改负责人']);
    expect(filters.statuses.map((item) => item.label)).toEqual([
      '待确认',
      '待分配',
      '整改中',
      '待验收',
      '已验收',
      '非隐患',
      '已终止',
    ]);
    switchUser('u-lisi');
    const center = await ledgerService.listWorkflowDocFilters('web', 'L4');
    expect(center.statuses.map((item) => item.label)).toEqual([
      '草稿',
      '待审批',
      '审批中',
      '已通过',
      '已驳回',
      '已撤回',
      '已终止',
    ]);
  });
});

describe('UX2 纯函数：台账内审批列表查询参数与卡片模型', () => {
  it('buildWorkflowLedgerQuery 传递台账、筛选、分类、排序与流程筛选', () => {
    const query = buildWorkflowLedgerQuery({
      tab: 'todo',
      terminal: 'app',
      ledgerId: 'ledger-1',
      category: 'node-1',
      filters: { 'sys:status': { kind: 'options', ids: ['hs-rectify'] } },
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      flowFilters: {
        initiatorId: 'u-lisi',
        nodeName: '整改中',
        statusOptionIds: ['hs-rectify'],
      },
      page: 2,
      pageSize: 10,
    });
    expect(query).toEqual({
      tab: 'todo',
      terminal: 'app',
      keyword: undefined,
      initiatorIds: ['u-lisi'],
      nodeNames: ['整改中'],
      statusOptionIds: ['hs-rectify'],
      ledgerId: 'ledger-1',
      filters: { 'sys:status': { kind: 'options', ids: ['hs-rectify'] } },
      category: 'node-1',
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      page: 2,
      pageSize: 10,
    });
    const empty = buildWorkflowLedgerQuery({
      tab: 'todo',
      terminal: 'web',
      ledgerId: 'L4',
      filters: {},
      flowFilters: EMPTY_WORKFLOW_FLOW_FILTERS,
      page: 1,
      pageSize: 10,
    });
    expect(empty.filters).toBeUndefined();
    expect(empty.category).toBeUndefined();
    expect(empty.initiatorIds).toBeUndefined();
    expect(empty.nodeNames).toBeUndefined();
    expect(empty.statusOptionIds).toBeUndefined();
    expect(hasWorkflowFlowFilters(EMPTY_WORKFLOW_FLOW_FILTERS)).toBe(false);
    expect(
      hasWorkflowFlowFilters({ ...EMPTY_WORKFLOW_FLOW_FILTERS, nodeName: 'X' }),
    ).toBe(true);
    expect(normalizeWorkflowTab(null)).toBe('todo');
    expect(normalizeWorkflowTab('done')).toBe('done');
    expect(normalizeWorkflowTab('bad')).toBe('todo');
  });

  it('buildWorkflowCardModel 标题取台账配置卡片标题，字段取 APP 列前 4 列', async () => {
    const fixture = readFixture();
    importStateText(JSON.stringify(fixture));
    const ledger = getState().ledgers.find((item) => item.id === 'ledger-1');
    const snapshot = ledger?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('缺少 LDG0006 快照');
    }
    const page = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'app',
      ledgerId: 'ledger-1',
      page: 1,
      pageSize: 10,
    });
    const row = page.rows[0];
    expect(row).toBeDefined();
    const model = buildWorkflowCardModel({
      row,
      snapshot,
      record: row.record ?? null,
      ctx: {
        users: getState().platform.users,
        depts: getState().platform.depts,
        currentVersion: 1,
        optionSources: getState().platform.optionSources,
        statusSourceId: snapshot.workflow.statusSourceId,
      },
    });
    expect(model.title).toBe('W8 即查即改 测试隐患');
    expect(model.fields.length).toBeGreaterThan(0);
    expect(model.fields.length).toBeLessThanOrEqual(4);
    expect(model.fields.some((field) => field.label === '隐患名称')).toBe(
      false,
    );
    // 没有快照/字段时回退到文档行标题与默认字段。
    const fallback = buildWorkflowCardModel({
      row,
      snapshot: null,
      record: null,
      ctx: null,
    });
    expect(fallback.title).toBe(row.title);
    expect(fallback.fields.map((field) => field.label)).toEqual([
      '单据编号',
      '发起人',
      '所属部门',
      '更新时间',
    ]);
  });
});
