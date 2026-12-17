import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ledgerService } from '../../engine/service';
import { __resetStoreForTest } from '../../engine/store';

type WorkflowDocPage = Awaited<
  ReturnType<typeof ledgerService.listWorkflowDocs>
>;
type WorkflowDocQuery = Parameters<typeof ledgerService.listWorkflowDocs>[0];

let WorkflowCenterPage: typeof import('../index').default;

beforeAll(() => {
  Object.assign(globalThis, { React });
  WorkflowCenterPage = jest.requireActual<{
    default: typeof WorkflowCenterPage;
  }>('../index').default;
});

const EMPTY_PAGE: WorkflowDocPage = {
  rows: [],
  total: 0,
  tabCounts: { draft: 1, started: 2, todo: 3, done: 4, all: 5 },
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
  jest.spyOn(ledgerService, 'listOptionSources').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue([]);
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('流程审批集中页（Q04 验收 6.1.1／6.1.2）', () => {
  it('默认打开「我的待办」；切换五个页签时分别按页签请求数据；筛选参数正确传递', async () => {
    const listDocs = jest.fn().mockResolvedValue(EMPTY_PAGE);
    mockPlatform(listDocs);

    render(
      <MemoryRouter>
        <App>
          <WorkflowCenterPage />
        </App>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(listDocs).toHaveBeenCalled();
      expect(listDocs.mock.calls[0][0].tab).toBe('todo');
      expect(listDocs.mock.calls[0][0].page).toBe(1);
      expect(listDocs.mock.calls[0][0].pageSize).toBe(10);
    });

    for (const label of ['我发起的', '我的已办', '全部', '我的暂存']) {
      const tab = await screen.findByRole('tab', { name: new RegExp(label) });
      fireEvent.click(tab);
    }
    const keys = listDocs.mock.calls.map((call) => call[0].tab);
    expect(new Set(keys)).toEqual(
      new Set(['draft', 'started', 'todo', 'done', 'all']),
    );

    const keywordInput = screen.getByLabelText('单据名称/编号');
    fireEvent.change(keywordInput, { target: { value: '检修' } });
    const queryForm = document.querySelector(
      'form[aria-label="流程审批查询"]',
    ) as HTMLFormElement;
    expect(queryForm).toBeTruthy();
    fireEvent.submit(queryForm);

    await waitFor(
      () => {
        const last = listDocs.mock.calls[listDocs.mock.calls.length - 1][0];
        expect(last.keyword).toBe('检修');
        expect(last.tab).toBe('draft');
        expect(last.page).toBe(1);
      },
      { timeout: 3000 },
    );
  });

  it('「+ 新增」调用 listAddableWorkflowLedgers 列出可选台账（含 0 条记录台账）', async () => {
    mockPlatform(async () => EMPTY_PAGE);
    const addableSpy = jest
      .spyOn(ledgerService, 'listAddableWorkflowLedgers')
      .mockResolvedValue([
        {
          ledgerId: 'L6',
          ledgerCode: 'LDG0006',
          ledgerName: '零记录审批台账',
        },
      ]);

    render(
      <MemoryRouter>
        <App>
          <WorkflowCenterPage />
        </App>
      </MemoryRouter>,
    );

    const addButton = await screen.findByRole('button', { name: /新增/ });
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(addableSpy).toHaveBeenCalledWith('web');
    });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('选择台账')).toBeTruthy();
    const select = await within(dialog).findByLabelText('台账');
    fireEvent.mouseDown(select);
    expect(await screen.findByText('零记录审批台账')).toBeTruthy();
  });

  it('操作列按 row.ops 渲染；删除需要二次确认', async () => {
    const row: WorkflowDocPage['rows'][number] & {
      ledgerCode: string;
      taskId: string | null;
      instanceId: string | null;
    } = {
      ledgerId: 'L4',
      ledgerCode: 'LDG0004',
      ledgerName: '设备检修申请',
      recordId: '10001',
      title: '空压机检修',
      code: 'BX-20261216-001',
      initiatorId: 'u-zhangsan',
      initiatorName: '张三',
      deptName: '信息部',
      currentNodeName: '部门负责人审批',
      status: { optionId: 'oi-wf-pending', label: '待审批', color: 'warning' },
      startedAt: '2026-12-16 09:00:00',
      updatedAt: '2026-12-16 09:05:00',
      taskId: null,
      instanceId: 'wfi-1',
      ops: ['view', 'delete'],
      pendingOperationKey: null,
    };
    mockPlatform(async () => ({
      rows: [row],
      total: 1,
      tabCounts: { draft: 0, started: 1, todo: 1, done: 0, all: 1 },
    }));
    const deleteSpy = jest
      .spyOn(ledgerService, 'deleteRecord')
      .mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <App>
          <WorkflowCenterPage />
        </App>
      </MemoryRouter>,
    );

    expect(await screen.findByText('空压机检修 BX-20261216-001')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('审批') }),
    ).toBeNull();
    const rowDelete = screen.getAllByRole('button', {
      name: buttonName('删除'),
    })[0];
    fireEvent.click(rowDelete);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/确定删除这条记录/)).toBeTruthy();
    expect(deleteSpy).not.toHaveBeenCalled();

    const confirmButtons = within(dialog).getAllByRole('button', {
      name: buttonName('删除'),
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('L4', '10001');
    });
  });
});
