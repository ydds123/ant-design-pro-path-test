import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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

let AppTodoPage: typeof import('../AppTodoPage').default;
let AppLedgerPage: typeof import('../AppLedgerPage').default;

beforeAll(() => {
  Object.assign(globalThis, { React });
  AppTodoPage = jest.requireActual<{
    default: typeof AppTodoPage;
  }>('../AppTodoPage').default;
  AppLedgerPage = jest.requireActual<{
    default: typeof AppLedgerPage;
  }>('../AppLedgerPage').default;
});

const TAB_COUNTS: WorkflowDocPage['tabCounts'] = {
  draft: 0,
  started: 0,
  todo: 1,
  done: 0,
  all: 1,
};

const seed = createSeedState();
const l4 = seed.ledgers.find((item) => item.code === 'LDG0004');
const l1 = seed.ledgers.find((item) => item.code === 'LDG0001');

function snapshotOf(ledger: LedgerFunction): ConfigSnapshot {
  const snapshot = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  )?.snapshot;
  if (!snapshot) {
    throw new Error('缺少正式版快照');
  }
  return snapshot;
}

function metaOf(ledger: LedgerFunction): RuntimeMeta {
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('缺少正式版');
  }
  return {
    ledger,
    version: { ...version, snapshot: snapshotOf(ledger) },
    terminal: 'app',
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
    (item) => item.ledgerId === l4!.id && item.id === '10028',
  );
  if (!record) {
    throw new Error('种子缺少 L4 记录 10028');
  }
  return {
    ledgerId: l4!.id,
    ledgerCode: l4!.code,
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
    pendingOperationKey: null,
    record,
  };
}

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
  jest.spyOn(ledgerService, 'listAddableWorkflowLedgers').mockResolvedValue([]);
  jest
    .spyOn(ledgerService, 'getRuntimeMeta')
    .mockRejectedValue(new Error('no meta'));
  jest
    .spyOn(ledgerService, 'getWorkflowRecordView')
    .mockRejectedValue(new Error('no view'));
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('UX9 APP FAB 安全区', () => {
  it('任务列表：列表底部与右侧给悬浮「+」留安全区', async () => {
    mockBase();
    jest.spyOn(ledgerService, 'listWorkflowDocs').mockResolvedValue({
      rows: [makeRow()],
      total: 1,
      tabCounts: TAB_COUNTS,
    });
    render(
      <App>
        <MemoryRouter initialEntries={['/lowcode-engine/app/workflow/todo']}>
          <Routes>
            <Route
              path="/lowcode-engine/app/workflow/todo"
              element={<AppTodoPage />}
            />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    const list = await screen.findByTestId('app-todo-list');
    expect(list.style.paddingBottom).toBe('88px');
    expect(list.style.paddingRight).toBe('72px');
    expect(screen.getByRole('button', { name: '新增' })).toBeTruthy();
  });

  it('普通台账：列表底部与右侧给悬浮「+」留安全区', async () => {
    mockBase();
    jest.spyOn(ledgerService, 'getRuntimeMeta').mockResolvedValue(metaOf(l1!));
    jest
      .spyOn(ledgerService, 'queryRecords')
      .mockResolvedValue({ rows: [], total: 0 });
    render(
      <App>
        <MemoryRouter
          initialEntries={[`/lowcode-engine/app/ledger/${l1!.code}`]}
        >
          <Routes>
            <Route
              path="/lowcode-engine/app/ledger/:code"
              element={<AppLedgerPage />}
            />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    const list = await screen.findByTestId('app-ledger-list');
    expect(list.style.paddingBottom).toBe('88px');
    expect(list.style.paddingRight).toBe('72px');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '新增' })).toBeTruthy();
    });
  });

  it('审批台账：列表底部与右侧给悬浮「+」留安全区', async () => {
    mockBase();
    jest.spyOn(ledgerService, 'getRuntimeMeta').mockResolvedValue(metaOf(l4!));
    jest.spyOn(ledgerService, 'listWorkflowDocs').mockResolvedValue({
      rows: [makeRow()],
      total: 1,
      tabCounts: TAB_COUNTS,
    });
    render(
      <App>
        <MemoryRouter
          initialEntries={[`/lowcode-engine/app/ledger/${l4!.code}`]}
        >
          <Routes>
            <Route
              path="/lowcode-engine/app/ledger/:code"
              element={<AppLedgerPage />}
            />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    const list = await screen.findByTestId('app-approval-list');
    expect(list.style.paddingBottom).toBe('88px');
    expect(list.style.paddingRight).toBe('72px');
    expect(screen.getByRole('button', { name: '新增' })).toBeTruthy();
  });
});

describe('UX9 APP 筛选生效提示', () => {
  it('任务列表：应用筛选后按钮显示激活态与数量角标，列表上方出现可单独移除的条件标签', async () => {
    mockBase();
    const listDocs = jest.fn(
      async (_query: WorkflowDocQuery): Promise<WorkflowDocPage> => ({
        rows: [makeRow()],
        total: 1,
        tabCounts: TAB_COUNTS,
      }),
    );
    jest
      .spyOn(ledgerService, 'listWorkflowDocs')
      .mockImplementation((query) => listDocs(query));

    render(
      <App>
        <MemoryRouter initialEntries={['/lowcode-engine/app/workflow/todo']}>
          <Routes>
            <Route
              path="/lowcode-engine/app/workflow/todo"
              element={<AppTodoPage />}
            />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    await screen.findByRole('button', { name: /筛选/ });
    const filterButton = screen.getByRole('button', { name: /筛选/ });
    expect(filterButton.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(filterButton);

    const keywordInput = await screen.findByLabelText('单据名称/编号');
    fireEvent.change(keywordInput, { target: { value: '泵' } });
    fireEvent.click(screen.getByRole('button', { name: /确\s*定/ }));

    await waitFor(() => {
      const last = listDocs.mock.calls[listDocs.mock.calls.length - 1][0];
      expect(last.keyword).toBe('泵');
    });

    const activeButton = screen.getByRole('button', { name: /筛选/ });
    expect(activeButton.getAttribute('aria-pressed')).toBe('true');
    expect(within(activeButton).getByText('1')).toBeTruthy();

    const chipLabel = await screen.findByText('单据名称/编号：泵');
    expect(chipLabel.closest('.ant-tag')).toBeTruthy();

    const closeIcon = chipLabel
      .closest('.ant-tag')
      ?.querySelector('.ant-tag-close-icon');
    expect(closeIcon).toBeTruthy();
    fireEvent.click(closeIcon as Element);

    await waitFor(() => {
      const last = listDocs.mock.calls[listDocs.mock.calls.length - 1][0];
      expect(last.keyword).toBeUndefined();
    });
    await waitFor(() => {
      expect(screen.queryByText('单据名称/编号：泵')).toBeNull();
    });
    expect(
      screen.getByRole('button', { name: /筛选/ }).getAttribute('aria-pressed'),
    ).toBe('false');
  });
});
