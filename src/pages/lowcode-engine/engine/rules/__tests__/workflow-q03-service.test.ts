import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ConfigSnapshot,
  FieldValue,
  LedgerFunction,
  LedgerRecord,
  WorkflowTask,
} from '../../types';
import { allowedOps } from '../dataScope';
import { workflowChanged } from '../publishPreview';
import { docOps } from '../workflowOps';

const DEVICE = 'fld-l4-device';
const LEVEL = 'fld-l4-level';
const PLAN_DATE = 'fld-l4-plan-date';
const CONTENT = 'fld-l4-content';
const REMARK = 'fld-l4-remark';
const SIG_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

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

function ledgerOf(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`台账 ${id} 不存在`);
  }
  return ledger;
}

function formalSnapshot(id: string): ConfigSnapshot {
  const ledger = ledgerOf(id);
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error(`台账 ${id} 没有正式版本`);
  }
  return deepClone(version.snapshot);
}

function taskOf(id: string): WorkflowTask {
  const task = getState().workflowTasks.find((item) => item.id === id);
  if (!task) {
    throw new Error(`任务 ${id} 不存在`);
  }
  return task;
}

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

function optionValue(fieldId: string, id: string, label: string): FieldValue {
  return [{ sourceId: `custom:${fieldId}`, id, label }];
}

function generalValues(overrides: Record<string, FieldValue> = {}) {
  return {
    [DEVICE]: '测试反应釜',
    [LEVEL]: optionValue(LEVEL, 'co-l4-general', '一般'),
    [PLAN_DATE]: '2026-12-20',
    [CONTENT]: '清洗并检查密封',
    ...overrides,
  };
}

function majorValues(overrides: Record<string, FieldValue> = {}) {
  return generalValues({
    [DEVICE]: '重大检修反应釜',
    [LEVEL]: optionValue(LEVEL, 'co-l4-major', '重大'),
    ...overrides,
  });
}

async function createL4AsZhangsan(
  values: Record<string, FieldValue>,
): Promise<LedgerRecord> {
  return ledgerService.saveRecord({
    ledgerId: 'L4',
    values,
    terminal: 'web',
  });
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('Q03 验收 1：一般检修提交、审批到通过', () => {
  it('张三创建并提交一般检修：先到部门负责人审批（孙七），同意后到通过结束', async () => {
    const created = await createL4AsZhangsan(generalValues());
    expect(created.sys.status).toBe('oi-wf-draft');

    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: created.id,
      terminal: 'web',
    });
    expect(submitted.sys.status).toBe('oi-wf-pending');
    expect(submitted.sys.taskNodeName).toBe('部门负责人审批');
    expect(submitted.sys.taskAssignee).toEqual(['u-sunqi']);
    expect(submitted.rev).toBe(created.rev + 1);
    const instance = getState().workflowInstances.find(
      (item) => item.id === submitted.sys.workflowInstanceId,
    );
    expect(instance).toMatchObject({
      status: 'running',
      currentNodeId: 'wf-l4-dept',
      startedBy: 'u-zhangsan',
    });
    const task = getState().workflowTasks.find(
      (item) => item.instanceId === instance?.id,
    );
    expect(task).toMatchObject({
      nodeId: 'wf-l4-dept',
      status: 'pending',
      assigneeIds: ['u-sunqi'],
      openToAll: false,
    });
    const submitAction = getState().workflowActions.find(
      (item) => item.instanceId === instance?.id && item.action === 'submit',
    );
    expect(submitAction?.nodeName).toBe('申请阶段');

    switchUser('u-sunqi');
    const approved = await ledgerService.approveTask({
      taskId: task?.id ?? '',
      terminal: 'web',
      baseRev: submitted.rev,
      values: {},
      comment: '同意。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(approved.sys.status).toBe('oi-wf-approved');
    expect(approved.sys.taskNodeName).toBeNull();
    expect(approved.sys.taskAssignee).toBeNull();
    expect(approved.rev).toBe(submitted.rev + 1);
    const passedInstance = getState().workflowInstances.find(
      (item) => item.id === instance?.id,
    );
    expect(passedInstance).toMatchObject({
      status: 'approved',
      currentNodeId: null,
    });

    expect(
      getState()
        .workflowActions.filter((item) => item.instanceId === instance?.id)
        .map((item) => item.action),
    ).toEqual(['submit', 'approve']);

    const detail = await ledgerService.getWorkflowDetail(
      'L4',
      created.id,
      'web',
    );
    expect(
      detail.records.map((row) => ({
        nodeName: row.nodeName,
        actionLabel: row.actionLabel,
        handlerName: row.handlerName,
      })),
    ).toEqual([
      { nodeName: '申请阶段', actionLabel: '提交', handlerName: '张三' },
      {
        nodeName: '部门负责人审批',
        actionLabel: '同意',
        handlerName: '孙七',
      },
    ]);
  });
});

describe('Q03 验收 2：重大检修签字、附件与抄送', () => {
  it('设备部审批不签字 VALIDATION；附件类型受限；签字后走到抄送并记录抄送赵六', async () => {
    const created = await createL4AsZhangsan(majorValues());
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: created.id,
      terminal: 'web',
    });
    expect(submitted.sys.taskNodeName).toBe('部门负责人审批');

    switchUser('u-sunqi');
    const deptTask = getState().workflowTasks.find(
      (item) =>
        item.instanceId === submitted.sys.workflowInstanceId &&
        item.status === 'pending',
    );
    const afterDept = await ledgerService.approveTask({
      taskId: deptTask?.id ?? '',
      terminal: 'web',
      baseRev: submitted.rev,
      values: {},
      comment: '同意，提交设备部审批。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(afterDept.sys.taskNodeName).toBe('设备部审批');
    expect(afterDept.sys.taskAssignee).toEqual(['u-lisi']);
    expect(afterDept.sys.status).toBe('oi-wf-processing');

    const equipTask = getState().workflowTasks.find(
      (item) =>
        item.instanceId === submitted.sys.workflowInstanceId &&
        item.nodeId === 'wf-l4-equip' &&
        item.status === 'pending',
    );
    switchUser('u-lisi');
    const unsigned = await capture(
      ledgerService.approveTask({
        taskId: equipTask?.id ?? '',
        terminal: 'web',
        baseRev: afterDept.rev,
        values: { [REMARK]: '同意实施' },
        comment: '同意实施',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    );
    expect(unsigned).toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });

    const badAttachment = await capture(
      ledgerService.approveTask({
        taskId: equipTask?.id ?? '',
        terminal: 'web',
        baseRev: afterDept.rev,
        values: { [REMARK]: '同意实施' },
        comment: '同意实施',
        attachments: [
          { id: 'a-1', fileName: '现场照片.png', ext: 'png', size: 10 },
        ],
        ccUserIds: [],
        signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
      }),
    );
    expect(badAttachment).toMatchObject({
      code: 'VALIDATION',
      message: '不支持该文件格式，请选择支持的文件',
    });

    const approved = await ledgerService.approveTask({
      taskId: equipTask?.id ?? '',
      terminal: 'web',
      baseRev: afterDept.rev,
      values: { [REMARK]: '同意实施' },
      comment: '同意实施',
      attachments: [
        { id: 'a-2', fileName: '检修方案.docx', ext: 'docx', size: 1024 },
      ],
      ccUserIds: ['u-sunba'],
      signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
    });
    expect(approved.sys.status).toBe('oi-wf-approved');
    expect(approved.sys.taskNodeName).toBeNull();

    const instanceId = submitted.sys.workflowInstanceId;
    const actions = getState().workflowActions.filter(
      (item) => item.instanceId === instanceId,
    );
    const approveAction = actions.find(
      (item) => item.action === 'approve' && item.nodeId === 'wf-l4-equip',
    );
    expect(approveAction?.ccUserIds).toEqual(['u-sunba']);
    expect(approveAction?.signatures).toHaveLength(1);
    expect(approveAction?.attachments.map((item) => item.ext)).toEqual([
      'docx',
    ]);
    const ccAction = actions.find((item) => item.action === 'cc');
    expect(ccAction).toMatchObject({
      nodeName: '抄送安环部',
      ccUserIds: ['u-zhaoliu'],
    });

    const detail = await ledgerService.getWorkflowDetail(
      'L4',
      created.id,
      'web',
    );
    const ccRow = detail.records.find((row) => row.actionLabel === '抄送');
    expect(ccRow).toMatchObject({
      nodeName: '抄送安环部',
      handlerName: '赵六',
      state: 'done',
    });
  });
});

describe('Q03 验收 3：openToAll 任务与转办', () => {
  async function createOpenToAllTask(): Promise<{
    recordId: string;
    taskId: string;
    rev: number;
  }> {
    const created = await createL4AsZhangsan(generalValues());
    updateState((draft) => {
      const record = draft.records.find((item) => item.id === created.id);
      if (record) {
        record.sys.createDeptId = 'd-root';
      }
    });
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: created.id,
      terminal: 'web',
    });
    expect(submitted.sys.taskAssignee).toEqual([]);
    const task = getState().workflowTasks.find(
      (item) =>
        item.instanceId === submitted.sys.workflowInstanceId &&
        item.status === 'pending',
    );
    expect(task).toMatchObject({ openToAll: true, assigneeIds: [] });
    return { recordId: created.id, taskId: task?.id ?? '', rev: submitted.rev };
  }

  it('任意用户都能在 todo 页签看到并办理 openToAll 任务', async () => {
    const { recordId, taskId, rev } = await createOpenToAllTask();
    switchUser('u-sunba');
    const todo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const row = todo.rows.find((item) => item.recordId === recordId);
    expect(row).toBeDefined();
    expect(row?.ops).toContain('approve');

    const approved = await ledgerService.approveTask({
      taskId,
      terminal: 'web',
      baseRev: rev,
      values: {},
      comment: '同意。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(approved.sys.status).toBe('oi-wf-approved');
    expect(taskOf(taskId).status).toBe('completed');
    expect(taskOf(taskId).approvedByIds).toEqual(['u-sunba']);
  });

  it('openToAll 任务转办后只给目标用户，原用户不能再办理', async () => {
    const { recordId, taskId, rev } = await createOpenToAllTask();
    switchUser('u-sunba');
    const transferred = await ledgerService.transferTask({
      taskId,
      terminal: 'web',
      targetUserId: 'u-lisi',
      comment: '转办给设备部李四',
    });
    expect(transferred.sys.taskAssignee).toEqual(['u-lisi']);
    expect(transferred.sys.taskNodeName).toBe('部门负责人审批');
    expect(transferred.sys.status).toBe('oi-wf-pending');
    expect(transferred.rev).toBe(rev + 1);
    const task = taskOf(taskId);
    expect(task.assigneeIds).toEqual(['u-lisi']);
    expect(task.openToAll).toBe(false);
    const transferAction = getState().workflowActions.find(
      (item) => item.taskId === taskId && item.action === 'transfer',
    );
    expect(transferAction?.transferToId).toBe('u-lisi');

    const sunbaTodo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(sunbaTodo.rows.some((item) => item.recordId === recordId)).toBe(
      false,
    );
    const forbidden = await capture(
      ledgerService.approveTask({
        taskId,
        terminal: 'web',
        baseRev: transferred.rev,
        values: {},
        comment: '',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    );
    expect(forbidden).toMatchObject({
      code: 'FORBIDDEN',
      message: '你不是当前办理人，无法处理该任务',
    });

    switchUser('u-lisi');
    const lisiTodo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(lisiTodo.rows.some((item) => item.recordId === recordId)).toBe(true);
    const lisiApproved = await ledgerService.approveTask({
      taskId,
      terminal: 'web',
      baseRev: transferred.rev,
      values: {},
      comment: '同意。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    expect(lisiApproved.sys.status).toBe('oi-wf-approved');
  });
});

describe('Q03 验收 4：创建人限制与节点操作开关', () => {
  it('非创建人提交返回 FORBIDDEN「只有创建人可以提交该记录」', async () => {
    switchUser('u-sunqi');
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '只有创建人可以提交该记录',
    });
  });

  it('节点关闭转办时返回 FORBIDDEN「当前节点未开放该操作」', async () => {
    switchUser('u-lisi');
    await expect(
      ledgerService.transferTask({
        taskId: 'wft-l4-04-equip',
        terminal: 'web',
        targetUserId: 'u-wangwu',
        comment: '转办',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前节点未开放该操作',
    });
  });

  it('普通任务转办：把办理人中的自己换成目标，不能转给自己', async () => {
    switchUser('u-sunqi');
    const saved = await ledgerService.transferTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      targetUserId: 'u-lisi2',
      comment: '转办给生产部李四',
    });
    expect(saved.sys.taskAssignee).toEqual(['u-lisi2']);
    expect(saved.sys.taskNodeName).toBe('部门负责人审批');
    expect(saved.sys.status).toBe('oi-wf-pending');
    expect(taskOf('wft-l4-01-dept').assigneeIds).toEqual(['u-lisi2']);
    const action = getState().workflowActions.find(
      (item) => item.taskId === 'wft-l4-01-dept' && item.action === 'transfer',
    );
    expect(action?.transferToId).toBe('u-lisi2');

    switchUser('u-lisi2');
    await expect(
      ledgerService.transferTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetUserId: 'u-lisi2',
        comment: '',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('节点关闭终止时返回 FORBIDDEN「当前节点未开放该操作」', async () => {
    updateState((draft) => {
      const version = draft.ledgers
        .find((item) => item.id === 'L4')
        ?.versions.find((item) => item.version === 1);
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-equip',
      );
      if (node?.kind === 'approval') {
        node.operations = node.operations.filter(
          (operation) => operation.key !== 'terminate',
        );
      }
    });
    switchUser('u-lisi');
    await expect(
      ledgerService.terminateTask({
        taskId: 'wft-l4-04-equip',
        terminal: 'web',
        comment: '终止',
        attachments: [],
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前节点未开放该操作',
    });
  });
});

describe('Q03 验收 5：暂存不校验必填，审批按节点校验必填', () => {
  it('涉及审批的台账暂存不校验必填：缺字段仍可保存，提交时按开始节点报错', async () => {
    const saved = await createL4AsZhangsan({ [DEVICE]: '仅设备' });
    expect(saved.sys.status).toBe('oi-wf-draft');
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: saved.id,
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual(
      expect.arrayContaining([
        {
          tab: 'form',
          target: LEVEL,
          message: '请选择检修等级',
        },
        {
          tab: 'form',
          target: PLAN_DATE,
          message: '请选择计划日期',
        },
      ]),
    );
  });

  it('分类来源字段在暂存时仍要求必填', async () => {
    updateState((draft) => {
      const version = draft.ledgers
        .find((item) => item.id === 'L4')
        ?.versions.find((item) => item.version === 1);
      if (version) {
        version.snapshot.list.category = {
          source: 'selector',
          fieldId: LEVEL,
          structure: 'flat',
          maxDepth: 4,
          duplicateRule: 'allow',
          countScope: 'self',
          showTree: false,
          showCount: false,
        };
      }
    });
    const error = await capture(createL4AsZhangsan({ [DEVICE]: '仅设备' }));
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      { tab: 'form', target: LEVEL, message: '请选择检修等级' },
    ]);
  });

  it('审批暂存：只写可编辑字段、不校验必填、不写流转记录；审批时必填缺失返回 VALIDATION', async () => {
    switchUser('u-lisi');
    const before = recordOf('10032');
    const actionCount = getState().workflowActions.length;
    const saved = await ledgerService.saveTaskDraft({
      taskId: 'wft-l4-05-equip',
      terminal: 'web',
      baseRev: before.rev,
      values: { [REMARK]: '暂存意见' },
    });
    expect(saved.rev).toBe(before.rev + 1);
    expect(saved.values[REMARK]).toBe('暂存意见');
    expect(saved.sys.status).toBe('oi-wf-processing');
    expect(saved.sys.taskNodeName).toBe('设备部审批');
    expect(saved.sys.taskAssignee).toEqual(['u-lisi']);
    expect(getState().workflowActions).toHaveLength(actionCount);
    expect(taskOf('wft-l4-05-equip').status).toBe('pending');

    // Q03-4 裁定：不可编辑字段的值静默忽略，不报错也不写入。
    const ignored = await ledgerService.saveTaskDraft({
      taskId: 'wft-l4-05-equip',
      terminal: 'web',
      baseRev: saved.rev,
      values: { [DEVICE]: '不允许改的设备' },
    });
    expect(ignored.rev).toBe(saved.rev + 1);
    expect(ignored.values[DEVICE]).toBe(before.values[DEVICE]);

    const cleared = await ledgerService.saveTaskDraft({
      taskId: 'wft-l4-05-equip',
      terminal: 'web',
      baseRev: ignored.rev,
      values: { [REMARK]: null },
    });
    expect(cleared.rev).toBe(ignored.rev + 1);
    expect(cleared.values[REMARK]).toBeNull();

    const missing = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-05-equip',
        terminal: 'web',
        baseRev: cleared.rev,
        values: {},
        comment: '同意',
        attachments: [],
        ccUserIds: [],
        signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
      }),
    );
    expect(missing.code).toBe('VALIDATION');
    expect(missing.issues).toContainEqual({
      tab: 'form',
      target: REMARK,
      message: '请输入审批说明',
    });
  });

  it('不涉及审批的台账保存时照旧校验字段必填', async () => {
    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L1',
        values: {},
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      { tab: 'form', target: 'fld-l1-name', message: '请输入巡检点名称' },
    ]);
  });

  it('getRuntimeMeta 按开始节点返回可见与必填字段', async () => {
    const meta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    expect(meta.version.snapshot.form.fields[LEVEL]?.required).toBe(true);
    expect(meta.version.snapshot.form.fields[PLAN_DATE]?.required).toBe(true);
    expect(meta.version.snapshot.form.fields[DEVICE]?.required).toBe(false);
    expect(meta.version.snapshot.form.fields[REMARK]?.required).toBe(false);

    updateState((draft) => {
      const version = draft.ledgers
        .find((item) => item.id === 'L4')
        ?.versions.find((item) => item.version === 1);
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-start',
      );
      if (node?.kind === 'start') {
        const perm = node.fieldPermissions.find(
          (item) => item.ref.kind === 'field' && item.ref.fieldId === CONTENT,
        );
        if (perm) {
          perm.visible = false;
        }
      }
    });
    const next = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    const group = next.version.snapshot.form.canvas.find(
      (node) => node.kind === 'group',
    );
    expect(group?.kind).toBe('group');
    if (group?.kind === 'group') {
      expect(group.fieldIds).not.toContain(CONTENT);
    }
  });
});

describe('Q03 验收 6：listWorkflowDocs 五个页签、计数与 ops', () => {
  async function listTab(tab: 'draft' | 'started' | 'todo' | 'done' | 'all') {
    return ledgerService.listWorkflowDocs({
      tab,
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
  }

  it('张三：五个页签范围、tabCounts 与正反例', async () => {
    const draft = await listTab('draft');
    expect(draft.rows.map((row) => row.recordId).sort()).toEqual([
      '10026',
      '10036',
      '10037',
    ]);
    expect(draft.rows.some((row) => row.recordId === '10028')).toBe(false);
    expect(draft.tabCounts).toEqual({
      draft: 3,
      started: 6,
      todo: 1,
      done: 0,
      all: 14,
    });

    const started = await listTab('started');
    expect(started.rows.map((row) => row.recordId).sort()).toEqual([
      '10028',
      '10029',
      '10033',
      '10036',
      '10037',
      '10039',
    ]);
    expect(started.rows.some((row) => row.recordId === '10026')).toBe(false);

    const todo = await listTab('todo');
    expect(todo.rows.map((row) => row.recordId)).toEqual(['10029']);
    expect(todo.rows.some((row) => row.recordId === '10028')).toBe(false);

    const all = await listTab('all');
    expect(all.total).toBe(14);
    expect(all.rows.some((row) => row.recordId === '10001')).toBe(false);
  });

  it('孙七：我的待办与我的已办正反例，tabCounts 正确', async () => {
    switchUser('u-sunqi');
    const todo = await listTab('todo');
    expect(todo.rows.map((row) => row.recordId).sort()).toEqual([
      '10028',
      '10029',
    ]);
    expect(todo.rows.some((row) => row.recordId === '10033')).toBe(false);

    const done = await listTab('done');
    expect(done.rows.map((row) => row.recordId).sort()).toEqual([
      '10033',
      '10036',
    ]);
    expect(done.rows.some((row) => row.recordId === '10028')).toBe(false);

    expect(done.tabCounts).toEqual({
      draft: 0,
      started: 0,
      todo: 2,
      done: 2,
      all: 14,
    });
    expect((await listTab('draft')).total).toBe(0);
    expect((await listTab('started')).total).toBe(0);
    expect((await listTab('all')).total).toBe(14);
  });

  it('每行字段与 ops 与 docOps 一致', async () => {
    const draft = await listTab('draft');
    const row10026 = draft.rows.find((item) => item.recordId === '10026');
    expect(row10026).toMatchObject({
      ledgerId: 'L4',
      ledgerName: '设备检修申请',
      title: '1号反应釜',
      code: null,
      initiatorId: 'u-zhangsan',
      initiatorName: '张三',
      deptName: '信息部',
      currentNodeName: null,
      status: { optionId: 'oi-wf-draft', label: '草稿', color: 'default' },
      startedAt: null,
      updatedAt: '2026-12-15 08:30:00',
    });
    const ledger = ledgerOf('L4');
    const expected10026 = docOps({
      involveApproval: true,
      stage: null,
      inDataScope: true,
      isCreator: true,
      isInitiator: false,
      hasPendingTask: false,
      allowedOps: allowedOps(getState(), ledger, 'web'),
      configuredRowOps: ['view', 'edit', 'delete'],
    });
    expect(row10026?.ops).toEqual(expected10026);
    expect(row10026?.ops).toEqual([
      'view',
      'edit',
      'submit',
      'progress',
      'delete',
    ]);

    const todo = await listTab('todo');
    const row10029 = todo.rows.find((item) => item.recordId === '10029');
    expect(row10029).toMatchObject({
      title: 'LNG储罐 T-101',
      initiatorName: '张三',
      deptName: '示例化工有限公司',
      currentNodeName: '部门负责人审批',
      status: { optionId: 'oi-wf-pending', label: '待审批', color: 'warning' },
      startedAt: '2026-12-15 10:05:00',
      updatedAt: '2026-12-15 10:05:00',
    });
    expect(row10029?.ops).toEqual(
      docOps({
        involveApproval: true,
        stage: 'running',
        inDataScope: true,
        isCreator: true,
        isInitiator: true,
        hasPendingTask: true,
        allowedOps: allowedOps(getState(), ledger, 'web'),
        configuredRowOps: ['view', 'edit', 'delete'],
      }),
    );
    expect(row10029?.ops).toEqual(['view', 'approve', 'progress', 'withdraw']);

    const all = await listTab('all');
    const row10033 = all.rows.find((item) => item.recordId === '10033');
    expect(row10033?.ops).toEqual(['view', 'progress']);
    expect(row10033?.status).toEqual({
      optionId: 'oi-wf-approved',
      label: '已通过',
      color: 'success',
    });
  });

  it('筛选：关键字、发起人、当前节点、流程状态与筛选项', async () => {
    switchUser('u-sunqi');
    const byKeyword = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      keyword: ' 3号反应釜 ',
      page: 1,
      pageSize: 50,
    });
    expect(byKeyword.rows.map((row) => row.recordId)).toEqual(['10033']);

    const byInitiator = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      initiatorIds: ['u-wangwu'],
      page: 1,
      pageSize: 50,
    });
    expect(byInitiator.rows.map((row) => row.recordId).sort()).toEqual([
      '10030',
      '10032',
      '10035',
    ]);

    const byNode = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      nodeNames: ['设备部审批'],
      page: 1,
      pageSize: 50,
    });
    expect(byNode.rows.map((row) => row.recordId).sort()).toEqual([
      '10031',
      '10032',
    ]);

    const byStatus = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      statusOptionIds: ['oi-wf-pending'],
      page: 1,
      pageSize: 50,
    });
    expect(byStatus.rows.map((row) => row.recordId).sort()).toEqual([
      '10028',
      '10029',
      '10030',
    ]);
    expect(byStatus.tabCounts.all).toBe(14);

    const filters = await ledgerService.listWorkflowDocFilters('web');
    expect(filters.initiators.map((item) => item.id).sort()).toEqual([
      'u-lisi2',
      'u-wangwu',
      'u-zhangsan',
    ]);
    expect(filters.nodeNames.sort()).toEqual(
      ['部门负责人审批', '设备部审批', '终止审批'].sort(),
    );
    expect(filters.statuses.map((item) => item.optionId).sort()).toEqual([
      'oi-wf-approved',
      'oi-wf-draft',
      'oi-wf-pending',
      'oi-wf-processing',
      'oi-wf-rejected',
      'oi-wf-terminated',
      'oi-wf-withdrawn',
    ]);
  });
});

describe('Q03 验收 7：getWorkflowDetail 进度、重走、耗时与权限', () => {
  it('一般检修：设备部审批与抄送节点为 skipped', async () => {
    const detail = await ledgerService.getWorkflowDetail('L4', '10034', 'web');
    const nodes = new Map(detail.nodes.map((item) => [item.node.id, item]));
    expect(nodes.get('wf-l4-dept')?.state).toBe('done');
    expect(nodes.get('wf-l4-equip')?.state).toBe('skipped');
    expect(nodes.get('wf-l4-cc')?.state).toBe('skipped');
    expect(nodes.get('wf-l4-end')?.state).toBe('done');
    expect(
      detail.edges.find((edge) => edge.id === 'wfe-l4-condition-major')
        ?.traversed,
    ).toBe(false);
    expect(
      detail.edges.find((edge) => edge.id === 'wfe-l4-condition-default')
        ?.traversed,
    ).toBe(true);
  });

  it('退回后重走取最近一次结果', async () => {
    const detail = await ledgerService.getWorkflowDetail('L4', '10035', 'web');
    const nodes = new Map(detail.nodes.map((item) => [item.node.id, item]));
    expect(nodes.get('wf-l4-dept')).toMatchObject({
      state: 'done',
      handlerNames: ['王五'],
      actionLabel: '同意',
      comment: '已补充，重新提交设备部审批',
    });
    expect(nodes.get('wf-l4-equip')).toMatchObject({
      state: 'done',
      handlerNames: ['李四'],
      actionLabel: '同意',
      comment: '同意实施',
    });
  });

  it('耗时格式：12分38秒 与 1小时23分', async () => {
    updateState((draft) => {
      const deptTask = draft.workflowTasks.find(
        (item) => item.id === 'wft-l4-06-dept',
      );
      const deptAction = draft.workflowActions.find(
        (item) => item.id === 'wfa-l4-06-dept-approve',
      );
      const equipTask = draft.workflowTasks.find(
        (item) => item.id === 'wft-l4-06-equip',
      );
      const equipAction = draft.workflowActions.find(
        (item) => item.id === 'wfa-l4-06-equip-approve',
      );
      if (deptTask && deptAction && equipTask && equipAction) {
        deptTask.createdAt = '2026-12-14 08:35:00';
        deptAction.createdAt = '2026-12-14 08:47:38';
        equipTask.createdAt = '2026-12-14 08:47:38';
        equipAction.createdAt = '2026-12-14 10:10:38';
      }
    });
    const detail = await ledgerService.getWorkflowDetail('L4', '10033', 'web');
    const deptRow = detail.records.find(
      (row) => row.nodeName === '部门负责人审批' && row.actionLabel === '同意',
    );
    expect(deptRow?.durationText).toBe('12分38秒');
    const equipRow = detail.records.find(
      (row) => row.nodeName === '设备部审批' && row.actionLabel === '同意',
    );
    expect(equipRow?.durationText).toBe('1小时23分');
  });

  it('耗时格式：2天3小时', async () => {
    updateState((draft) => {
      const task = draft.workflowTasks.find(
        (item) => item.id === 'wft-l4-07-dept',
      );
      const action = draft.workflowActions.find(
        (item) => item.id === 'wfa-l4-07-dept-approve',
      );
      if (task && action) {
        task.createdAt = '2026-12-09 08:30:00';
        action.createdAt = '2026-12-11 11:30:00';
      }
    });
    const detail = await ledgerService.getWorkflowDetail('L4', '10034', 'web');
    const deptRow = detail.records.find(
      (row) => row.nodeName === '部门负责人审批' && row.actionLabel === '同意',
    );
    expect(deptRow?.durationText).toBe('2天3小时');
  });

  it('流转记录：进行中与待办理的时间按规则置空；会签逐人一行', async () => {
    const detail = await ledgerService.getWorkflowDetail('L4', '10030', 'web');
    const active = detail.records.find((row) => row.actionLabel === '办理中');
    expect(active).toMatchObject({
      nodeName: '部门负责人审批',
      handlerName: '赵六',
      state: 'active',
      arrivedAt: '2026-12-15 11:00:00',
      completedAt: null,
    });
    const pending = detail.records.find((row) => row.actionLabel === '待办理');
    expect(pending).toMatchObject({
      nodeName: '设备部审批',
      handlerName: '-',
      state: 'pending',
      arrivedAt: null,
      completedAt: null,
    });

    // 构造一个会签（比例 100%）节点：两个办理人，一人已同意后另一人一行办理中。
    updateState((draft) => {
      const version = draft.ledgers
        .find((item) => item.id === 'L4')
        ?.versions.find((item) => item.version === 1);
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node?.kind === 'approval') {
        node.mode = 'ratio';
        node.ratio = 100;
        node.assignee = {
          users: { source: 'fixed', ids: ['u-zhaoliu', 'u-lisi'] },
          depts: { source: 'none' },
          posts: { source: 'none' },
          roles: { source: 'none' },
        };
      }
      const task = draft.workflowTasks.find(
        (item) => item.id === 'wft-l4-03-dept',
      );
      if (task) {
        task.mode = 'ratio';
        task.ratio = 100;
        task.assigneeIds = ['u-zhaoliu', 'u-lisi'];
        task.approvedByIds = ['u-zhaoliu'];
      }
    });
    const signDetail = await ledgerService.getWorkflowDetail(
      'L4',
      '10030',
      'web',
    );
    const activeRows = signDetail.records.filter(
      (row) => row.actionLabel === '办理中',
    );
    expect(activeRows.map((row) => row.handlerName)).toEqual(['李四']);
  });

  it('超出数据范围或只有另一端有权限时返回 FORBIDDEN', async () => {
    updateState((draft) => {
      const role = draft.platform.roles.find(
        (item) => item.id === 'r-biz-dept',
      );
      if (role) {
        role.buttonPermKeys.push('ledger:LDG0004:approvalRecord');
      }
    });
    switchUser('u-wangwu');
    await expect(
      ledgerService.getWorkflowDetail('L4', '10033', 'web'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权查看该记录的审批记录',
    });

    __resetStoreForTest();
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-config');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => key !== 'ledger:LDG0004:app:approvalRecord',
        );
      }
    });
    switchUser('u-zhangsan');
    // v2.1：发起人属于流程参与人，不受按钮权限限制；这里用未参与过的 10034 验证按端判断。
    await expect(
      ledgerService.getWorkflowDetail('L4', '10034', 'web'),
    ).resolves.toMatchObject({ instance: { id: 'wfi-l4-07' } });
    await expect(
      ledgerService.getWorkflowDetail('L4', '10034', 'app'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权查看该记录的审批记录',
    });
  });
});

describe('Q03 验收 8：listNodeCandidates 去重、分页与 openToAll', () => {
  it('结果去重并按关键字筛选、分页，返回部门与岗位', async () => {
    updateState((draft) => {
      const version = draft.ledgers
        .find((item) => item.id === 'L4')
        ?.versions.find((item) => item.version === 1);
      const node = version?.snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node?.kind === 'approval') {
        node.assignee = {
          users: {
            source: 'fixed',
            ids: ['u-sunqi', 'u-lisi', 'u-sunqi', 'u-lisi2', 'u-wangwu'],
          },
          depts: { source: 'none' },
          posts: { source: 'none' },
          roles: { source: 'none' },
        };
      }
    });
    const first = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10026',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      page: 1,
      pageSize: 2,
    });
    expect(first.total).toBe(4);
    expect(first.openToAll).toBe(false);
    expect(first.rows).toEqual([
      {
        userId: 'u-lisi',
        name: '李四',
        deptName: '设备部',
        postNames: ['部门负责人', '设备主管'],
      },
      {
        userId: 'u-lisi2',
        name: '李四',
        deptName: '生产部',
        postNames: ['部门负责人'],
      },
    ]);
    const second = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10026',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      page: 2,
      pageSize: 2,
    });
    expect(second.rows.map((row) => row.userId)).toEqual([
      'u-wangwu',
      'u-sunqi',
    ]);

    const keyword = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10026',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      keyword: '李四',
      page: 1,
      pageSize: 10,
    });
    expect(keyword.total).toBe(2);
    expect(keyword.rows.map((row) => row.userId)).toEqual([
      'u-lisi',
      'u-lisi2',
    ]);
    const byDept = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10026',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      keyword: '动力车间',
      page: 1,
      pageSize: 10,
    });
    expect(byDept.rows.map((row) => row.userId)).toEqual(['u-wangwu']);
  });

  it('openToAll 时 total 为 0', async () => {
    const page = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10029',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      page: 1,
      pageSize: 10,
    });
    expect(page).toEqual({ total: 0, openToAll: true, rows: [] });
  });
});

describe('Q03 验收 9：待删除字段被审批人员维度引用时发布裁剪', () => {
  it('发布后该维度变为 none，影响清单含「流程」', async () => {
    const snapshot = formalSnapshot('L4');
    const field = snapshot.form.fields['fld-l4-create-dept'];
    if (!field) {
      throw new Error('L4 缺少创建部门字段');
    }
    field.pendingDelete = true;
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      if (ledger) {
        ledger.draft = snapshot;
        ledger.draftRev += 1;
      }
    });

    const preview = await ledgerService.preparePublish('L4');
    const pending = preview.pendingDeleteFields.find(
      (item) => item.fieldId === 'fld-l4-create-dept',
    );
    expect(pending?.impacts).toContain('流程');
    expect(pending?.impacts).toContain('表单');

    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: preview.draftRev,
      note: '删除创建部门字段',
    });
    expect(published.version).toBe(2);
    const publishedSnapshot = published.snapshot;
    expect(publishedSnapshot.form.fields['fld-l4-create-dept']).toBeUndefined();
    const deptNode = publishedSnapshot.workflow.nodes.find(
      (item) => item.id === 'wf-l4-dept',
    );
    expect(deptNode?.kind).toBe('approval');
    if (deptNode?.kind === 'approval') {
      expect(deptNode.assignee.depts).toEqual({ source: 'none' });
      expect(deptNode.assignee.posts).toEqual({
        source: 'fixed',
        ids: ['post-dept-leader'],
      });
    }
    expect(publishedSnapshot.workflow.document.deptFieldId).toBeNull();
  });

  it('workflowChanged：节点坐标与连线折点变化不算流程变更', () => {
    const base = formalSnapshot('L4');
    const moved = deepClone(base);
    for (const node of moved.workflow.nodes) {
      node.position = { x: node.position.x + 120, y: node.position.y + 80 };
    }
    moved.workflow.edges[0].waypoints = [
      { x: 10, y: 10 },
      { x: 20, y: 20 },
    ];
    expect(workflowChanged(base, moved)).toBe(false);
    const renamed = deepClone(moved);
    renamed.workflow.nodes[1].name = '新节点名称';
    expect(workflowChanged(base, renamed)).toBe(true);
  });
});
