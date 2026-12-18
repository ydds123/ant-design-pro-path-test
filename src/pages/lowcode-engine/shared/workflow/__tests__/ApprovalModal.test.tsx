import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import { createMemoryStorage } from '../../../engine/storage';
import type {
  ApprovalNode,
  LedgerRecord,
  TextField,
  User,
  WorkflowInstance,
  WorkflowTask,
} from '../../../engine/types';
import {
  __setApprovalDraftCacheStorageForTest,
  clearAllApprovalDraftCaches,
} from '../approvalDraftCache';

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

function makeUser(id: string, name: string): User {
  return {
    id,
    name,
    deptId: 'd-it',
    roleIds: [],
    postIds: [],
    enabled: true,
  };
}

function approvalFixture(
  operations: ApprovalNode['operations'],
  pendingOperation: WorkflowInstance['pendingOperation'] = null,
): ApprovalForm {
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
    instance: { ...INSTANCE, pendingOperation },
    record: RECORD,
    form: { canvas: [], fields: {} },
    node,
    backTargets: [{ nodeId: 'wf-dept', nodeName: '部门负责人审批' }],
    signers: [{ userId: 'u-sunqi', name: '孙七' }],
    operations,
    defaultBackTargetId: 'wf-dept',
    pendingOperation,
    signatureMethod: 'face',
  };
}

function mockPlatform(approval: ApprovalForm, users: User[] = []) {
  jest.spyOn(ledgerService, 'getApprovalForm').mockResolvedValue(approval);
  jest.spyOn(ledgerService, 'listOptionSources').mockResolvedValue([]);
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue(users);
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
  __setApprovalDraftCacheStorageForTest(createMemoryStorage());
  clearAllApprovalDraftCaches();
});

afterAll(() => {
  __setApprovalDraftCacheStorageForTest(null);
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

describe('FX11 审批弹窗按钮排列与待生效目标', () => {
  const pendingTerminate = {
    key: 'terminate' as const,
    fromNodeId: 'wf-dept',
    requestedBy: 'u-sunqi',
    requestedAt: '2026-12-17 09:00:00',
    comment: '设备报废',
    targetUserId: null,
    approvalNodeId: 'wf-dept',
  };

  it('按 operations 顺序从左到右排「更多」和主要操作，最右主要操作为 primary 样式', async () => {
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

    await screen.findByRole('button', { name: /更\s*多/ });
    const footerButtons = Array.from(
      document.querySelectorAll('.ant-modal-footer button'),
    ) as HTMLButtonElement[];
    expect(
      footerButtons.map((button) =>
        (button.textContent ?? '').replace(/\s+/g, ''),
      ),
    ).toEqual(['更多', '审批', '申请终止']);
    expect(footerButtons[1].className).not.toContain('ant-btn-primary');
    expect(footerButtons[2].className).toContain('ant-btn-primary');

    fireEvent.click(footerButtons[0]);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('暂存')).toBeTruthy();
    expect(within(menu).getByText('退回')).toBeTruthy();
    expect(within(menu).queryByText('申请终止')).toBeNull();
    expect(within(menu).queryByText('审批')).toBeNull();
  });

  it('待生效审批目标只保留审批和退回，并显示顶部 Alert', async () => {
    mockPlatform(
      approvalFixture(
        [
          {
            key: 'approve',
            label: '审批',
            category: 'primary',
            effectAfterNodeId: null,
          },
          {
            key: 'back',
            label: '退回',
            category: 'other',
            effectAfterNodeId: null,
          },
        ],
        pendingTerminate,
      ),
      [makeUser('u-sunqi', '孙七')],
    );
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

    expect(
      await screen.findByText(
        '孙七 申请终止，原因：设备报废。同意即生效，退回即作废。',
      ),
    ).toBeTruthy();
    const footerButtons = Array.from(
      document.querySelectorAll('.ant-modal-footer button'),
    ) as HTMLButtonElement[];
    expect(
      footerButtons.map((button) =>
        (button.textContent ?? '').replace(/\s+/g, ''),
      ),
    ).toEqual(['更多', '审批']);
    fireEvent.click(footerButtons[0]);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('退回')).toBeTruthy();
    expect(within(menu).queryByText('暂存')).toBeNull();
    expect(within(menu).queryByText('终止')).toBeNull();
    expect(within(menu).queryByText('转办')).toBeNull();
  });
});

function approvalWithTextField(): ApprovalForm {
  const nameField: TextField = {
    id: 'fld-name',
    type: 'text',
    name: '隐患名称',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-01-01 00:00:00',
    binding: { kind: 'column', column: 'f_name', columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
  const fixture = approvalFixture(operationsOf([]));
  fixture.form = {
    canvas: [
      {
        kind: 'group',
        id: 'grp-1',
        name: '基本信息',
        fieldIds: ['fld-name'],
      },
    ],
    fields: { 'fld-name': nameField },
  };
  fixture.node = {
    ...fixture.node,
    fieldPermissions: [
      {
        ref: { kind: 'field', fieldId: 'fld-name' },
        visible: true,
        editable: true,
        required: false,
      },
    ],
  };
  return fixture;
}

describe('审批表单意外退出本地暂存', () => {
  it('未点击暂存就关闭弹窗后，重新打开自动恢复并提示', async () => {
    mockPlatform(approvalWithTextField());
    const view = render(
      <App>
        <ApprovalModal
          open
          taskId="wft-1"
          ledgerName="设备检修申请"
          onCancel={jest.fn()}
        />
      </App>,
    );
    const input = (await screen.findByLabelText(
      '隐患名称',
    )) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '未暂存的隐患' } });
    expect(input.value).toBe('未暂存的隐患');
    view.unmount();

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
    expect(await screen.findByText('已恢复上次未暂存的填写内容')).toBeTruthy();
    expect(
      ((await screen.findByLabelText('隐患名称')) as HTMLInputElement).value,
    ).toBe('未暂存的隐患');

    fireEvent.click(screen.getByRole('button', { name: '清除缓存' }));
    await waitFor(() => {
      expect(screen.queryByText('已恢复上次未暂存的填写内容')).toBeNull();
    });
    expect((screen.getByLabelText('隐患名称') as HTMLInputElement).value).toBe(
      '',
    );
  });

  it('点击暂存成功后清除缓存，下次打开不再恢复', async () => {
    mockPlatform(approvalWithTextField());
    const saveDraft = jest
      .spyOn(ledgerService, 'saveTaskDraft')
      .mockResolvedValue({
        ...RECORD,
        rev: 2,
        values: { 'fld-name': '已暂存的隐患' },
      });
    const view = render(
      <App>
        <ApprovalModal
          open
          taskId="wft-1"
          ledgerName="设备检修申请"
          onCancel={jest.fn()}
        />
      </App>,
    );
    const input = (await screen.findByLabelText(
      '隐患名称',
    )) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '已暂存的隐患' } });
    fireEvent.click(screen.getByRole('button', { name: /暂\s*存/ }));
    await waitFor(() => {
      expect(saveDraft).toHaveBeenCalledTimes(1);
    });
    await screen.findByText('已暂存');
    view.unmount();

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
    const reopened = (await screen.findByLabelText(
      '隐患名称',
    )) as HTMLInputElement;
    expect(reopened.value).toBe('');
    expect(screen.queryByText('已恢复上次未暂存的填写内容')).toBeNull();
  });
});
