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

let ApprovalConfirm: typeof import('../ApprovalConfirm').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ApprovalConfirm = jest.requireActual<{
    default: typeof ApprovalConfirm;
  }>('../ApprovalConfirm').default;
});

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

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

function approvalFixture(signRequired: boolean): ApprovalForm {
  const node: ApprovalNode = {
    id: 'wf-dept',
    kind: 'approval',
    name: '部门负责人审批',
    position: { x: 0, y: 0 },
    defaultComment: '同意。',
    statusOptionId: 'oi-wf-pending',
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [
      {
        key: 'approve',
        label: '审批',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'draft',
        label: '暂存',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'back',
        label: '退回',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'terminate',
        label: '终止',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'transfer',
        label: '转办',
        category: 'other',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: ['u-sunqi'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: signRequired,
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
    operations: node.operations,
    defaultBackTargetId: 'wf-start',
    pendingOperation: null,
    signatureMethod: 'face',
  };
}

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listPosts').mockResolvedValue([]);
});

describe('审批确认弹窗（Q04 验收 6.1.3）', () => {
  it('不再显示附件与抄送，确认时附件和抄送传空数组', async () => {
    const approveSpy = jest
      .spyOn(ledgerService, 'approveTask')
      .mockResolvedValue(RECORD);
    render(
      <App>
        <ApprovalConfirm
          open
          taskId="wft-1"
          approval={approvalFixture(false)}
          values={{}}
          baseRev={1}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );

    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByText('附件')).toBeNull();
    expect(screen.queryByText('抄送')).toBeNull();
    expect(screen.queryByPlaceholderText('请选择抄送人员')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledTimes(1);
    });
    expect(approveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [],
        ccUserIds: [],
      }),
    );
  });

  it('节点需要签字时点击确认先进入签字步骤，未签不调用审批接口', async () => {
    const approveSpy = jest
      .spyOn(ledgerService, 'approveTask')
      .mockResolvedValue(RECORD);
    render(
      <App>
        <ApprovalConfirm
          open
          taskId="wft-1"
          approval={approvalFixture(true)}
          values={{}}
          baseRev={1}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );

    fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));

    expect(await screen.findByText('请将人像对准取景框')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('拍照') }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(approveSpy).not.toHaveBeenCalled();
    });
  });
});
