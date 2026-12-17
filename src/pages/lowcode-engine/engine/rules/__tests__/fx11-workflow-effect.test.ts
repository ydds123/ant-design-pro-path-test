import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ApprovalNode,
  ConfigSnapshot,
  LedgerRecord,
  NodeOperation,
  NodeOperationKey,
  User,
  WorkflowConfig,
} from '../../types';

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

function instanceOf(id: string) {
  const instance = getState().workflowInstances.find((item) => item.id === id);
  if (!instance) {
    throw new Error(`实例 ${id} 不存在`);
  }
  return instance;
}

function mutateL4(mutator: (snapshot: ConfigSnapshot) => void): void {
  updateState((draft) => {
    const ledger = draft.ledgers.find((item) => item.id === 'L4');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    if (!version) {
      throw new Error('L4 正式版本缺失');
    }
    mutator(version.snapshot);
  });
}

function effectApprovalNode(
  id: string,
  name: string,
  userId: string,
): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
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
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'back',
        label: '退回',
        category: 'other',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: [userId] },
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
}

function configureDeptEffect(
  key: 'terminate' | 'transfer',
  targetId: string,
  addTarget: (workflow: WorkflowConfig) => void,
): void {
  mutateL4((snapshot) => {
    const workflow = snapshot.workflow;
    addTarget(workflow);
    const dept = workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'wf-l4-dept' && node.kind === 'approval',
    );
    if (!dept) {
      throw new Error('部门负责人审批节点缺失');
    }
    const existing = dept.operations.find((operation) => operation.key === key);
    if (existing) {
      existing.effectAfterNodeId = targetId;
    } else {
      dept.operations.push({
        key,
        label: key === 'terminate' ? '终止' : '转办',
        category: 'other',
        effectAfterNodeId: targetId,
      });
    }
    if (
      !workflow.edges.some(
        (edge) => edge.sourceId === 'wf-l4-dept' && edge.targetId === targetId,
      )
    ) {
      workflow.edges.push({
        id: `wfe-fx11-${key}-${targetId}`,
        sourceId: 'wf-l4-dept',
        targetId,
        condition: null,
        isDefault: false,
      });
    }
  });
}

function setupTerminateEffect(): void {
  configureDeptEffect('terminate', 'wf-l4-effect-term', (workflow) => {
    workflow.nodes.push(
      effectApprovalNode('wf-l4-effect-term', '终止审批', 'u-sunba'),
    );
  });
}

function setupTransferEffect(): void {
  configureDeptEffect('transfer', 'wf-l4-effect-transfer', (workflow) => {
    workflow.nodes.push(
      effectApprovalNode('wf-l4-effect-transfer', '转办审批', 'u-sunba'),
    );
  });
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('FX11 审批后生效：发起、同意、退回与正常审批', () => {
  it('发起终止 → 审批节点同意后实例终止并写终止后状态', async () => {
    setupTerminateEffect();
    switchUser('u-sunqi');
    const before = recordOf('10028');
    const requested = await ledgerService.terminateTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      comment: '设备已报废',
      attachments: [],
    });
    expect(requested.sys.status).toBe('oi-wf-processing');
    expect(requested.sys.taskNodeName).toBe('终止审批');
    expect(requested.sys.taskAssignee).toEqual(['u-sunba']);
    const instance = instanceOf('wfi-l4-01');
    expect(instance.status).toBe('running');
    expect(instance.currentNodeId).toBe('wf-l4-effect-term');
    expect(instance.pendingOperation).toMatchObject({
      key: 'terminate',
      fromNodeId: 'wf-l4-dept',
      requestedBy: 'u-sunqi',
      comment: '设备已报废',
      targetUserId: null,
      approvalNodeId: 'wf-l4-effect-term',
    });
    expect(taskOf('wft-l4-01-dept').status).toBe('completed');
    const pendingTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-effect-term' &&
        task.status === 'pending',
    );
    expect(pendingTask).toMatchObject({
      assigneeIds: ['u-sunba'],
      openToAll: false,
    });
    const requestAction = getState().workflowActions.find(
      (action) =>
        action.instanceId === 'wfi-l4-01' && action.action === 'request',
    );
    expect(requestAction).toMatchObject({
      requestedOperation: 'terminate',
      nodeId: 'wf-l4-dept',
      operatorId: 'u-sunqi',
      comment: '设备已报废',
    });
    const detailAfterRequest = await ledgerService.getWorkflowDetail(
      'L4',
      '10028',
      'web',
    );
    expect(detailAfterRequest.records.map((row) => row.actionLabel)).toEqual([
      '提交',
      '申请终止',
      '办理中',
    ]);

    switchUser('u-sunba');
    if (!pendingTask) {
      throw new Error('缺少待生效审批任务');
    }
    const form = await ledgerService.getApprovalForm(pendingTask.id);
    expect(form.operations.map((operation) => operation.key)).toEqual([
      'approve',
      'back',
    ]);
    expect(form.defaultBackTargetId).toBe('wf-l4-dept');
    expect(form.pendingOperation?.key).toBe('terminate');
    const approved = await ledgerService.approveTask({
      taskId: pendingTask.id,
      terminal: 'web',
      baseRev: requested.rev,
      values: {},
      comment: '同意终止',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(approved.sys.status).toBe('oi-wf-terminated');
    expect(approved.sys.taskNodeName).toBeNull();
    expect(approved.sys.taskAssignee).toBeNull();
    const afterInstance = instanceOf('wfi-l4-01');
    expect(afterInstance.status).toBe('terminated');
    expect(afterInstance.currentNodeId).toBeNull();
    expect(afterInstance.pendingOperation).toBeNull();
    expect(afterInstance.endedAt).toBeTruthy();
    expect(taskOf(pendingTask.id).status).toBe('completed');
    const terminateAction = getState().workflowActions.find(
      (action) =>
        action.instanceId === 'wfi-l4-01' &&
        action.action === 'terminate' &&
        action.operatorId === 'u-sunba',
    );
    expect(terminateAction?.comment).toBe('审批后生效：设备已报废');
    const detail = await ledgerService.getWorkflowDetail('L4', '10028', 'web');
    expect(detail.records.map((row) => row.actionLabel)).toEqual([
      '提交',
      '申请终止',
      '同意',
      '终止',
    ]);
    expect(
      detail.records.find((row) => row.actionLabel === '终止')?.comment,
    ).toBe('审批后生效：设备已报废');
    expect(afterInstance.startedBy).toBe(before.sys.createBy);
  });

  it('发起转办 → 同意后回到原节点，只有接收人能办', async () => {
    setupTransferEffect();
    switchUser('u-sunqi');
    const requested = await ledgerService.transferTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      targetUserId: 'u-lisi2',
      comment: '请李四接手',
    });
    const instance = instanceOf('wfi-l4-01');
    expect(instance.pendingOperation).toMatchObject({
      key: 'transfer',
      fromNodeId: 'wf-l4-dept',
      requestedBy: 'u-sunqi',
      comment: '请李四接手',
      targetUserId: 'u-lisi2',
      approvalNodeId: 'wf-l4-effect-transfer',
    });
    expect(requested.sys.taskNodeName).toBe('转办审批');
    expect(requested.sys.taskAssignee).toEqual(['u-sunba']);
    const pendingTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-effect-transfer' &&
        task.status === 'pending',
    );
    if (!pendingTask) {
      throw new Error('缺少转办审批任务');
    }

    switchUser('u-sunba');
    const approved = await ledgerService.approveTask({
      taskId: pendingTask.id,
      terminal: 'web',
      baseRev: requested.rev,
      values: {},
      comment: '同意转办',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(approved.sys.taskNodeName).toBe('部门负责人审批');
    expect(approved.sys.taskAssignee).toEqual(['u-lisi2']);
    expect(approved.sys.status).toBe('oi-wf-pending');
    const afterInstance = instanceOf('wfi-l4-01');
    expect(afterInstance.status).toBe('running');
    expect(afterInstance.currentNodeId).toBe('wf-l4-dept');
    expect(afterInstance.pendingOperation).toBeNull();
    const rebuiltTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-dept' &&
        task.status === 'pending',
    );
    expect(rebuiltTask).toMatchObject({
      assigneeIds: ['u-lisi2'],
      openToAll: false,
    });
    const transferAction = getState().workflowActions.find(
      (action) =>
        action.instanceId === 'wfi-l4-01' && action.action === 'transfer',
    );
    expect(transferAction).toMatchObject({
      comment: '审批后生效：请李四接手',
      transferToId: 'u-lisi2',
      operatorId: 'u-sunba',
    });
    if (!rebuiltTask) {
      throw new Error('缺少重建任务');
    }

    switchUser('u-sunqi');
    await expect(
      ledgerService.approveTask({
        taskId: rebuiltTask.id,
        terminal: 'web',
        baseRev: approved.rev,
        values: {},
        comment: '同意',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '你不是当前办理人，无法处理该任务',
    });

    switchUser('u-lisi2');
    const finished = await ledgerService.approveTask({
      taskId: rebuiltTask.id,
      terminal: 'web',
      baseRev: approved.rev,
      values: {},
      comment: '同意',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(finished.sys.status).toBe('oi-wf-approved');
    expect(instanceOf('wfi-l4-01').status).toBe('approved');
  });

  it('退回作废：回到原节点，原办理人能办，记录不终止', async () => {
    setupTerminateEffect();
    switchUser('u-sunqi');
    const requested = await ledgerService.terminateTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      comment: '设备已报废',
      attachments: [],
    });
    const pendingTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-effect-term' &&
        task.status === 'pending',
    );
    if (!pendingTask) {
      throw new Error('缺少终止审批任务');
    }
    switchUser('u-sunba');
    await expect(
      ledgerService.backTask({
        taskId: pendingTask.id,
        terminal: 'web',
        targetNodeId: 'wf-l4-start',
        comment: '不同意终止',
        attachments: [],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '退回目标无效，请重新选择',
    });
    const backed = await ledgerService.backTask({
      taskId: pendingTask.id,
      terminal: 'web',
      targetNodeId: 'wf-l4-dept',
      comment: '不同意终止',
      attachments: [],
    });
    expect(backed.sys.taskNodeName).toBe('部门负责人审批');
    expect(backed.sys.taskAssignee).toEqual(['u-sunqi']);
    expect(backed.sys.status).toBe('oi-wf-pending');
    const instance = instanceOf('wfi-l4-01');
    expect(instance.status).toBe('running');
    expect(instance.currentNodeId).toBe('wf-l4-dept');
    expect(instance.pendingOperation).toBeNull();
    expect(instance.endedAt).toBeNull();
    const rebuiltTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-dept' &&
        task.status === 'pending',
    );
    expect(rebuiltTask).toMatchObject({
      assigneeIds: ['u-sunqi'],
      openToAll: false,
    });
    const backAction = getState().workflowActions.find(
      (action) => action.instanceId === 'wfi-l4-01' && action.action === 'back',
    );
    expect(backAction).toMatchObject({
      targetNodeId: 'wf-l4-dept',
      targetNodeName: '部门负责人审批',
      comment: '不同意终止',
    });
    if (!rebuiltTask) {
      throw new Error('缺少重建任务');
    }
    switchUser('u-sunqi');
    const form = await ledgerService.getApprovalForm(rebuiltTask.id);
    expect(form.pendingOperation).toBeNull();
    const approved = await ledgerService.approveTask({
      taskId: rebuiltTask.id,
      terminal: 'web',
      baseRev: backed.rev,
      values: {},
      comment: '同意',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(approved.sys.status).toBe('oi-wf-approved');
    expect(instanceOf('wfi-l4-01').status).toBe('approved');
    expect(instanceOf('wfi-l4-01').pendingOperation).toBeNull();
    expect(requested.sys.status).toBe('oi-wf-processing');
  });

  it('生效目标为条件节点时按出线求值，取命中的审批节点', async () => {
    configureDeptEffect('terminate', 'wf-l4-effect-cond', (workflow) => {
      workflow.nodes.push(
        {
          id: 'wf-l4-effect-cond',
          kind: 'condition',
          name: '终止分支',
          position: { x: 0, y: 0 },
        },
        effectApprovalNode('wf-l4-effect-general', '一般终止审批', 'u-sunba'),
        effectApprovalNode('wf-l4-effect-major', '重大终止审批', 'u-lisi'),
      );
      workflow.edges.push(
        {
          id: 'wfe-fx11-cond-general',
          sourceId: 'wf-l4-effect-cond',
          targetId: 'wf-l4-effect-general',
          condition: {
            match: 'all',
            rules: [
              {
                ref: { kind: 'field', fieldId: 'fld-l4-level' },
                op: 'eq',
                value: [
                  {
                    sourceId: 'custom:fld-l4-level',
                    id: 'co-l4-general',
                    label: '一般',
                  },
                ],
              },
            ],
          },
          isDefault: false,
        },
        {
          id: 'wfe-fx11-cond-major',
          sourceId: 'wf-l4-effect-cond',
          targetId: 'wf-l4-effect-major',
          condition: null,
          isDefault: true,
        },
      );
    });
    switchUser('u-sunqi');
    await ledgerService.terminateTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      comment: '设备已报废',
      attachments: [],
    });
    const instance = instanceOf('wfi-l4-01');
    expect(instance.pendingOperation?.approvalNodeId).toBe(
      'wf-l4-effect-general',
    );
    expect(instance.currentNodeId).toBe('wf-l4-effect-general');
    expect(recordOf('10028').sys.taskNodeName).toBe('一般终止审批');
    expect(recordOf('10028').sys.taskAssignee).toEqual(['u-sunba']);
    const pendingTask = getState().workflowTasks.find(
      (task) =>
        task.instanceId === 'wfi-l4-01' &&
        task.nodeId === 'wf-l4-effect-general' &&
        task.status === 'pending',
    );
    expect(pendingTask?.assigneeIds).toEqual(['u-sunba']);
  });

  it('正常审批跳过生效目标，未走到的目标节点为 skipped', async () => {
    setupTerminateEffect();
    switchUser('u-sunqi');
    const saved = await ledgerService.approveTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      baseRev: recordOf('10028').rev,
      values: {},
      comment: '同意',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(saved.sys.status).toBe('oi-wf-approved');
    const instance = instanceOf('wfi-l4-01');
    expect(instance.status).toBe('approved');
    expect(instance.pendingOperation).toBeNull();
    expect(
      getState().workflowTasks.some(
        (task) =>
          task.instanceId === 'wfi-l4-01' &&
          task.nodeId === 'wf-l4-effect-term',
      ),
    ).toBe(false);
    expect(
      getState().workflowActions.some(
        (action) =>
          action.instanceId === 'wfi-l4-01' && action.action === 'request',
      ),
    ).toBe(false);
    const detail = await ledgerService.getWorkflowDetail('L4', '10028', 'web');
    const effectNode = detail.nodes.find(
      (item) => item.node.id === 'wf-l4-effect-term',
    );
    expect(effectNode?.state).toBe('skipped');
  });

  it('正常审批跳过生效目标后没有可走出线时报需求原文异常且不流转', async () => {
    configureDeptEffect('terminate', 'wf-l4-effect-term', (workflow) => {
      workflow.nodes.push(
        effectApprovalNode('wf-l4-effect-term', '终止审批', 'u-sunba'),
      );
      workflow.edges = workflow.edges.filter(
        (edge) => edge.id !== 'wfe-l4-dept-condition',
      );
    });
    switchUser('u-sunqi');
    const beforeRecord = deepClone(recordOf('10028'));
    const beforeInstance = deepClone(instanceOf('wfi-l4-01'));
    const actionCount = getState().workflowActions.length;
    await expect(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: beforeRecord.rev,
        values: {},
        comment: '同意',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message:
        '流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点',
    });
    expect(recordOf('10028')).toEqual(beforeRecord);
    expect(instanceOf('wfi-l4-01')).toEqual(beforeInstance);
    expect(getState().workflowActions).toHaveLength(actionCount);
    expect(taskOf('wft-l4-01-dept').status).toBe('pending');
  });
});

describe('FX11 服务端节点操作与原因校验', () => {
  it('节点没有配置的操作被服务端拒绝并报「当前节点未开放该操作」', async () => {
    switchUser('u-sunqi');
    const snapshot = getState()
      .ledgers.find((item) => item.id === 'L4')
      ?.versions.find((item) => item.version === 1)?.snapshot;
    const dept = snapshot?.workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'wf-l4-dept' && node.kind === 'approval',
    );
    if (!dept) {
      throw new Error('部门负责人审批节点缺失');
    }
    const originalOperations = deepClone(dept.operations);
    const cases: Array<{
      key: NodeOperationKey;
      call: () => Promise<unknown>;
    }> = [
      {
        key: 'draft',
        call: () =>
          ledgerService.saveTaskDraft({
            taskId: 'wft-l4-01-dept',
            terminal: 'web',
            baseRev: recordOf('10028').rev,
            values: {},
          }),
      },
      {
        key: 'approve',
        call: () =>
          ledgerService.approveTask({
            taskId: 'wft-l4-01-dept',
            terminal: 'web',
            baseRev: recordOf('10028').rev,
            values: {},
            comment: '同意',
            attachments: [],
            ccUserIds: [],
            signatures: [],
          }),
      },
      {
        key: 'back',
        call: () =>
          ledgerService.backTask({
            taskId: 'wft-l4-01-dept',
            terminal: 'web',
            targetNodeId: 'wf-l4-start',
            comment: '退回原因',
            attachments: [],
          }),
      },
      {
        key: 'terminate',
        call: () =>
          ledgerService.terminateTask({
            taskId: 'wft-l4-01-dept',
            terminal: 'web',
            comment: '终止原因',
            attachments: [],
          }),
      },
      {
        key: 'transfer',
        call: () =>
          ledgerService.transferTask({
            taskId: 'wft-l4-01-dept',
            terminal: 'web',
            targetUserId: 'u-lisi2',
            comment: '转办原因',
          }),
      },
    ];
    for (const item of cases) {
      mutateL4((next) => {
        const node = next.workflow.nodes.find(
          (entry): entry is ApprovalNode =>
            entry.id === 'wf-l4-dept' && entry.kind === 'approval',
        );
        if (!node) {
          throw new Error('部门负责人审批节点缺失');
        }
        node.operations = originalOperations.filter(
          (operation: NodeOperation) => operation.key !== item.key,
        );
      });
      await expect(item.call()).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: '当前节点未开放该操作',
      });
    }
    expect(taskOf('wft-l4-01-dept').status).toBe('pending');
  });

  it('转办、终止、退回的原因必填（trim 后非空）', async () => {
    switchUser('u-sunqi');
    const beforeRecord = deepClone(recordOf('10028'));
    const rev = recordOf('10028').rev;
    await expect(
      ledgerService.backTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetNodeId: 'wf-l4-start',
        comment: '   ',
        attachments: [],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请填写原因',
    });
    await expect(
      ledgerService.terminateTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        comment: '',
        attachments: [],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请填写原因',
    });
    await expect(
      ledgerService.transferTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetUserId: 'u-lisi2',
        comment: '  ',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请填写原因',
    });
    expect(recordOf('10028')).toEqual(beforeRecord);
    expect(recordOf('10028').rev).toBe(rev);
    expect(taskOf('wft-l4-01-dept').status).toBe('pending');
  });
});

describe('FX11 服务端签字数量与范围校验', () => {
  const image = 'data:image/png;base64,AAAA';

  function setEquipSign(patch: Partial<ApprovalNode['sign']>): void {
    mutateL4((snapshot) => {
      const node = snapshot.workflow.nodes.find(
        (item): item is ApprovalNode =>
          item.id === 'wf-l4-equip' && item.kind === 'approval',
      );
      if (!node) {
        throw new Error('设备部审批节点缺失');
      }
      node.sign = { ...node.sign, ...patch };
    });
  }

  function approveEquip(signatures: Array<{ userId: string; image: string }>) {
    return ledgerService.approveTask({
      taskId: 'wft-l4-04-equip',
      terminal: 'web',
      baseRev: recordOf('10031').rev,
      values: {},
      comment: '同意实施',
      attachments: [],
      ccUserIds: [],
      signatures,
    });
  }

  it('不限签字单签：未签字拒绝，一笔签字通过；ApprovalForm.signers 为空数组', async () => {
    switchUser('u-lisi');
    setEquipSign({ required: true, scope: 'any', multiple: false });
    const form = await ledgerService.getApprovalForm('wft-l4-04-equip');
    expect(form.signers).toEqual([]);
    await expect(approveEquip([])).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });
    const saved = await approveEquip([{ userId: 'u-lisi', image }]);
    expect(saved.sys.status).toBe('oi-wf-approved');
  });

  it('不限签字多签：可提交多笔签字', async () => {
    switchUser('u-lisi');
    setEquipSign({ required: true, scope: 'any', multiple: true });
    const saved = await approveEquip([
      { userId: 'u-lisi', image },
      { userId: 'u-lisi', image: `${image}2` },
    ]);
    expect(saved.sys.status).toBe('oi-wf-approved');
    const action = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(action?.signatures).toHaveLength(2);
  });

  it('指定签字单签：范围外签字拒绝，范围内一人签字通过', async () => {
    switchUser('u-lisi');
    setEquipSign({
      required: true,
      scope: 'designated',
      multiple: false,
      signers: {
        users: { source: 'fixed', ids: ['u-lisi', 'u-lisi2'] },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    const form = await ledgerService.getApprovalForm('wft-l4-04-equip');
    expect(form.signers.map((item) => item.userId)).toEqual([
      'u-lisi',
      'u-lisi2',
    ]);
    await expect(
      approveEquip([{ userId: 'u-wangwu', image }]),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });
    const saved = await approveEquip([{ userId: 'u-lisi', image }]);
    expect(saved.sys.status).toBe('oi-wf-approved');
  });

  it('指定签字多签：只签一人拒绝，范围内都签完通过', async () => {
    switchUser('u-lisi');
    setEquipSign({
      required: true,
      scope: 'designated',
      multiple: true,
      signers: {
        users: { source: 'fixed', ids: ['u-lisi', 'u-lisi2'] },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    await expect(
      approveEquip([{ userId: 'u-lisi', image }]),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });
    expect(taskOf('wft-l4-04-equip').status).toBe('pending');
    const saved = await approveEquip([
      { userId: 'u-lisi', image },
      { userId: 'u-lisi2', image },
    ]);
    expect(saved.sys.status).toBe('oi-wf-approved');
  });

  it('指定签字多签范围超过 10 人：只要求至少一笔签字', async () => {
    switchUser('u-lisi');
    const extraUsers: User[] = Array.from({ length: 10 }, (_, index) => ({
      id: `u-extra-${index + 1}`,
      name: `额外用户${index + 1}`,
      deptId: 'd-it',
      roleIds: [],
      postIds: [],
      enabled: true,
    }));
    updateState((draft) => {
      draft.platform.users.push(...extraUsers);
    });
    const ids = ['u-lisi', ...extraUsers.map((user) => user.id)];
    setEquipSign({
      required: true,
      scope: 'designated',
      multiple: true,
      signers: {
        users: { source: 'fixed', ids },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    const form = await ledgerService.getApprovalForm('wft-l4-04-equip');
    expect(form.signers).toHaveLength(11);
    await expect(approveEquip([])).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });
    const saved = await approveEquip([{ userId: 'u-lisi', image }]);
    expect(saved.sys.status).toBe('oi-wf-approved');
  });
});
