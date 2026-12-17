import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createSeedState } from '../../../engine/seed';
import { ledgerService } from '../../../engine/service';
import type {
  RuntimeMeta,
  WorkflowDocQuery,
  WorkflowDocRow,
} from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';
import type { ConfigSnapshot, LedgerFunction } from '../../../engine/types';

let AppLedgerPage: typeof import('../AppLedgerPage').default;

beforeAll(() => {
  Object.assign(globalThis, { React });
  AppLedgerPage = jest.requireActual<{
    default: typeof AppLedgerPage;
  }>('../AppLedgerPage').default;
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
  terminal: 'web' | 'app',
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

function makeRow(): WorkflowDocRow {
  const record = seed.records.find(
    (item) => item.ledgerId === l4.id && item.id === '10028',
  );
  if (!record) {
    throw new Error('种子缺少 L4 记录 10028');
  }
  return {
    ledgerId: l4.id,
    ledgerCode: l4.code,
    ledgerName: '设备检修申请',
    recordId: record.id,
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
    updatedAt: record.sys.updateTime,
    ops: ['view', 'approve', 'progress'],
    record,
  };
}

const TAB_COUNTS = { draft: 0, started: 0, todo: 1, done: 0, all: 1 };

function mockBase() {
  jest
    .spyOn(ledgerService, 'listOptionSources')
    .mockResolvedValue(seed.platform.optionSources);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue(seed.platform.users);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue(seed.platform.depts);
  jest.spyOn(ledgerService, 'listWorkflowDocFilters').mockResolvedValue({
    initiators: [{ id: 'u-zhangsan', name: '张三' }],
    nodeNames: ['部门负责人审批'],
    statuses: [{ optionId: 'oi-wf-pending', label: '待审批' }],
  });
}

function renderPage(code: string) {
  return render(
    <MemoryRouter initialEntries={[`/lowcode-engine/app/ledger/${code}`]}>
      <App>
        <Routes>
          <Route
            path="/lowcode-engine/app/ledger/:code"
            element={<AppLedgerPage />}
          />
          <Route
            path="/lowcode-engine/app/ledger/:code/record/:recordId"
            element={<div>record detail</div>}
          />
        </Routes>
      </App>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('UX2 APP 台账页（涉及审批 / 未涉及审批分流）', () => {
  it('涉及审批：默认我的待办页签，卡片带当前节点（蓝）与流程状态两个标签，右上筛选、右下新增', async () => {
    const row = makeRow();
    mockBase();
    jest
      .spyOn(ledgerService, 'getRuntimeMeta')
      .mockResolvedValue(metaOf(l4, l4Snapshot, 'app'));
    const listDocs = jest
      .spyOn(ledgerService, 'listWorkflowDocs')
      .mockImplementation(async (query: WorkflowDocQuery) => ({
        rows: [row],
        total: 1,
        tabCounts: TAB_COUNTS,
      }));

    renderPage(l4.code);

    await waitFor(() => {
      expect(listDocs).toHaveBeenCalled();
      expect(listDocs.mock.calls[0][0].tab).toBe('todo');
      expect(listDocs.mock.calls[0][0].terminal).toBe('app');
      expect(listDocs.mock.calls[0][0].ledgerId).toBe(l4.id);
    });
    const todoTab = await screen.findByRole('tab', { name: /我的待办/ });
    expect(todoTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /全部/ })).toBeTruthy();

    // 卡片上的两个标签：当前节点 + 流程状态。
    expect(await screen.findByText('部门负责人审批')).toBeTruthy();
    expect(screen.getByText('待审批')).toBeTruthy();
    expect(screen.getByRole('button', { name: /查看/ })).toBeTruthy();

    // 右上「筛选」与右下悬浮「+」。
    expect(screen.getByRole('button', { name: /筛选/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: '新增' })).toBeTruthy();
  });

  it('涉及审批：筛选抽屉合并台账筛选项与流程筛选三项', async () => {
    const row = makeRow();
    mockBase();
    jest
      .spyOn(ledgerService, 'getRuntimeMeta')
      .mockResolvedValue(metaOf(l4, l4Snapshot, 'app'));
    jest
      .spyOn(ledgerService, 'listWorkflowDocs')
      .mockResolvedValue({ rows: [row], total: 1, tabCounts: TAB_COUNTS });

    renderPage(l4.code);
    await screen.findByRole('tab', { name: /我的待办/ });
    fireEvent.click(screen.getByRole('button', { name: /筛选/ }));

    await waitFor(() => {
      expect(screen.getByLabelText('当前节点')).toBeTruthy();
      expect(screen.getByLabelText('流程状态')).toBeTruthy();
      expect(screen.getByLabelText('发起人')).toBeTruthy();
      expect(screen.getByText('当前任务节点名称')).toBeTruthy();
    });
  });

  it('未涉及审批：保持原卡片台账页，不显示审批页签', async () => {
    mockBase();
    jest
      .spyOn(ledgerService, 'getRuntimeMeta')
      .mockResolvedValue(metaOf(l1, l1Snapshot, 'app'));
    jest
      .spyOn(ledgerService, 'queryRecords')
      .mockResolvedValue({ rows: [], total: 0 });
    jest.spyOn(ledgerService, 'listWorkflowDocs').mockResolvedValue({
      rows: [],
      total: 0,
      tabCounts: { draft: 0, started: 0, todo: 0, done: 0, all: 0 },
    });

    renderPage(l1.code);
    expect(await screen.findByText('暂无台账记录')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });
});
