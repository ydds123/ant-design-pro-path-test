import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import type {
  ApprovalNode,
  LedgerRecord,
  WorkflowInstance,
  WorkflowTask,
} from '../../../engine/types';

let ApprovalModal: typeof import('../ApprovalModal').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ApprovalModal = jest.requireActual<{
    default: typeof ApprovalModal;
  }>('../ApprovalModal').default;
});

const RECORD: LedgerRecord = {
  id: '10001',
  ledgerId: 'L4',
  values: {},
  sys: {
    createDeptId: 'd-it',
    createBy: 'u-zhangsan',
    updateDeptId: 'd-it',
    updateBy: 'u-zhangsan',
    createTime: '2026-12-16 09:00:00',
    updateTime: '2026-12-16 09:00:00',
    businessNo: 'BX-1',
    version: 1,
    status: 'oi-wf-pending',
    taskNodeName: '部门负责人审批',
    taskAssignee: ['u-sunqi'],
    workflowInstanceId: 'wfi-1',
  },
  deleted: false,
  rev: 1,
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
  createdAt: '2026-12-16 09:00:00',
  completedAt: null,
};

const INSTANCE: WorkflowInstance = {
  id: 'wfi-1',
  ledgerId: 'L4',
  recordId: '10001',
  definitionVersion: 1,
  status: 'running',
  currentNodeId: 'wf-dept',
  pendingOperation: null,
  startedBy: 'u-zhangsan',
  startedAt: '2026-12-16 09:00:00',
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

beforeEach(() => {
  jest.restoreAllMocks();
});

describe('审批弹窗「更多」（Q04 验收 6.1.4）', () => {
  it('按节点操作显示退回/终止/转办', async () => {
    mockPlatform(approvalFixture(operationsOf(['back', 'terminate'])));
    render(
      <App>
        <ApprovalModal
          open
          taskId="wft-1"
          ledgerName="设备检修申请"
          onCancel={jest.fn()}
        />
      </App>,
    );

    const more = await screen.findByRole('button', { name: /更\s*多/ });
    fireEvent.click(more);
    expect(await screen.findByText('退回')).toBeTruthy();
    expect(screen.getByText('终止')).toBeTruthy();
    expect(screen.queryByText('转办')).toBeNull();
    expect(screen.getByText('设备检修申请审批')).toBeTruthy();
  });

  it('三项都关闭时不显示「更多」', async () => {
    mockPlatform(approvalFixture(operationsOf([])));
    render(
      <App>
        <ApprovalModal
          open
          taskId="wft-1"
          ledgerName="设备检修申请"
          onCancel={jest.fn()}
        />
      </App>,
    );

    expect(await screen.findByRole('button', { name: /暂\s*存/ })).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /更\s*多/ })).toBeNull();
    });
  });
});
