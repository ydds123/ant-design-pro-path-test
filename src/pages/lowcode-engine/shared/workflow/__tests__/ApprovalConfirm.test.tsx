import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import type {
  ApprovalNode,
  LedgerRecord,
  User,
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

const ZHANGSAN = makeUser('u-zhangsan', '张三');

function approvalFixture(
  signRequired: boolean,
  signOverrides: Partial<ApprovalNode['sign']> = {},
  signerList: ApprovalForm['signers'] = [{ userId: 'u-sunqi', name: '孙七' }],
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
      ...signOverrides,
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
    signers: signerList,
    operations: node.operations,
    defaultBackTargetId: 'wf-start',
    pendingOperation: null,
  };
}

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([]);
});

describe('审批确认弹窗（Q04 验收 6.1.3）', () => {
  it('附件选择 png 被拒绝并提示', async () => {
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

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, {
      target: {
        files: [new File(['x'], 'photo.png', { type: 'image/png' })],
      },
    });
    expect(
      (await screen.findAllByText('不支持该文件格式，请选择支持的文件')).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('photo.png')).toBeNull();
    expect(approveSpy).not.toHaveBeenCalled();
  });

  it('节点需要签字但未签时确定按钮禁用，也不调用审批接口', async () => {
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

    expect(await screen.findByText('签字人姓名')).toBeTruthy();
    const confirmButton = screen.getByRole('button', {
      name: buttonName('确认'),
    }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    expect(screen.getByText('请完成签字')).toBeTruthy();
    fireEvent.click(confirmButton);
    await waitFor(() => {
      expect(approveSpy).not.toHaveBeenCalled();
    });
  });
});

function mockCanvasSupport(): void {
  const context = {
    clearRect: jest.fn(),
    drawImage: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    lineCap: 'round',
    lineJoin: 'round',
    lineWidth: 1,
    strokeStyle: '',
  };
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  jest
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,SIG');
}

async function signPad(canvas: HTMLCanvasElement): Promise<void> {
  fireEvent.pointerDown(canvas, {
    clientX: 10,
    clientY: 10,
    pointerId: 1,
  });
  await waitFor(() => {
    expect(canvas.parentElement?.textContent).toContain('已签字');
  });
  fireEvent.pointerUp(canvas, {
    clientX: 20,
    clientY: 20,
    pointerId: 1,
  });
}

describe('FX11 签字区（不限/指定、单签/多签）', () => {
  it('不限签字 + 多签：默认一块手写板、姓名默认本人可改，可「添加签字」追加 2 块并删除保留至少一块', async () => {
    const approveSpy = jest
      .spyOn(ledgerService, 'approveTask')
      .mockResolvedValue(RECORD);
    jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([ZHANGSAN]);
    mockCanvasSupport();
    render(
      <App>
        <ApprovalConfirm
          open
          taskId="wft-1"
          approval={approvalFixture(true, { scope: 'any', multiple: true }, [])}
          values={{}}
          baseRev={1}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );

    await waitFor(() => {
      expect(
        (screen.getByLabelText('签字人姓名') as HTMLInputElement).value,
      ).toBe('张三');
    });
    const nameInput = screen.getByLabelText('签字人姓名') as HTMLInputElement;
    expect(nameInput.getAttribute('maxlength')).toBe('20');
    expect(
      screen.getAllByRole('button', { name: buttonName('删除签字') }),
    ).toHaveLength(1);
    expect(
      (
        screen.getByRole('button', {
          name: buttonName('删除签字'),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    const addButton = screen.getByRole('button', {
      name: /添\s*加\s*签\s*字/,
    });
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    expect(screen.getAllByLabelText('签字人姓名')).toHaveLength(3);
    expect(document.querySelectorAll('canvas')).toHaveLength(3);

    fireEvent.change(screen.getAllByLabelText('签字人姓名')[0], {
      target: { value: '现场人员甲' },
    });
    expect(
      (screen.getAllByLabelText('签字人姓名')[0] as HTMLInputElement).value,
    ).toBe('现场人员甲');

    const deleteButtons = screen.getAllByRole('button', {
      name: buttonName('删除签字'),
    });
    fireEvent.click(deleteButtons[2]);
    expect(document.querySelectorAll('canvas')).toHaveLength(2);
    const remainingDeletes = screen.getAllByRole('button', {
      name: buttonName('删除签字'),
    });
    expect((remainingDeletes[0] as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(remainingDeletes[1]);
    expect(document.querySelectorAll('canvas')).toHaveLength(1);
    expect(
      (
        screen.getByRole('button', {
          name: buttonName('删除签字'),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /添\s*加\s*签\s*字/ }));
    expect(document.querySelectorAll('canvas')).toHaveLength(2);

    const canvases = Array.from(
      document.querySelectorAll('canvas'),
    ) as HTMLCanvasElement[];
    await signPad(canvases[0]);
    await signPad(canvases[1]);
    const confirmButton = screen.getByRole('button', {
      name: buttonName('确认'),
    }) as HTMLButtonElement;
    await waitFor(() => {
      expect(confirmButton.disabled).toBe(false);
    });
    fireEvent.click(confirmButton);
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalled();
    });
    const payload = approveSpy.mock.calls[0]?.[0];
    expect(payload?.signatures).toHaveLength(2);
    expect(
      payload?.signatures.every(
        (item: { userId: string; image: string }) =>
          item.userId === 'u-zhangsan' && item.image.length > 0,
      ),
    ).toBe(true);
  });

  it('指定签字 + 多签（范围 2 人）：只签 1 人时确定按钮禁用，全部签完可确认', async () => {
    const approveSpy = jest
      .spyOn(ledgerService, 'approveTask')
      .mockResolvedValue(RECORD);
    jest.spyOn(ledgerService, 'listUsers').mockResolvedValue([ZHANGSAN]);
    mockCanvasSupport();
    const signers = [
      { userId: 'u-sunqi', name: '孙七' },
      { userId: 'u-lisi', name: '李四' },
    ];
    render(
      <App>
        <ApprovalConfirm
          open
          taskId="wft-1"
          approval={approvalFixture(
            true,
            { scope: 'designated', multiple: true },
            signers,
          )}
          values={{}}
          baseRev={1}
          onCancel={jest.fn()}
          onDone={jest.fn()}
        />
      </App>,
    );

    expect(
      await screen.findByText('已签 0 / 2 人，需全部签完才能确定'),
    ).toBeTruthy();
    const confirmButton = screen.getByRole('button', {
      name: buttonName('确认'),
    }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    const comboboxes = screen.getAllByRole('combobox');
    const signerSelect = comboboxes[comboboxes.length - 1];
    const canvas = document.querySelector('canvas') as HTMLCanvasElement;
    await signPad(canvas);
    await waitFor(() => {
      expect(
        screen.getByText('已签 1 / 2 人，需全部签完才能确定'),
      ).toBeTruthy();
    });
    expect(confirmButton.disabled).toBe(true);

    fireEvent.mouseDown(signerSelect);
    const option = await screen.findByText('李四');
    fireEvent.click(option);
    const secondCanvas = document.querySelector('canvas') as HTMLCanvasElement;
    await signPad(secondCanvas);
    await waitFor(() => {
      expect(screen.getByText('已签 2 / 2 人')).toBeTruthy();
    });
    await waitFor(() => {
      expect(confirmButton.disabled).toBe(false);
    });
    fireEvent.click(confirmButton);
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalled();
    });
    const payload = approveSpy.mock.calls[0]?.[0];
    expect(payload?.signatures).toHaveLength(2);
    expect(
      payload?.signatures.map(
        (item: { userId: string; image: string }) => item.userId,
      ),
    ).toEqual(['u-sunqi', 'u-lisi']);
  });
});
