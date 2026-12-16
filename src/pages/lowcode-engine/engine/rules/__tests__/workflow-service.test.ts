import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  AttachmentValue,
  FieldValue,
  LedgerRecord,
  WorkflowInstance,
  WorkflowNode,
} from '../../types';
import { applyFieldPermissions } from '../workflow';

const DEVICE = 'fld-l4-device';
const LEVEL = 'fld-l4-level';
const PLAN_DATE = 'fld-l4-plan-date';
const CONTENT = 'fld-l4-content';
const REMARK = 'fld-l4-remark';

function must<T>(value: T | null | undefined, message = '缺少测试数据'): T {
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

function recordOf(id: string): LedgerRecord {
  return must(
    getState().records.find((item) => item.id === id),
    `记录 ${id} 不存在`,
  );
}

function currentRev(id: string): number {
  return recordOf(id).rev;
}

function levelValue(level: 'general' | 'major'): FieldValue {
  return [
    {
      sourceId: `custom:${LEVEL}`,
      id: level === 'major' ? 'co-l4-major' : 'co-l4-general',
      label: level === 'major' ? '重大' : '一般',
    },
  ];
}

function l4Values(
  level: 'general' | 'major',
  overrides: Record<string, FieldValue> = {},
): Record<string, FieldValue> {
  return {
    [DEVICE]: '1号反应釜',
    [LEVEL]: levelValue(level),
    [PLAN_DATE]: '2026-12-25',
    [CONTENT]: '更换搅拌桨密封',
    [REMARK]: null,
    ...overrides,
  };
}

function l4EditValues(
  record: LedgerRecord,
  overrides: Record<string, FieldValue> = {},
): Record<string, FieldValue> {
  return {
    [DEVICE]: record.values[DEVICE] ?? null,
    [LEVEL]: record.values[LEVEL] ?? null,
    [PLAN_DATE]: record.values[PLAN_DATE] ?? null,
    [CONTENT]: record.values[CONTENT] ?? null,
    [REMARK]: record.values[REMARK] ?? null,
    ...overrides,
  };
}

function l4TasksForRecord(recordId: string): string[] {
  const instanceIds = new Set(
    getState()
      .workflowInstances.filter((item) => item.recordId === recordId)
      .map((item) => item.id),
  );
  return getState()
    .workflowTasks.filter(
      (task) => instanceIds.has(task.instanceId) && task.status === 'pending',
    )
    .map((task) => task.id);
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('submitRecord 与 L4 全链路', () => {
  it('L4 一般检修：保存为草稿 → 张三提交 → 孙七同意 → 已通过', async () => {
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: l4Values('general'),
      terminal: 'web',
    });
    expect(saved.sys.status).toBe('draft');
    expect(saved.sys.taskNodeName).toBeNull();
    expect(saved.sys.taskAssignee).toBeNull();

    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskNodeName).toBe('部门负责人审批');
    expect(submitted.sys.taskAssignee).toEqual(['u-sunqi']);
    expect(submitted.sys.workflowInstanceId).not.toBeNull();
    expect(submitted.sys.version).toBe(1);

    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.definitionVersion).toBe(1);
    expect(instance.status).toBe('running');
    expect(instance.currentNodeId).toBe('wf-l4-dept');
    expect(instance.startedBy).toBe('u-zhangsan');

    switchUser('u-sunqi');
    const todo = await ledgerService.listTodo({
      ledgerId: 'L4',
      terminal: 'web',
    });
    const item = must(todo.find((entry) => entry.recordId === saved.id));
    expect(item.task.assigneeIds).toEqual(['u-sunqi']);
    expect(item.task.nodeName).toBe('部门负责人审批');
    expect(item.ledgerName).toBe('设备检修申请');
    expect(item.ledgerCode).toBe('LDG0004');
    expect(item.recordLabel).toBe('1号反应釜');

    const approved = await ledgerService.approveTask({
      taskId: item.task.id,
      terminal: 'web',
      baseRev: submitted.rev,
      values: {},
      comment: '同意实施',
      attachments: [],
    });
    expect(approved.sys.status).toBe('finish');
    expect(approved.sys.taskNodeName).toBeNull();
    expect(approved.sys.taskAssignee).toBeNull();
    expect(approved.sys.version).toBe(1);

    const instanceAfter = must(
      getState().workflowInstances.find((entry) => entry.id === instance.id),
    );
    expect(instanceAfter.status).toBe('approved');
    expect(instanceAfter.currentNodeId).toBeNull();
    expect(instanceAfter.endedAt).not.toBeNull();

    const detail = await ledgerService.getWorkflowDetail('L4', saved.id, 'web');
    expect(detail.instances).toHaveLength(1);
    expect(detail.actions.map((action) => action.action)).toEqual([
      'submit',
      'approve',
    ]);
    expect(detail.actions[1].comment).toBe('同意实施');
    expect(detail.definitions[instance.id]?.nodes.length).toBeGreaterThan(0);
  });

  it('L4 重大检修：张三提交 → 孙七同意 → 李四审批（审批说明必填）→ 抄送赵六 → 已通过', async () => {
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: l4Values('major'),
      terminal: 'web',
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskNodeName).toBe('部门负责人审批');
    expect(submitted.sys.taskAssignee).toEqual(['u-sunqi']);

    switchUser('u-sunqi');
    const deptTodo = must(
      (await ledgerService.listTodo({ ledgerId: 'L4', terminal: 'web' })).find(
        (entry) => entry.recordId === saved.id,
      ),
    );
    const afterDept = await ledgerService.approveTask({
      taskId: deptTodo.task.id,
      terminal: 'web',
      baseRev: submitted.rev,
      values: {},
      comment: '已核实检修计划，提交设备部审批',
      attachments: [],
    });
    expect(afterDept.sys.status).toBe('waiting');
    expect(afterDept.sys.taskNodeName).toBe('设备部审批');
    expect(afterDept.sys.taskAssignee).toEqual(['u-lisi']);
    expect(afterDept.sys.version).toBe(1);

    switchUser('u-lisi');
    const equipTodo = must(
      (await ledgerService.listTodo({ ledgerId: 'L4', terminal: 'web' })).find(
        (entry) => entry.recordId === saved.id,
      ),
    );
    expect(equipTodo.task.assigneeIds).toEqual(['u-lisi']);

    const missingRemark = await capture(
      ledgerService.approveTask({
        taskId: equipTodo.task.id,
        terminal: 'web',
        baseRev: afterDept.rev,
        values: {},
        comment: '同意',
        attachments: [],
      }),
    );
    expect(missingRemark.code).toBe('VALIDATION');
    expect(missingRemark.issues).toContainEqual({
      tab: 'form',
      target: REMARK,
      message: '请输入审批说明',
    });

    const extraField = await capture(
      ledgerService.approveTask({
        taskId: equipTodo.task.id,
        terminal: 'web',
        baseRev: afterDept.rev,
        values: {
          [DEVICE]: '改了设备',
          [REMARK]: '同意实施',
        },
        comment: '同意',
        attachments: [],
      }),
    );
    expect(extraField.code).toBe('VALIDATION');
    expect(extraField.issues[0]?.target).toBe(DEVICE);

    const approved = await ledgerService.approveTask({
      taskId: equipTodo.task.id,
      terminal: 'web',
      baseRev: afterDept.rev,
      values: { [REMARK]: '同意实施，落实监护' },
      comment: '同意',
      attachments: [],
    });
    expect(approved.sys.status).toBe('finish');
    expect(approved.sys.taskNodeName).toBeNull();
    expect(approved.sys.taskAssignee).toBeNull();
    expect(approved.values[REMARK]).toBe('同意实施，落实监护');
    expect(approved.sys.version).toBe(1);
    expect(approved.rev).toBe(afterDept.rev + 1);

    const detail = await ledgerService.getWorkflowDetail('L4', saved.id, 'web');
    expect(detail.actions.map((action) => action.action)).toEqual([
      'submit',
      'approve',
      'approve',
      'cc',
    ]);
    const ccAction = detail.actions[3];
    expect(ccAction.nodeName).toBe('通知安环部');
    expect(ccAction.ccUserIds).toEqual(['u-zhaoliu']);
    expect(ccAction.operatorId).toBe('u-lisi');
    expect(detail.instances[0]?.status).toBe('approved');
  });

  it('提交时按当前正式版表单完整校验记录值，issues 定位到字段', async () => {
    updateState((draft) => {
      const record = draft.records.find((item) => item.id === '10026');
      if (record) {
        record.values[DEVICE] = null;
      }
    });
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'form',
      target: DEVICE,
      message: '请输入检修设备',
    });
  });

  it('非草稿/已退回/已撤回/空状态不能重复提交，状态不符返回 CONFLICT', async () => {
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10027',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(error.code).toBe('CONFLICT');
    const finished = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10030',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(finished.code).toBe('CONFLICT');
  });

  it('办理人解析为空返回 VALIDATION 并定位节点', async () => {
    updateState((draft) => {
      const dept = draft.platform.depts.find((item) => item.id === 'd-it');
      if (dept) {
        dept.leaderId = null;
      }
    });
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toBe(
      '部门负责人审批没有可用的办理人，请检查流程配置或所选人员',
    );
    expect(error.issues).toContainEqual({
      tab: 'workflow',
      target: 'wf-l4-dept',
      message: '部门负责人审批没有可用的办理人，请检查流程配置或所选人员',
    });
  });

  it('「发起人自选」节点未选人返回 VALIDATION，target 为节点 id；选人后正常提交', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node && node.kind === 'approval') {
        node.assigneeRules = [{ kind: 'initiatorSelect', multiple: true }];
      }
    });
    const missing = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(missing.code).toBe('VALIDATION');
    expect(missing.issues[0]?.target).toBe('wf-l4-dept');

    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
      selectedAssignees: { 'wf-l4-dept': ['u-lisi'] },
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskAssignee).toEqual(['u-lisi']);
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.selectedAssignees).toEqual({ 'wf-l4-dept': ['u-lisi'] });
  });

  it('没有 submit 按钮权限时被拒（FORBIDDEN）', async () => {
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-config');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => key !== 'ledger:LDG0004:submit',
        );
      }
    });
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
  });

  it('开始后直接到结束节点：按结束结果写 finish／termination，不生成任务', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (!version) {
        return;
      }
      const startId = 'wf-direct-start';
      const endId = 'wf-direct-end';
      version.snapshot.workflow = {
        nodes: [
          { id: startId, kind: 'start', name: '开始' },
          { id: endId, kind: 'end', name: '通过', result: 'approved' },
        ],
        edges: [
          {
            id: 'wf-direct-edge',
            sourceId: startId,
            targetId: endId,
            condition: null,
            isDefault: false,
          },
        ],
      };
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('finish');
    expect(submitted.sys.taskNodeName).toBeNull();
    expect(submitted.sys.taskAssignee).toBeNull();
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.status).toBe('approved');
    expect(instance.currentNodeId).toBeNull();
    expect(l4TasksForRecord('10026')).toEqual([]);
    expect(
      getState().workflowActions.filter(
        (action) => action.instanceId === instance.id,
      ),
    ).toHaveLength(1);
  });

  it('直接到终止结束节点时写 termination', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (!version) {
        return;
      }
      version.snapshot.workflow = {
        nodes: [
          { id: 'wf-direct-start', kind: 'start', name: '开始' },
          {
            id: 'wf-direct-end',
            kind: 'end',
            name: '终止',
            result: 'terminated',
          },
        ],
        edges: [
          {
            id: 'wf-direct-edge',
            sourceId: 'wf-direct-start',
            targetId: 'wf-direct-end',
            condition: null,
            isDefault: false,
          },
        ],
      };
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('termination');
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.status).toBe('terminated');
  });
});

function configureAllRatioWorkflow(): void {
  updateState((draft) => {
    const ledger = draft.ledgers.find((item) => item.id === 'L4');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    if (!version) {
      throw new Error('L4 没有正式版本');
    }
    const nodes: WorkflowNode[] = [
      { id: 'wf-ar-start', kind: 'start', name: '开始' },
      {
        id: 'wf-ar-all',
        kind: 'approval',
        name: '会签节点',
        assigneeRules: [{ kind: 'users', userIds: ['u-sunqi', 'u-lisi'] }],
        mode: 'all',
        ratio: null,
        fieldPermissions: [],
        allowBack: true,
      },
      {
        id: 'wf-ar-ratio',
        kind: 'approval',
        name: '比例节点',
        assigneeRules: [{ kind: 'users', userIds: ['u-sunqi', 'u-lisi'] }],
        mode: 'ratio',
        ratio: 50,
        fieldPermissions: [],
        allowBack: true,
      },
      {
        id: 'wf-ar-end',
        kind: 'end',
        name: '通过',
        result: 'approved',
      },
    ];
    version.snapshot.workflow = {
      nodes,
      edges: [
        {
          id: 'wf-ar-e1',
          sourceId: 'wf-ar-start',
          targetId: 'wf-ar-all',
          condition: null,
          isDefault: false,
        },
        {
          id: 'wf-ar-e2',
          sourceId: 'wf-ar-all',
          targetId: 'wf-ar-ratio',
          condition: null,
          isDefault: false,
        },
        {
          id: 'wf-ar-e3',
          sourceId: 'wf-ar-ratio',
          targetId: 'wf-ar-end',
          condition: null,
          isDefault: false,
        },
      ],
    };
  });
}

describe('会签与比例通过', () => {
  it('all 两人须全部同意才推进；ratio 50 两人中一人同意即推进', async () => {
    configureAllRatioWorkflow();
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: l4Values('general'),
      terminal: 'web',
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskNodeName).toBe('会签节点');
    expect(submitted.sys.taskAssignee?.slice().sort()).toEqual([
      'u-lisi',
      'u-sunqi',
    ]);
    const allTaskId = must(l4TasksForRecord(saved.id)[0]);

    // 会签：一人同意，任务仍 pending，记录状态不变。
    switchUser('u-sunqi');
    const afterFirst = await ledgerService.approveTask({
      taskId: allTaskId,
      terminal: 'web',
      baseRev: submitted.rev,
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(afterFirst.sys.status).toBe('waiting');
    expect(afterFirst.sys.taskNodeName).toBe('会签节点');
    expect(afterFirst.sys.taskAssignee?.slice().sort()).toEqual([
      'u-lisi',
      'u-sunqi',
    ]);
    const taskAfterFirst = must(
      getState().workflowTasks.find((task) => task.id === allTaskId),
    );
    expect(taskAfterFirst.status).toBe('pending');
    expect(taskAfterFirst.approvedByIds).toEqual(['u-sunqi']);

    // 同一人重复同意被拒。
    const repeat = await capture(
      ledgerService.approveTask({
        taskId: allTaskId,
        terminal: 'web',
        baseRev: afterFirst.rev,
        values: {},
        comment: '再次同意',
        attachments: [],
      }),
    );
    expect(repeat.code).toBe('CONFLICT');
    expect(repeat.message).toBe('该任务已处理，请刷新后查看');

    // 会签第二人同意 -> 推进到比例节点。
    switchUser('u-lisi');
    const afterSecond = await ledgerService.approveTask({
      taskId: allTaskId,
      terminal: 'web',
      baseRev: afterFirst.rev,
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(afterSecond.sys.status).toBe('waiting');
    expect(afterSecond.sys.taskNodeName).toBe('比例节点');
    expect(afterSecond.sys.taskAssignee?.slice().sort()).toEqual([
      'u-lisi',
      'u-sunqi',
    ]);
    const ratioTaskId = must(l4TasksForRecord(saved.id)[0]);

    // 比例 50%：两人中一人同意即通过并结束流程。
    switchUser('u-sunqi');
    const afterRatio = await ledgerService.approveTask({
      taskId: ratioTaskId,
      terminal: 'web',
      baseRev: afterSecond.rev,
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(afterRatio.sys.status).toBe('finish');
    expect(afterRatio.sys.taskNodeName).toBeNull();
    expect(afterRatio.sys.taskAssignee).toBeNull();
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.status).toBe('approved');
  });
});

describe('backTask 退回', () => {
  it('退回发起人：状态 back、办理人写发起人；修改后可重新提交产生第二个实例并保留旧审批记录', async () => {
    switchUser('u-sunqi');
    const form = await ledgerService.getApprovalForm('wft-l4-01-dept');
    expect(form.backTargets).toEqual([
      { nodeId: 'wf-l4-start', nodeName: '发起人' },
    ]);
    const backed = await ledgerService.backTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      targetNodeId: 'wf-l4-start',
      comment: '检修内容不完整，请补充后重新提交',
      attachments: [],
    });
    expect(backed.sys.status).toBe('back');
    expect(backed.sys.taskNodeName).toBeNull();
    expect(backed.sys.taskAssignee).toEqual(['u-zhangsan']);

    const oldInstance = must(
      getState().workflowInstances.find((item) => item.id === 'wfi-l4-01'),
    );
    expect(oldInstance.status).toBe('back');
    expect(oldInstance.currentNodeId).toBeNull();
    expect(oldInstance.endedAt).not.toBeNull();
    expect(
      getState().workflowTasks.find((task) => task.id === 'wft-l4-01-dept')
        ?.status,
    ).toBe('cancelled');
    const backAction = must(
      getState().workflowActions.find(
        (action) =>
          action.instanceId === 'wfi-l4-01' && action.action === 'back',
      ),
    );
    expect(backAction.targetNodeId).toBe('wf-l4-start');
    expect(backAction.targetNodeName).toBe('发起人');

    switchUser('u-zhangsan');
    const edited = await ledgerService.saveRecord({
      ledgerId: 'L4',
      recordId: '10027',
      baseRev: backed.rev,
      values: l4EditValues(recordOf('10027'), {
        [CONTENT]: '补充后的检修内容',
      }),
      terminal: 'web',
    });
    expect(edited.sys.status).toBe('back');
    expect(edited.values[CONTENT]).toBe('补充后的检修内容');

    const resubmitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10027',
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(resubmitted.sys.status).toBe('waiting');
    expect(resubmitted.sys.taskNodeName).toBe('部门负责人审批');
    expect(resubmitted.sys.taskAssignee).toEqual(['u-sunqi']);
    expect(resubmitted.sys.workflowInstanceId).not.toBe('wfi-l4-01');

    const detail = await ledgerService.getWorkflowDetail('L4', '10027', 'web');
    expect(detail.instances).toHaveLength(2);
    expect(detail.instances.map((instance) => instance.status)).toEqual([
      'back',
      'running',
    ]);
    const oldActions = detail.actions.filter(
      (action) => action.instanceId === 'wfi-l4-01',
    );
    expect(oldActions.map((action) => action.action)).toEqual([
      'submit',
      'back',
    ]);
    expect(
      detail.actions.filter((action) => action.instanceId !== 'wfi-l4-01'),
    ).toHaveLength(1);
  });

  it('退回到已完成的审批节点：重新解析办理人建任务，状态 back，同意后恢复 waiting', async () => {
    switchUser('u-lisi');
    const form = await ledgerService.getApprovalForm('wft-l4-02-equip');
    expect(form.backTargets).toEqual([
      { nodeId: 'wf-l4-start', nodeName: '发起人' },
      { nodeId: 'wf-l4-dept', nodeName: '部门负责人审批' },
    ]);
    const backed = await ledgerService.backTask({
      taskId: 'wft-l4-02-equip',
      terminal: 'web',
      targetNodeId: 'wf-l4-dept',
      comment: '退回部门负责人重审',
      attachments: [],
    });
    expect(backed.sys.status).toBe('back');
    expect(backed.sys.taskNodeName).toBe('部门负责人审批');
    expect(backed.sys.taskAssignee).toEqual(['u-sunqi']);

    const instance = must(
      getState().workflowInstances.find((item) => item.id === 'wfi-l4-02'),
    );
    expect(instance.status).toBe('running');
    expect(instance.currentNodeId).toBe('wf-l4-dept');
    expect(instance.endedAt).toBeNull();
    expect(
      getState().workflowTasks.find((task) => task.id === 'wft-l4-02-equip')
        ?.status,
    ).toBe('cancelled');

    const newTask = must(
      getState().workflowTasks.find(
        (task) =>
          task.instanceId === 'wfi-l4-02' &&
          task.status === 'pending' &&
          task.nodeId === 'wf-l4-dept',
      ),
    );
    expect(newTask.assigneeIds).toEqual(['u-sunqi']);

    switchUser('u-sunqi');
    const approved = await ledgerService.approveTask({
      taskId: newTask.id,
      terminal: 'web',
      baseRev: backed.rev,
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(approved.sys.status).toBe('waiting');
    expect(approved.sys.taskNodeName).toBe('设备部审批');
    expect(approved.sys.taskAssignee).toEqual(['u-lisi']);
  });

  it('节点不允许退回或退回目标无效时返回 VALIDATION', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node && node.kind === 'approval') {
        node.allowBack = false;
      }
    });
    switchUser('u-sunqi');
    const notAllowed = await capture(
      ledgerService.backTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetNodeId: 'wf-l4-start',
        comment: '',
        attachments: [],
      }),
    );
    expect(notAllowed.code).toBe('VALIDATION');

    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node && node.kind === 'approval') {
        node.allowBack = true;
      }
    });
    const invalidTarget = await capture(
      ledgerService.backTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetNodeId: 'wf-l4-equip',
        comment: '',
        attachments: [],
      }),
    );
    expect(invalidTarget.code).toBe('VALIDATION');
  });
});

describe('withdrawInstance 与 terminateTask', () => {
  it('发起人撤回：状态 cancel、实例 withdrawn、待办任务取消', async () => {
    const withdrawn = await ledgerService.withdrawInstance({
      instanceId: 'wfi-l4-01',
      terminal: 'web',
      comment: '计划调整，撤回申请',
    });
    expect(withdrawn.sys.status).toBe('cancel');
    expect(withdrawn.sys.taskNodeName).toBeNull();
    expect(withdrawn.sys.taskAssignee).toBeNull();
    const instance = must(
      getState().workflowInstances.find((item) => item.id === 'wfi-l4-01'),
    );
    expect(instance.status).toBe('withdrawn');
    expect(instance.currentNodeId).toBeNull();
    expect(instance.endedAt).not.toBeNull();
    expect(
      getState().workflowTasks.find((task) => task.id === 'wft-l4-01-dept')
        ?.status,
    ).toBe('cancelled');
    const action = must(
      getState().workflowActions.find(
        (item) => item.instanceId === 'wfi-l4-01' && item.action === 'withdraw',
      ),
    );
    expect(action.operatorId).toBe('u-zhangsan');
    expect(action.comment).toBe('计划调整，撤回申请');
  });

  it('他人撤回被拒（FORBIDDEN）', async () => {
    switchUser('u-sunqi');
    const error = await capture(
      ledgerService.withdrawInstance({
        instanceId: 'wfi-l4-02',
        terminal: 'web',
        comment: '',
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(
      getState().workflowInstances.find((item) => item.id === 'wfi-l4-02')
        ?.status,
    ).toBe('running');
  });

  it('当前办理人终止：状态 termination、实例 terminated、任务取消', async () => {
    switchUser('u-lisi');
    const terminated = await ledgerService.terminateTask({
      taskId: 'wft-l4-02-equip',
      terminal: 'web',
      comment: '安全条件不满足，终止审批',
      attachments: [],
    });
    expect(terminated.sys.status).toBe('termination');
    expect(terminated.sys.taskNodeName).toBeNull();
    expect(terminated.sys.taskAssignee).toBeNull();
    const instance = must(
      getState().workflowInstances.find((item) => item.id === 'wfi-l4-02'),
    );
    expect(instance.status).toBe('terminated');
    expect(instance.currentNodeId).toBeNull();
    expect(instance.endedAt).not.toBeNull();
    expect(
      getState().workflowTasks.find((task) => task.id === 'wft-l4-02-equip')
        ?.status,
    ).toBe('cancelled');
    const action = must(
      getState().workflowActions.find(
        (item) =>
          item.instanceId === 'wfi-l4-02' && item.action === 'terminate',
      ),
    );
    expect(action.operatorId).toBe('u-lisi');
    expect(action.comment).toBe('安全条件不满足，终止审批');
  });

  it('重复同意返回 CONFLICT「该任务已处理，请刷新后查看」', async () => {
    switchUser('u-sunqi');
    const first = await ledgerService.approveTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      baseRev: currentRev('10027'),
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(first.sys.status).toBe('finish');
    const repeat = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: first.rev,
        values: {},
        comment: '再次同意',
        attachments: [],
      }),
    );
    expect(repeat.code).toBe('CONFLICT');
    expect(repeat.message).toBe('该任务已处理，请刷新后查看');
  });

  it('非办理人审批返回 FORBIDDEN「你不是当前办理人，无法处理该任务」；baseRev 不一致返回 CONFLICT', async () => {
    switchUser('u-lisi');
    const notAssignee = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: currentRev('10027'),
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(notAssignee.code).toBe('FORBIDDEN');
    expect(notAssignee.message).toBe('你不是当前办理人，无法处理该任务');

    switchUser('u-sunqi');
    const conflict = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: currentRev('10027') - 1,
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(conflict.code).toBe('CONFLICT');
    expect(conflict.message).toBe('记录已更新，请刷新并核对后再保存');
  });

  it('没有 approve 按钮权限时审批被拒（FORBIDDEN）', async () => {
    switchUser('u-sunqi');
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-biz-all');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => !key.endsWith(':approve'),
        );
      }
    });
    const error = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: currentRev('10027'),
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
  });

  it('审批附件写入审批记录', async () => {
    const attachments: AttachmentValue[] = [
      { id: 'att-1', fileName: '检修方案.pdf', ext: 'PDF', size: 1024 },
    ];
    switchUser('u-sunqi');
    await ledgerService.approveTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      baseRev: currentRev('10027'),
      values: {},
      comment: '同意',
      attachments,
    });
    const action = must(
      getState().workflowActions.find(
        (item) => item.instanceId === 'wfi-l4-01' && item.action === 'approve',
      ),
    );
    expect(action.attachments).toEqual(attachments);
  });
});

describe('改版与实例启动版本', () => {
  it('实例启动在 V1、发布 V2 删除审批说明字段权限后，老实例审批表单仍按 V1', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const v1 = ledger?.versions.find((item) => item.version === 1);
      if (!ledger || !v1) {
        throw new Error('缺少 L4 V1');
      }
      const snapshot = deepClone(v1.snapshot);
      const equip = snapshot.workflow.nodes.find(
        (node) => node.id === 'wf-l4-equip',
      );
      if (!equip || equip.kind !== 'approval') {
        throw new Error('缺少设备部审批节点');
      }
      equip.fieldPermissions = equip.fieldPermissions.map((perm) =>
        perm.ref.kind === 'field' && perm.ref.fieldId === REMARK
          ? { ...perm, visible: false, editable: false, required: false }
          : perm,
      );
      ledger.versions.push({
        version: 2,
        snapshot,
        publishedAt: '2026-12-20 10:00:00',
        publishedBy: 'u-zhangsan',
        note: '设备部审批不再展示审批说明',
      });
      ledger.currentVersion = 2;
    });

    switchUser('u-lisi');
    const form = await ledgerService.getApprovalForm('wft-l4-02-equip');
    expect(form.instance.definitionVersion).toBe(1);
    const permission = applyFieldPermissions(
      form.form,
      form.node.fieldPermissions,
    );
    expect(permission.editableFieldIds).toEqual([REMARK]);

    const approved = await ledgerService.approveTask({
      taskId: 'wft-l4-02-equip',
      terminal: 'web',
      baseRev: currentRev('10028'),
      values: { [REMARK]: '按 V1 填写审批说明' },
      comment: '同意',
      attachments: [],
    });
    expect(approved.sys.status).toBe('finish');

    // 新提交使用当前正式版 V2 作为实例启动版本。
    switchUser('u-zhangsan');
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: l4Values('general'),
      terminal: 'web',
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    expect(instance.definitionVersion).toBe(2);
  });
});

describe('listTodo 与审批记录查询权限', () => {
  it('listTodo 只返回当前用户未同意的 pending 任务，且只含能进入的台账', async () => {
    switchUser('u-sunqi');
    const todo = await ledgerService.listTodo({
      ledgerId: null,
      terminal: 'web',
    });
    expect(todo.map((item) => item.recordId)).toEqual(['10027']);
    expect(todo[0]?.recordId).toBe('10027');
    expect(todo[0]?.task.nodeId).toBe('wf-l4-dept');

    switchUser('u-lisi');
    const lisiTodo = await ledgerService.listTodo({
      ledgerId: null,
      terminal: 'web',
    });
    expect(lisiTodo.map((item) => item.recordId)).toEqual(['10028']);

    // 王五不能进入 L4 台账，待办为空。
    switchUser('u-wangwu');
    const wangwuTodo = await ledgerService.listTodo({
      ledgerId: null,
      terminal: 'web',
    });
    expect(wangwuTodo).toEqual([]);
  });

  it('getWorkflowDetail：需同时满足数据范围与 approvalRecord 按钮权限', async () => {
    // 张三在数据范围内且有 approvalRecord 按钮权限，可查看。
    const allowed = await ledgerService.getWorkflowDetail('L4', '10027', 'web');
    expect(allowed.instances.length).toBeGreaterThan(0);

    // 赵六无业务菜单与按钮权限，被拒。
    switchUser('u-zhaoliu');
    const denied = await capture(
      ledgerService.getWorkflowDetail('L4', '10027', 'web'),
    );
    expect(denied.code).toBe('FORBIDDEN');
    expect(denied.message).toBe('当前无权查看该记录的审批记录');

    // 孙七去掉 approvalRecord 权限后，即使作为任务办理人也无权查看。
    switchUser('u-sunqi');
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-biz-all');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => !key.endsWith(':approvalRecord'),
        );
      }
    });
    const asAssignee = await capture(
      ledgerService.getWorkflowDetail('L4', '10027', 'web'),
    );
    expect(asAssignee.code).toBe('FORBIDDEN');
    expect(asAssignee.message).toBe('当前无权查看该记录的审批记录');
  });

  it('getApprovalForm：非任务办理人被拒', async () => {
    const error = await capture(
      ledgerService.getApprovalForm('wft-l4-01-dept'),
    );
    expect(error.code).toBe('FORBIDDEN');
  });
});

describe('失败注入（run 包在最外层）', () => {
  it('8 个新操作都能命中失败注入', async () => {
    const invocations: Record<string, () => Promise<unknown>> = {
      submitRecord: () =>
        ledgerService.submitRecord({
          ledgerId: 'L4',
          recordId: '10026',
          terminal: 'web',
          selectedAssignees: {},
        }),
      approveTask: () =>
        ledgerService.approveTask({
          taskId: 'wft-l4-01-dept',
          terminal: 'web',
          baseRev: 1,
          values: {},
          comment: '',
          attachments: [],
        }),
      backTask: () =>
        ledgerService.backTask({
          taskId: 'wft-l4-01-dept',
          terminal: 'web',
          targetNodeId: 'wf-l4-start',
          comment: '',
          attachments: [],
        }),
      withdrawInstance: () =>
        ledgerService.withdrawInstance({
          instanceId: 'wfi-l4-01',
          terminal: 'web',
          comment: '',
        }),
      terminateTask: () =>
        ledgerService.terminateTask({
          taskId: 'wft-l4-01-dept',
          terminal: 'web',
          comment: '',
          attachments: [],
        }),
      listTodo: () =>
        ledgerService.listTodo({ ledgerId: null, terminal: 'web' }),
      getWorkflowDetail: () =>
        ledgerService.getWorkflowDetail('L4', '10027', 'web'),
      getApprovalForm: () => ledgerService.getApprovalForm('wft-l4-01-dept'),
    };

    let index = 0;
    for (const [op, invoke] of Object.entries(invocations)) {
      __resetStoreForTest();
      switchUser('u-zhangsan');
      index += 1;
      updateState((draft) => {
        draft.demo.faults = [
          {
            id: `fault-${index}`,
            op,
            mode: 'fail',
            message: `${op} 注入失败`,
            once: true,
          },
        ];
      });
      const error = await capture(invoke());
      expect(error.code).toBe('FAILED');
      expect(error.message).toBe(`${op} 注入失败`);
      expect(getState().demo.faults).toEqual([]);
    }
  });

  it('无权限、冲突的失败注入同样生效', async () => {
    updateState((draft) => {
      draft.demo.faults = [
        {
          id: 'fault-forbidden',
          op: 'submitRecord',
          mode: 'forbidden',
          message: '注入无权限',
          once: true,
        },
      ];
    });
    const forbidden = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(forbidden.code).toBe('FORBIDDEN');
    expect(forbidden.message).toBe('注入无权限');

    updateState((draft) => {
      draft.demo.faults = [
        {
          id: 'fault-conflict',
          op: 'approveTask',
          mode: 'conflict',
          message: '注入冲突',
          once: true,
        },
      ];
    });
    const conflict = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: 1,
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(conflict.code).toBe('CONFLICT');
    expect(conflict.message).toBe('注入冲突');
  });
});

describe('流程实例数据结构', () => {
  it('提交后运行中实例、任务与审批记录字段完整', async () => {
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: l4Values('general'),
      terminal: 'web',
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    const instance = must(
      getState().workflowInstances.find(
        (item) => item.id === submitted.sys.workflowInstanceId,
      ),
    );
    const instanceIds = new Set([instance.id]);
    const task = must(
      getState().workflowTasks.find((item) => instanceIds.has(item.instanceId)),
    );
    expect(task.status).toBe('pending');
    expect(task.mode).toBe('any');
    expect(task.ratio).toBeNull();
    expect(task.approvedByIds).toEqual([]);
    expect(task.completedAt).toBeNull();
    const actions = getState().workflowActions.filter((item) =>
      instanceIds.has(item.instanceId),
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]?.action).toBe('submit');
    expect(actions[0]?.nodeId).toBe('wf-l4-start');
    expect(actions[0]?.operatorId).toBe('u-zhangsan');
    expect(actions[0]?.attachments).toEqual([]);

    const instances: WorkflowInstance[] = getState().workflowInstances.filter(
      (item) => item.recordId === saved.id,
    );
    expect(instances).toHaveLength(1);
  });
});
