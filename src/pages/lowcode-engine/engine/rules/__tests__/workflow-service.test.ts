import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { LedgerRecord } from '../../types';

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

function recordOf(id: string): LedgerRecord {
  const record = getState().records.find((item) => item.id === id);
  if (!record) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return record;
}

function taskOf(id: string) {
  const task = getState().workflowTasks.find((item) => item.id === id);
  if (!task) {
    throw new Error(`任务 ${id} 不存在`);
  }
  return task;
}

async function captureError(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('submitRecord 提交审批（契约 v2.0）', () => {
  it('创建人提交草稿：到达部门负责人审批并写入待审批状态与办理人', async () => {
    const saved = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
    });
    expect(saved.sys.status).toBe('oi-wf-pending');
    expect(saved.sys.taskNodeName).toBe('部门负责人审批');
    expect(saved.sys.taskAssignee).toEqual(['u-sunqi']);
    const instanceId = saved.sys.workflowInstanceId;
    expect(instanceId).toBeTruthy();
    const instance = getState().workflowInstances.find(
      (item) => item.id === instanceId,
    );
    expect(instance).toMatchObject({
      status: 'running',
      currentNodeId: 'wf-l4-dept',
      pendingOperation: null,
      startedBy: 'u-zhangsan',
    });
    const task = getState().workflowTasks.find(
      (item) => item.instanceId === instanceId,
    );
    expect(task).toMatchObject({
      nodeId: 'wf-l4-dept',
      status: 'pending',
      assigneeIds: ['u-sunqi'],
      openToAll: false,
    });
    const submitAction = getState().workflowActions.find(
      (item) => item.instanceId === instanceId && item.action === 'submit',
    );
    expect(submitAction?.nodeName).toBe('申请阶段');
    expect(submitAction?.transferToId).toBeNull();
    expect(submitAction?.signatures).toEqual([]);
  });

  it('四维度交集为空时任务 openToAll：办理人为空、记录办理人为空数组', async () => {
    updateState((draft) => {
      const record = draft.records.find((item) => item.id === '10026');
      if (record) {
        record.sys.createDeptId = 'd-root';
      }
    });
    const saved = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
    });
    expect(saved.sys.taskAssignee).toEqual([]);
    const task = getState().workflowTasks.find(
      (item) => item.instanceId === saved.sys.workflowInstanceId,
    );
    expect(task).toMatchObject({
      openToAll: true,
      assigneeIds: [],
    });
  });

  it('审批中、已通过记录不能重复提交；不涉及审批的台账拒绝提交', async () => {
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10028',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: '当前记录状态不能提交审批，请刷新后查看',
    });
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10033',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L1',
        recordId: '10001',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '该台账不涉及审批',
    });
  });

  it('无提交按钮权限返回 FORBIDDEN', async () => {
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-config');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => key !== 'ledger:LDG0004:submit',
        );
      }
    });
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权提交该记录',
    });
  });
});

describe('approveTask / backTask / terminateTask / withdrawInstance', () => {
  it('同意的完整流转：设备部审批 → 抄送 → 已通过，记录签字与抄送', async () => {
    switchUser('u-lisi');
    const before = recordOf('10031');
    const signature = {
      userId: 'u-lisi',
      method: 'handwrite' as const,
    };
    const saved = await ledgerService.approveTask({
      taskId: 'wft-l4-04-equip',
      terminal: 'web',
      baseRev: before.rev,
      values: {},
      comment: '同意实施',
      attachments: [],
      ccUserIds: [],
      signatures: [signature],
    });
    expect(saved.sys.status).toBe('oi-wf-approved');
    expect(saved.sys.taskNodeName).toBeNull();
    expect(saved.sys.taskAssignee).toBeNull();
    const instance = getState().workflowInstances.find(
      (item) => item.id === 'wfi-l4-04',
    );
    expect(instance?.status).toBe('approved');
    const approveAction = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(approveAction?.signatures).toEqual([
      {
        userId: 'u-lisi',
        signerName: '李四',
        image: getState().platform.userSignatures['u-lisi'],
        signedAt: expect.any(String),
        method: 'handwrite',
      },
    ]);
    const ccAction = getState().workflowActions.find(
      (item) => item.instanceId === 'wfi-l4-04' && item.action === 'cc',
    );
    expect(ccAction?.nodeName).toBe('抄送安环部');
    expect(ccAction?.ccUserIds).toEqual(['u-zhaoliu']);
  });

  it('非办理人不能审批、退回、终止；已处理任务返回 CONFLICT', async () => {
    switchUser('u-zhangsan');
    await expect(
      ledgerService.approveTask({
        taskId: 'wft-l4-04-equip',
        terminal: 'web',
        baseRev: recordOf('10031').rev,
        values: {},
        comment: '',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '你不是当前办理人，无法处理该任务',
    });
    switchUser('u-lisi');
    await expect(
      ledgerService.approveTask({
        taskId: 'wft-l4-04-dept',
        terminal: 'web',
        baseRev: recordOf('10031').rev,
        values: {},
        comment: '',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: '该任务已处理，请刷新后查看',
    });
  });

  it('openToAll 任务所有启用用户都可办理', async () => {
    switchUser('u-sunqi');
    const before = recordOf('10029');
    const saved = await ledgerService.approveTask({
      taskId: 'wft-l4-02-dept',
      terminal: 'web',
      baseRev: before.rev,
      values: {},
      comment: '同意。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(saved.sys.status).toBe('oi-wf-approved');
    const task = taskOf('wft-l4-02-dept');
    expect(task.status).toBe('completed');
    expect(task.approvedByIds).toEqual(['u-sunqi']);
  });

  it('退回发起人：记录状态取 actionStatus.back，办理人为发起人', async () => {
    switchUser('u-sunqi');
    const saved = await ledgerService.backTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      targetNodeId: 'wf-l4-start',
      comment: '补充检修内容',
      attachments: [],
    });
    expect(saved.sys.status).toBe('oi-wf-rejected');
    expect(saved.sys.taskNodeName).toBeNull();
    expect(saved.sys.taskAssignee).toEqual(['u-zhangsan']);
    const instance = getState().workflowInstances.find(
      (item) => item.id === 'wfi-l4-01',
    );
    expect(instance?.status).toBe('back');
    const backAction = getState().workflowActions.find(
      (item) => item.instanceId === 'wfi-l4-01' && item.action === 'back',
    );
    expect(backAction?.targetNodeId).toBe('wf-l4-start');
  });

  it('退回到已完成的审批节点：重新解析办理人并保持 running', async () => {
    switchUser('u-lisi');
    const saved = await ledgerService.backTask({
      taskId: 'wft-l4-04-equip',
      terminal: 'web',
      targetNodeId: 'wf-l4-dept',
      comment: '资料不完整',
      attachments: [],
    });
    expect(saved.sys.status).toBe('oi-wf-rejected');
    expect(saved.sys.taskNodeName).toBe('部门负责人审批');
    expect(saved.sys.taskAssignee).toEqual(['u-lisi2']);
    const instance = getState().workflowInstances.find(
      (item) => item.id === 'wfi-l4-04',
    );
    expect(instance?.status).toBe('running');
    expect(instance?.currentNodeId).toBe('wf-l4-dept');
    const newTask = getState().workflowTasks.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.nodeId === 'wf-l4-dept' &&
        item.status === 'pending',
    );
    expect(newTask?.assigneeIds).toEqual(['u-lisi2']);
    expect(newTask?.openToAll).toBe(false);
  });

  it('节点关闭退回时返回 FORBIDDEN「当前节点未开放该操作」', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-equip',
      );
      if (node?.kind === 'approval') {
        node.operations = node.operations.filter(
          (operation) => operation.key !== 'back',
        );
      }
    });
    switchUser('u-lisi');
    await expect(
      ledgerService.backTask({
        taskId: 'wft-l4-04-equip',
        terminal: 'web',
        targetNodeId: 'wf-l4-dept',
        comment: '',
        attachments: [],
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前节点未开放该操作',
    });
  });

  it('终止：实例 terminated，记录写 actionStatus.terminate，待办取消', async () => {
    switchUser('u-lisi');
    const saved = await ledgerService.terminateTask({
      taskId: 'wft-l4-04-equip',
      terminal: 'web',
      comment: '条件不具备',
      attachments: [],
    });
    expect(saved.sys.status).toBe('oi-wf-terminated');
    expect(saved.sys.taskNodeName).toBeNull();
    expect(saved.sys.taskAssignee).toBeNull();
    const instance = getState().workflowInstances.find(
      (item) => item.id === 'wfi-l4-04',
    );
    expect(instance?.status).toBe('terminated');
    expect(taskOf('wft-l4-04-equip').status).toBe('cancelled');
  });

  it('撤回：仅发起人且实例 running；撤回后记录写 actionStatus.withdraw', async () => {
    switchUser('u-lisi');
    await expect(
      ledgerService.withdrawInstance({
        instanceId: 'wfi-l4-01',
        terminal: 'web',
        comment: '',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '仅发起人可以撤回该流程',
    });
    switchUser('u-zhangsan');
    const saved = await ledgerService.withdrawInstance({
      instanceId: 'wfi-l4-01',
      terminal: 'web',
      comment: '计划调整',
    });
    expect(saved.sys.status).toBe('oi-wf-withdrawn');
    expect(saved.sys.taskNodeName).toBeNull();
    expect(saved.sys.taskAssignee).toBeNull();
    const instance = getState().workflowInstances.find(
      (item) => item.id === 'wfi-l4-01',
    );
    expect(instance?.status).toBe('withdrawn');
    expect(taskOf('wft-l4-01-dept').status).toBe('cancelled');
    await expect(
      ledgerService.withdrawInstance({
        instanceId: 'wfi-l4-06',
        terminal: 'web',
        comment: '',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('getWorkflowDetail / getApprovalForm（契约 v2.0）', () => {
  it('返回启动版本的流程节点状态、走过的连线与流转记录', async () => {
    const detail = await ledgerService.getWorkflowDetail('L4', '10033', 'web');
    expect(detail.instance?.id).toBe('wfi-l4-06');
    const nodeById = new Map(detail.nodes.map((item) => [item.node.id, item]));
    expect(nodeById.get('wf-l4-equip')?.state).toBe('done');
    expect(nodeById.get('wf-l4-cc')?.state).toBe('done');
    expect(nodeById.get('wf-l4-equip')?.candidateCount).not.toBeNull();
    expect(nodeById.get('wf-l4-equip')?.modeLabel).toBe('任意一人通过');
    expect(
      detail.edges.find((edge) => edge.id === 'wfe-l4-condition-major')
        ?.traversed,
    ).toBe(true);
    expect(detail.records[0]).toMatchObject({
      nodeName: '申请阶段',
      actionLabel: '提交',
      handlerName: '张三',
    });
    const signed = detail.records.find((row) => row.signatures.length > 0);
    expect(signed?.signatures[0].userId).toBe('u-lisi');
  });

  it('从未提交的记录也能看进度：instance 为 null，节点全部未完成', async () => {
    const detail = await ledgerService.getWorkflowDetail('L4', '10026', 'web');
    expect(detail.instance).toBeNull();
    expect(detail.nodes.every((node) => node.state === 'pending')).toBe(true);
    expect(detail.records).toEqual([]);
  });

  it('getApprovalForm 返回节点、退回目标与签字候选人', async () => {
    switchUser('u-lisi');
    const form = await ledgerService.getApprovalForm('wft-l4-04-equip');
    expect(form.node.id).toBe('wf-l4-equip');
    expect(form.record.id).toBe('10031');
    expect(form.backTargets.map((item) => item.nodeId)).toEqual([
      'wf-l4-start',
      'wf-l4-dept',
    ]);
    expect(form.signers).toEqual([{ userId: 'u-lisi', name: '李四' }]);
    expect(form.operations).toEqual(form.node.operations);
    expect(form.operations.map((operation) => operation.key)).toEqual([
      'approve',
      'draft',
      'back',
      'terminate',
    ]);
    expect(form.defaultBackTargetId).toBe('wf-l4-dept');
    expect(form.pendingOperation).toBeNull();
    // openToAll 任务任何启用用户都可查看
    switchUser('u-zhaoliu');
    const openForm = await ledgerService.getApprovalForm('wft-l4-02-dept');
    expect(openForm.task.openToAll).toBe(true);
    switchUser('u-zhangsan');
    await expect(
      ledgerService.getApprovalForm('wft-l4-04-equip'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前用户不是该任务的办理人，无法查看审批表单',
    });
  });
});

describe('失败注入（流程服务）', () => {
  it('submitRecord 失败注入返回 FAILED 并移除一次性规则', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'f-1',
        op: 'submitRecord',
        mode: 'fail',
        message: '模拟提交失败',
        once: true,
      },
    ]);
    const error = await captureError(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
      }),
    );
    expect(error).toMatchObject({ code: 'FAILED', message: '模拟提交失败' });
    expect(getState().demo.faults).toHaveLength(0);
    expect(recordOf('10026').sys.status).toBe('oi-wf-draft');
  });
});
