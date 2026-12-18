import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';
import type {
  ApprovalNode,
  LedgerRecord,
  WorkflowInstance,
  WorkflowTask,
} from '../../../engine/types';

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

let AppApprovalPage: typeof import('../AppApprovalPage').default;

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
  AppApprovalPage = jest.requireActual<{
    default: typeof AppApprovalPage;
  }>('../AppApprovalPage').default;
});

const RECORD: LedgerRecord = {
  id: '10028',
  ledgerId: 'L4',
  values: {},
  sys: {
    createDeptId: 'd-it',
    createBy: 'u-zhangsan',
    updateDeptId: 'd-it',
    updateBy: 'u-zhangsan',
    createTime: '2026-12-15 09:20:00',
    updateTime: '2026-12-15 09:25:00',
    businessNo: 'BX-1',
    version: 1,
    status: 'oi-wf-pending',
    taskNodeName: '部门负责人审批',
    taskAssignee: ['u-sunqi'],
    workflowInstanceId: 'wfi-1',
  },
  deleted: false,
  rev: 2,
};

const TASK: WorkflowTask = {
  id: 'wft-1',
  instanceId: 'wfi-1',
  nodeId: 'wf-dept',
  nodeName: '部门负责人审批',
  status: 'pending',
  assigneeIds: ['u-sunqi'],
  openToAll: false,
  mode: 'any',
  ratio: null,
  approvedByIds: [],
  createdAt: '2026-12-15 09:25:00',
  completedAt: null,
};

const INSTANCE: WorkflowInstance = {
  id: 'wfi-1',
  ledgerId: 'L4',
  recordId: '10028',
  definitionVersion: 1,
  status: 'running',
  currentNodeId: 'wf-dept',
  pendingOperation: null,
  startedBy: 'u-zhangsan',
  startedAt: '2026-12-15 09:25:00',
  endedAt: null,
};

const OPERATION_LABELS = {
  approve: '审批',
  draft: '暂存',
  transfer: '转办',
  terminate: '终止',
  back: '退回',
} as const;

function operationsOf(
  keys: Array<'back' | 'terminate' | 'transfer'>,
): ApprovalNode['operations'] {
  return (
    ['approve', 'draft', ...keys] as Array<
      'approve' | 'draft' | 'back' | 'terminate' | 'transfer'
    >
  ).map((key) => ({
    key,
    label: OPERATION_LABELS[key],
    category: key === 'approve' || key === 'draft' ? 'primary' : 'other',
    effectAfterNodeId: null,
  }));
}

function approvalFixture(operations: ApprovalNode['operations']): ApprovalForm {
  const node: ApprovalNode = {
    id: 'wf-dept',
    kind: 'approval',
    name: '部门负责人审批',
    position: { x: 0, y: 0 },
    defaultComment: '同意。',
    statusOptionId: 'oi-wf-pending',
    fieldPermissions: [],
    fieldDefaults: [],
    operations,
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: ['u-sunqi'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: false,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
    },
    mode: 'any',
    ratio: null,
  };
  return {
    task: TASK,
    instance: INSTANCE,
    record: RECORD,
    form: { canvas: [], fields: {} },
    node,
    backTargets: [{ nodeId: 'wf-start', nodeName: '发起人' }],
    signers: [{ userId: 'u-sunqi', name: '孙七' }],
    operations,
    defaultBackTargetId: 'wf-start',
    pendingOperation: null,
    signatureMethod: 'face',
  };
}

function mockPlatform(approval: ApprovalForm) {
  jest.spyOn(ledgerService, 'getApprovalForm').mockResolvedValue(approval);
  jest.spyOn(ledgerService, 'listOptionSources').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listRoles').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listBusinessData').mockResolvedValue({
    analysisObject: [],
    analysisUnit: [],
    measure: [],
    area: [],
    workPermit: [],
    contractorPerson: [],
    mixPerson: [],
    contractorCompany: [],
    empCert: [],
    contractorCert: [],
    mixCert: [],
    deptOrCompany: [],
    mobileCamera: [],
  });
}

function renderPage() {
  return render(
    <App>
      <MemoryRouter
        initialEntries={[
          '/lowcode-engine/app/workflow/approval/LDG0004/10028?taskId=wft-1&ledgerName=%E8%AE%BE%E5%A4%87%E6%A3%80%E4%BF%AE%E7%94%B3%E8%AF%B7',
        ]}
      >
        <Routes>
          <Route
            path="/lowcode-engine/app/workflow/approval/:code/:recordId"
            element={<AppApprovalPage />}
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

describe('APP 审批页（Q05 验收 5.1.2）', () => {
  it('页头标题为「{台账名称}审批」，底部有更多/暂存/审批；更多面板按节点操作显示', async () => {
    mockPlatform(approvalFixture(operationsOf(['back', 'terminate'])));
    renderPage();

    expect(await screen.findByText('设备检修申请审批')).toBeTruthy();
    const moreButton = await screen.findByRole('button', {
      name: buttonName('更多'),
    });
    expect(
      screen.getByRole('button', { name: buttonName('暂存') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('审批') }),
    ).toBeTruthy();

    fireEvent.click(moreButton);
    expect(await screen.findByText('退回')).toBeTruthy();
    expect(screen.getByText('终止')).toBeTruthy();
    expect(screen.queryByText('转办')).toBeNull();
  });

  it('节点开启转办时面板显示转办、不显示退回', async () => {
    mockPlatform(approvalFixture(operationsOf(['terminate', 'transfer'])));
    renderPage();

    const moreButton = await screen.findByRole('button', {
      name: buttonName('更多'),
    });
    fireEvent.click(moreButton);
    expect(await screen.findByText('转办')).toBeTruthy();
    expect(screen.getByText('终止')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText('退回')).toBeNull();
    });
  });

  it('三项操作都关闭时隐藏「更多」按钮', async () => {
    mockPlatform(approvalFixture(operationsOf([])));
    renderPage();

    expect(await screen.findByText('设备检修申请审批')).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: buttonName('暂存') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('更多') }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: buttonName('审批') }),
    ).toBeTruthy();
  });

  it('按配置排列底部按钮：更多 + 主要操作（文案用 label），其他操作放进底部面板', async () => {
    mockPlatform(
      approvalFixture([
        {
          key: 'terminate',
          label: '申请终止',
          category: 'primary',
          effectAfterNodeId: 'wf-term',
        },
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'other',
          effectAfterNodeId: null,
        },
        {
          key: 'back',
          label: '退回',
          category: 'other',
          effectAfterNodeId: null,
        },
      ]),
    );
    renderPage();

    const moreButton = await screen.findByRole('button', {
      name: buttonName('更多'),
    });
    const terminateButton = screen.getByRole('button', {
      name: buttonName('申请终止'),
    });
    const approveButton = screen.getByRole('button', {
      name: buttonName('审批'),
    });
    expect(terminateButton.className).toContain('ant-btn-primary');
    expect(approveButton.className).not.toContain('ant-btn-primary');
    fireEvent.click(moreButton);
    expect(await screen.findByText('暂存')).toBeTruthy();
    expect(screen.getByText('退回')).toBeTruthy();
  });
});
