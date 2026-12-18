import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createSeedState } from '../../../engine/seed';
import { ledgerService } from '../../../engine/service';
import type {
  RuntimeMeta,
  WorkflowDocPage,
  WorkflowDocQuery,
  WorkflowDocRow,
} from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';
import type { ConfigSnapshot, LedgerFunction } from '../../../engine/types';

let LedgerPage: typeof import('../LedgerPage').default;
let ApprovalLedgerView: typeof import('../ApprovalLedgerView').default;

beforeAll(() => {
  Object.assign(globalThis, { React });
  LedgerPage = jest.requireActual<{
    default: typeof LedgerPage;
  }>('../LedgerPage').default;
  ApprovalLedgerView = jest.requireActual<{
    default: typeof ApprovalLedgerView;
  }>('../ApprovalLedgerView').default;
});

const seed = createSeedState();

function seedLedger(code: string): LedgerFunction {
  const ledger = seed.ledgers.find((item) => item.code === code);
  if (!ledger) {
    throw new Error(`种子缺少 ${code}`);
  }
  return ledger;
}

function officialSnapshot(ledger: LedgerFunction): ConfigSnapshot {
  const snapshot = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  )?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少正式版快照');
  }
  return snapshot;
}

const l4 = seedLedger('LDG0004');
const l1 = seedLedger('LDG0001');
const l4Snapshot = officialSnapshot(l4);
const l1Snapshot = officialSnapshot(l1);

function metaOf(
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
  terminal: 'web' | 'app' = 'web',
): RuntimeMeta {
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('缺少正式版');
  }
  return {
    ledger,
    version: { ...version, snapshot },
    terminal,
    allowedOps: [
      'add',
      'batchEdit',
      'view',
      'edit',
      'delete',
      'submit',
      'approve',
      'approvalRecord',
    ],
  };
}

function makeRows(): { todo: WorkflowDocRow; draft: WorkflowDocRow } {
  const recordTodo = seed.records.find(
    (record) => record.ledgerId === l4.id && record.id === '10028',
  );
  const recordDraft = seed.records.find(
    (record) => record.ledgerId === l4.id && record.id === '10026',
  );
  if (!recordTodo || !recordDraft) {
    throw new Error('种子缺少 L4 记录');
  }
  return {
    todo: {
      ledgerId: l4.id,
      ledgerCode: l4.code,
      ledgerName: '设备检修申请',
      recordId: recordTodo.id,
      instanceId: 'wfi-l4-01',
      taskId: 'wft-l4-01-dept',
      title: '3号装车泵',
      code: null,
      initiatorId: 'u-zhangsan',
      initiatorName: '张三',
      deptName: '信息部',
      currentNodeName: '部门负责人审批',
      status: { optionId: 'oi-wf-pending', label: '待审批', color: 'warning' },
      startedAt: '2026-12-15 09:25:00',
      updatedAt: recordTodo.sys.updateTime,
      ops: ['view', 'approve', 'progress'],
      pendingOperationKey: null,
      record: recordTodo,
    },
    draft: {
      ledgerId: l4.id,
      ledgerCode: l4.code,
      ledgerName: '设备检修申请',
      recordId: recordDraft.id,
      instanceId: null,
      taskId: null,
      title: '1号反应釜',
      code: null,
      initiatorId: 'u-zhangsan',
      initiatorName: '张三',
      deptName: '信息部',
      currentNodeName: null,
      status: { optionId: 'oi-wf-draft', label: '草稿', color: 'default' },
      startedAt: null,
      updatedAt: recordDraft.sys.updateTime,
      ops: ['view', 'edit', 'submit', 'progress', 'delete'],
      pendingOperationKey: null,
      record: recordDraft,
    },
  };
}

const TAB_COUNTS: WorkflowDocPage['tabCounts'] = {
  draft: 1,
  started: 0,
  todo: 1,
  done: 0,
  all: 2,
};

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

function mockPlatform(
  listDocs: (query: WorkflowDocQuery) => Promise<WorkflowDocPage>,
) {
  jest.spyOn(ledgerService, 'listWorkflowDocs').mockImplementation(listDocs);
  jest.spyOn(ledgerService, 'listWorkflowDocFilters').mockResolvedValue({
    initiators: [{ id: 'u-zhangsan', name: '张三' }],
    nodeNames: ['部门负责人审批'],
    statuses: [{ optionId: 'oi-wf-pending', label: '待审批' }],
  });
  jest
    .spyOn(ledgerService, 'listOptionSources')
    .mockResolvedValue(seed.platform.optionSources);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue(seed.platform.users);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue(seed.platform.depts);
  jest.spyOn(ledgerService, 'getCategoryCounts').mockResolvedValue([]);
}

function renderApprovalView(meta: RuntimeMeta) {
  return render(
    <MemoryRouter>
      <App>
        <ApprovalLedgerView
          code={l4.code}
          meta={meta}
          onMetaReload={jest.fn()}
        />
      </App>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('UX2 Web 台账审批列表（ApprovalLedgerView）', () => {
  it('默认「我的待办」；切换页签重新查询并将页码回到 1', async () => {
    const rows = makeRows();
    const listDocs = jest.fn(async (query: WorkflowDocQuery) => ({
      rows: query.tab === 'draft' ? [rows.draft] : [rows.todo],
      total: 1,
      tabCounts: TAB_COUNTS,
    }));
    mockPlatform(listDocs);
    renderApprovalView(metaOf(l4, l4Snapshot));

    await waitFor(() => {
      expect(listDocs).toHaveBeenCalled();
      expect(listDocs.mock.calls[0][0].tab).toBe('todo');
      expect(listDocs.mock.calls[0][0].ledgerId).toBe(l4.id);
      expect(listDocs.mock.calls[0][0].page).toBe(1);
    });
    const todoTab = await screen.findByRole('tab', { name: /我的待办/ });
    expect(todoTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: /我的暂存/ }));
    await waitFor(() => {
      const last = listDocs.mock.calls[listDocs.mock.calls.length - 1][0];
      expect(last.tab).toBe('draft');
      expect(last.page).toBe(1);
    });
  });

  it('只有「我的暂存」有行勾选和批量删除；「我的待办」行上有审批与进度', async () => {
    const rows = makeRows();
    const listDocs = jest.fn(async (query: WorkflowDocQuery) => ({
      rows: query.tab === 'draft' ? [rows.draft] : [rows.todo],
      total: 1,
      tabCounts: TAB_COUNTS,
    }));
    mockPlatform(listDocs);
    renderApprovalView(metaOf(l4, l4Snapshot));

    expect(
      await screen.findByRole('button', { name: buttonName('审批') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('进度') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /批\s*量\s*删\s*除/ }),
    ).toBeNull();
    expect(document.querySelector('.ant-table-selection-column')).toBeNull();
    expect(document.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);

    fireEvent.click(screen.getByRole('tab', { name: /我的暂存/ }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /批\s*量\s*删\s*除/ }),
      ).toBeTruthy();
      expect(
        document.querySelectorAll('input[type="checkbox"]').length,
      ).toBeGreaterThan(0);
    });
  });

  it('业务列已有 sys:status 时不重复显示流程状态列；没有时补流程状态列', async () => {
    const rows = makeRows();
    const listDocs = jest.fn(async () => ({
      rows: [rows.todo],
      total: 1,
      tabCounts: TAB_COUNTS,
    }));
    mockPlatform(listDocs);

    const withStatus = renderApprovalView(metaOf(l4, l4Snapshot));
    await screen.findByText('3号装车泵');
    const headersWithStatus = screen
      .getAllByRole('columnheader')
      .map((node) => node.textContent?.trim() ?? '');
    expect(headersWithStatus).toContain('流程状态');
    expect(
      headersWithStatus.filter((header) => header === '流程状态'),
    ).toHaveLength(1);
    expect(
      headersWithStatus.filter((header) => header === '当前节点'),
    ).toHaveLength(1);
    withStatus.unmount();

    const withoutSystemStatus = {
      ...l4Snapshot,
      list: {
        ...l4Snapshot.list,
        columns: l4Snapshot.list.columns.filter(
          (column) =>
            !(column.ref.kind === 'system' && column.ref.key === 'status'),
        ),
      },
    };
    renderApprovalView(metaOf(l4, withoutSystemStatus));
    await screen.findByText('3号装车泵');
    const headersWithoutStatus = screen
      .getAllByRole('columnheader')
      .map((node) => node.textContent?.trim() ?? '');
    expect(headersWithoutStatus).toContain('流程状态');
  });

  it('台账筛选项已有流程状态/当前节点时，流程筛选不重复显示对应项；没有时仍显示', async () => {
    const rows = makeRows();
    const listDocs = jest.fn(async () => ({
      rows: [rows.todo],
      total: 1,
      tabCounts: TAB_COUNTS,
    }));
    mockPlatform(listDocs);
    expect(
      l4Snapshot.list.columns.some(
        (column) =>
          column.filterable === true &&
          column.ref.kind === 'system' &&
          column.ref.key === 'status',
      ),
    ).toBe(true);
    expect(
      l4Snapshot.list.columns.some(
        (column) =>
          column.filterable === true &&
          column.ref.kind === 'system' &&
          column.ref.key === 'taskNodeName',
      ),
    ).toBe(true);
    const view = renderApprovalView(metaOf(l4, l4Snapshot));
    await screen.findByText('3号装车泵');
    expect(document.getElementById('lc-approval-query-status')).toBeNull();
    expect(document.getElementById('lc-approval-query-node')).toBeNull();
    expect(document.getElementById('lc-approval-query-initiator')).toBeTruthy();
    view.unmount();

    const withoutFlowFilters = {
      ...l4Snapshot,
      list: {
        ...l4Snapshot.list,
        columns: l4Snapshot.list.columns.map((column) =>
          column.ref.kind === 'system' &&
          (column.ref.key === 'status' || column.ref.key === 'taskNodeName')
            ? { ...column, filterable: false }
            : column,
        ),
      },
    };
    renderApprovalView(metaOf(l4, withoutFlowFilters));
    await screen.findByText('3号装车泵');
    expect(document.getElementById('lc-approval-query-status')).toBeTruthy();
    expect(document.getElementById('lc-approval-query-node')).toBeTruthy();
  });

  it('LedgerPage 按正式版「是否涉及审批」分流：是渲染审批列表，否保持原台账列表', async () => {
    const rows = makeRows();
    const listDocs = jest.fn(async () => ({
      rows: [rows.todo],
      total: 1,
      tabCounts: TAB_COUNTS,
    }));
    mockPlatform(listDocs);
    jest
      .spyOn(ledgerService, 'getRuntimeMeta')
      .mockResolvedValue(metaOf(l4, l4Snapshot));
    const first = render(
      <MemoryRouter initialEntries={[`/lowcode-engine/ledger/${l4.code}`]}>
        <App>
          <Routes>
            <Route
              path="/lowcode-engine/ledger/:code"
              element={<LedgerPage />}
            />
          </Routes>
        </App>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('tab', { name: /我的待办/ })).toBeTruthy();
    first.unmount();

    jest.restoreAllMocks();
    jest
      .spyOn(ledgerService, 'getRuntimeMeta')
      .mockResolvedValue(metaOf(l1, l1Snapshot));
    mockPlatform(listDocs);
    jest
      .spyOn(ledgerService, 'queryRecords')
      .mockResolvedValue({ rows: [], total: 0 });
    render(
      <MemoryRouter initialEntries={[`/lowcode-engine/ledger/${l1.code}`]}>
        <App>
          <Routes>
            <Route
              path="/lowcode-engine/ledger/:code"
              element={<LedgerPage />}
            />
          </Routes>
        </App>
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.queryByRole('tab')).toBeNull();
    });
  });
});
