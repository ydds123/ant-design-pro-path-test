import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ledgerService } from '../../../engine/service';
import type {
  WorkflowDocPage,
  WorkflowDocQuery,
  WorkflowDocRow,
} from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';

let AppTodoPage: typeof import('../AppTodoPage').default;

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
  AppTodoPage = jest.requireActual<{
    default: typeof AppTodoPage;
  }>('../AppTodoPage').default;
});

function LocationProbe({ label }: { label: string }) {
  const location = useLocation();
  return (
    <div data-testid="location">
      {`${label} ${location.pathname}${location.search}`}
    </div>
  );
}

const TAB_COUNTS: WorkflowDocPage['tabCounts'] = {
  draft: 1,
  started: 2,
  todo: 6,
  done: 4,
  all: 10,
};

function makeRow(overrides: Partial<WorkflowDocRow>): WorkflowDocRow {
  return {
    ledgerId: 'L4',
    ledgerCode: 'LDG0004',
    ledgerName: '设备检修申请',
    recordId: '10028',
    instanceId: 'wfi-1',
    taskId: null,
    title: '空压机A',
    code: 'BX-1',
    initiatorId: 'u-zhangsan',
    initiatorName: '张三',
    deptName: '信息部',
    currentNodeName: '部门负责人审批',
    status: { optionId: 'oi-wf-pending', label: '待审批', color: 'warning' },
    startedAt: '2026-12-15 09:25:00',
    updatedAt: '2026-12-15 09:25:00',
    ops: ['view', 'progress'],
    pendingOperationKey: null,
    ...overrides,
  };
}

function mockPlatform(
  handler: (query: WorkflowDocQuery) => Promise<WorkflowDocPage>,
) {
  jest.spyOn(ledgerService, 'listWorkflowDocs').mockImplementation(handler);
  jest.spyOn(ledgerService, 'listWorkflowDocFilters').mockResolvedValue({
    initiators: [{ id: 'u-zhangsan', name: '张三' }],
    nodeNames: ['部门负责人审批'],
    statuses: [{ optionId: 'oi-wf-pending', label: '待审批' }],
  });
  jest.spyOn(ledgerService, 'listOptionSources').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listAddableWorkflowLedgers').mockResolvedValue([]);
  jest
    .spyOn(ledgerService, 'getRuntimeMeta')
    .mockRejectedValue(new Error('no meta'));
  jest
    .spyOn(ledgerService, 'getWorkflowRecordView')
    .mockRejectedValue(new Error('no view'));
}

function renderPage(initialUrl: string) {
  return render(
    <App>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route
            path="/lowcode-engine/app/workflow/todo"
            element={
              <>
                <AppTodoPage />
                <LocationProbe label="todo" />
              </>
            }
          />
          <Route
            path="/lowcode-engine/app/workflow/approval/:code/:recordId"
            element={<LocationProbe label="approval" />}
          />
          <Route
            path="/lowcode-engine/app/ledger/:code/record/:recordId"
            element={<LocationProbe label="detail" />}
          />
        </Routes>
      </MemoryRouter>
    </App>,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('APP 任务列表（Q05 验收 5.1.1）', () => {
  it('默认我的待办；页签带数量角标，切换页签时按页签请求并同步 ?tab=', async () => {
    const listDocs = jest.fn(
      async (_query: WorkflowDocQuery): Promise<WorkflowDocPage> => ({
        rows: [],
        total: 0,
        tabCounts: TAB_COUNTS,
      }),
    );
    mockPlatform((query) => listDocs(query));

    renderPage('/lowcode-engine/app/workflow/todo');

    await waitFor(() => {
      expect(listDocs).toHaveBeenCalled();
      expect(listDocs.mock.calls[0][0].tab).toBe('todo');
      expect(listDocs.mock.calls[0][0].terminal).toBe('app');
      expect(listDocs.mock.calls[0][0].page).toBe(1);
      expect(listDocs.mock.calls[0][0].pageSize).toBe(10);
    });

    const todoTab = await screen.findByRole('tab', { name: /我的待办/ });
    expect(todoTab.textContent).toContain('6');
    expect(screen.getByRole('tab', { name: /全部/ }).textContent).toContain(
      '10',
    );

    const labels: Array<[string, string]> = [
      ['我发起的', 'started'],
      ['我的已办', 'done'],
      ['全部', 'all'],
      ['我的暂存', 'draft'],
    ];
    for (const [label, key] of labels) {
      fireEvent.click(screen.getByRole('tab', { name: new RegExp(label) }));
      await waitFor(() => {
        const last = listDocs.mock.calls[listDocs.mock.calls.length - 1][0];
        expect(last.tab).toBe(key);
        expect(last.page).toBe(1);
      });
      expect(screen.getByTestId('location').textContent).toBe(
        `todo /lowcode-engine/app/workflow/todo?tab=${key}`,
      );
    }
    const keys = new Set(listDocs.mock.calls.map((call) => call[0].tab));
    expect(keys).toEqual(new Set(['draft', 'started', 'todo', 'done', 'all']));
  });

  it('支持 ?tab= 参数直接进入指定页签', async () => {
    const listDocs = jest.fn(
      async (_query: WorkflowDocQuery): Promise<WorkflowDocPage> => ({
        rows: [],
        total: 0,
        tabCounts: TAB_COUNTS,
      }),
    );
    mockPlatform((query) => listDocs(query));

    renderPage('/lowcode-engine/app/workflow/todo?tab=started');

    await waitFor(() => {
      expect(listDocs).toHaveBeenCalled();
      expect(listDocs.mock.calls[0][0].tab).toBe('started');
    });
    const tab = await screen.findByRole('tab', { name: /我发起的/ });
    expect(tab.getAttribute('aria-selected')).toBe('true');
  });

  it('卡片按 ops 决定进入审批页或详情页', async () => {
    mockPlatform(async () => ({
      rows: [
        makeRow({
          recordId: '10028',
          title: '3号装车泵',
          taskId: 'wft-l4-01-dept',
          ops: ['view', 'approve', 'progress'],
        }),
        makeRow({
          recordId: '10029',
          title: 'LNG储罐 T-101',
          taskId: null,
          ops: ['view', 'progress'],
        }),
      ],
      total: 2,
      tabCounts: TAB_COUNTS,
    }));

    renderPage('/lowcode-engine/app/workflow/todo');

    const approveCard = await screen.findByRole('button', {
      name: '审批 3号装车泵',
    });
    fireEvent.click(approveCard);
    expect((await screen.findByTestId('location')).textContent).toBe(
      'approval /lowcode-engine/app/workflow/approval/LDG0004/10028?taskId=wft-l4-01-dept&ledgerName=%E8%AE%BE%E5%A4%87%E6%A3%80%E4%BF%AE%E7%94%B3%E8%AF%B7',
    );

    // 返回任务列表再点第二条卡片（详情路由）
    renderPage('/lowcode-engine/app/workflow/todo');
    const detailCard = await screen.findByRole('button', {
      name: '查看 LNG储罐 T-101',
    });
    fireEvent.click(detailCard);
    const locations = await screen.findAllByTestId('location');
    expect(
      locations.some((node) =>
        node.textContent?.includes(
          'detail /lowcode-engine/app/ledger/LDG0004/record/10029',
        ),
      ),
    ).toBe(true);
  });
});
