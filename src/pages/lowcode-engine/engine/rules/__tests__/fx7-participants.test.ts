import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  LedgerFunction,
  LedgerRecord,
  WorkflowAction,
  WorkflowInstance,
  WorkflowTask,
} from '../../types';
import { docOps } from '../workflowOps';
import { workflowParticipants } from '../workflowParticipants';

const DEVICE = 'fld-l4-device';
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

function instance(
  id: string,
  recordId: string,
  startedBy: string,
): WorkflowInstance {
  return {
    id,
    ledgerId: 'L4',
    recordId,
    definitionVersion: 1,
    status: 'running',
    currentNodeId: 'node-a',
    pendingOperation: null,
    startedBy,
    startedAt: '2026-12-15 09:00:00',
    endedAt: null,
  };
}

function task(input: {
  id: string;
  instanceId: string;
  status: WorkflowTask['status'];
  assigneeIds: string[];
  openToAll?: boolean;
  approvedByIds?: string[];
}): WorkflowTask {
  return {
    id: input.id,
    instanceId: input.instanceId,
    nodeId: 'node-a',
    nodeName: '审批节点',
    status: input.status,
    assigneeIds: input.assigneeIds,
    openToAll: input.openToAll === true,
    mode: 'any',
    ratio: null,
    approvedByIds: input.approvedByIds ?? [],
    createdAt: '2026-12-15 09:00:00',
    completedAt: null,
  };
}

function action(input: {
  id: string;
  instanceId: string;
  recordId: string;
  action: WorkflowAction['action'];
  operatorId: string;
  transferToId?: string | null;
  ccUserIds?: string[];
}): WorkflowAction {
  return {
    id: input.id,
    instanceId: input.instanceId,
    recordId: input.recordId,
    taskId: null,
    nodeId: 'node-a',
    nodeName: '审批节点',
    action: input.action,
    operatorId: input.operatorId,
    comment: '',
    attachments: [],
    targetNodeId: null,
    targetNodeName: null,
    transferToId: input.transferToId ?? null,
    ccUserIds: input.ccUserIds ?? [],
    signatures: [],
    createdAt: '2026-12-15 10:00:00',
  };
}

function addZeroRecordApprovalLedger(): void {
  updateState((draft) => {
    const l4 = draft.ledgers.find((item) => item.id === 'L4');
    if (!l4) {
      throw new Error('缺少 L4');
    }
    const copy = deepClone(l4);
    copy.id = 'L6';
    copy.code = 'LDG0006';
    copy.tableName = 'ldg_ldg0006';
    copy.registeredMenuIds = { web: 'w-equip-repair-zero' };
    copy.registeredButtons = { web: { add: 'ledger:LDG0006:add' } };
    const snapshot = copy.versions.find(
      (item) => item.version === copy.currentVersion,
    )?.snapshot;
    if (snapshot) {
      snapshot.menu.name = '零记录审批台账';
    }
    draft.ledgers.push(copy);
    draft.platform.menus.push({
      id: 'w-equip-repair-zero',
      terminal: 'web',
      parentId: 'w-equip-mgr',
      name: '零记录审批台账',
      order: 20,
      kind: 'menu',
      status: 'normal',
      maintainedBy: 'engine',
      ledgerId: 'L6',
      allowChildLedger: false,
      supportTerminals: ['web'],
      icon: 'ToolOutlined',
    });
    draft.platform.menus.push({
      id: 'w-equip-repair-zero-add',
      terminal: 'web',
      parentId: 'w-equip-repair-zero',
      name: '零记录审批台账-新增',
      order: 10,
      kind: 'button',
      status: 'normal',
      maintainedBy: 'engine',
      allowChildLedger: false,
      permKey: 'ledger:LDG0006:add',
    });
    const role = draft.platform.roles.find((item) => item.id === 'r-config');
    if (role) {
      role.menuIds.push('w-equip-repair-zero');
      role.buttonPermKeys.push('ledger:LDG0006:add');
    }
  });
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('workflowParticipants 纯函数（FX7 验收 1）', () => {
  it('汇总发起人、实际处理人、当前待办办理人、转办接收人与被抄送人；不把未处理的人或无关记录算进来', () => {
    const instances = [
      instance('i1', 'r1', 'u-initiator'),
      instance('i2', 'r1', 'u-initiator-2'),
      instance('i3', 'r2', 'u-other-initiator'),
    ];
    const tasks = [
      task({
        id: 't1',
        instanceId: 'i1',
        status: 'completed',
        assigneeIds: ['u-approver', 'u-never-acted'],
        approvedByIds: ['u-approver'],
      }),
      task({
        id: 't2',
        instanceId: 'i1',
        status: 'pending',
        assigneeIds: ['u-pending'],
      }),
      task({
        id: 't3',
        instanceId: 'i1',
        status: 'pending',
        assigneeIds: [],
        openToAll: true,
        approvedByIds: ['u-open-handler'],
      }),
      task({
        id: 't4',
        instanceId: 'i3',
        status: 'pending',
        assigneeIds: ['u-other-task'],
      }),
    ];
    const actions = [
      action({
        id: 'a1',
        instanceId: 'i1',
        recordId: 'r1',
        action: 'submit',
        operatorId: 'u-initiator',
      }),
      action({
        id: 'a2',
        instanceId: 'i1',
        recordId: 'r1',
        action: 'transfer',
        operatorId: 'u-initiator',
        transferToId: 'u-transfer-target',
      }),
      action({
        id: 'a3',
        instanceId: 'i1',
        recordId: 'r1',
        action: 'cc',
        operatorId: 'u-initiator',
        ccUserIds: ['u-cc-1', 'u-cc-2'],
      }),
      action({
        id: 'a4',
        instanceId: 'i3',
        recordId: 'r2',
        action: 'cc',
        operatorId: 'u-other-initiator',
        ccUserIds: ['u-other-cc'],
      }),
    ];

    const participants = workflowParticipants('r1', instances, tasks, actions);
    expect([...participants].sort()).toEqual(
      [
        'u-approver',
        'u-cc-1',
        'u-cc-2',
        'u-initiator',
        'u-initiator-2',
        'u-open-handler',
        'u-pending',
        'u-transfer-target',
      ].sort(),
    );
    expect(participants.has('u-never-acted')).toBe(false);
    expect(participants.has('u-other-initiator')).toBe(false);
    expect(participants.has('u-other-task')).toBe(false);
    expect(participants.has('u-other-cc')).toBe(false);
    expect(participants.has('u-unrelated')).toBe(false);
  });

  it('docOps：参与人只读查看与进度；数据范围外审批按办理人身份判断；其他操作规则不变', () => {
    expect(
      docOps({
        stage: 'approved',
        inDataScope: false,
        isCreator: false,
        isInitiator: false,
        hasPendingTask: false,
        allowedOps: [],
        isParticipant: true,
      }),
    ).toEqual(['view', 'progress']);

    expect(
      docOps({
        stage: 'running',
        inDataScope: false,
        isCreator: false,
        isInitiator: false,
        hasPendingTask: true,
        allowedOps: ['approve'],
      }),
    ).toEqual(['approve']);

    expect(
      docOps({
        stage: null,
        inDataScope: false,
        isCreator: true,
        isInitiator: true,
        hasPendingTask: false,
        allowedOps: [
          'view',
          'edit',
          'delete',
          'submit',
          'approve',
          'approvalRecord',
        ],
        isParticipant: true,
      }),
    ).toEqual(['view', 'progress']);
  });
});

describe('流程参与人服务规则（FX7 验收 2、3）', () => {
  it('赵六没有 L4 任何权限，被抄送后「全部」有记录、ops 只有查看和进度，进度与只读视图可访问；非参与人返回 FORBIDDEN', async () => {
    switchUser('u-zhaoliu');
    const all = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    // 10030：当前待办办理人是赵六（转办接收人）；10033、10035：抄送赵六；
    // 10039：FX14 演示记录，停在「终止审批」，办理人是赵六。
    expect(all.rows.map((row) => row.recordId).sort()).toEqual([
      '10030',
      '10033',
      '10035',
      '10039',
    ]);
    expect(all.tabCounts.all).toBe(4);
    // openToAll 的任务不把所有启用用户算作参与人。
    expect(all.rows.some((row) => row.recordId === '10029')).toBe(false);

    const row = all.rows.find((item) => item.recordId === '10033');
    expect(row?.ledgerCode).toBe('LDG0004');
    expect(row?.instanceId).toBe('wfi-l4-06');
    expect(row?.ops).toEqual(['view', 'progress']);

    const detail = await ledgerService.getWorkflowDetail('L4', '10033', 'web');
    expect(detail.instance?.id).toBe('wfi-l4-06');
    expect(
      detail.records.some(
        (item) => item.actionLabel === '抄送' && item.handlerName === '赵六',
      ),
    ).toBe(true);

    const view = await ledgerService.getWorkflowRecordView(
      'L4',
      '10033',
      'web',
    );
    expect(view.ledgerName).toBe('设备检修申请');
    expect(view.record.id).toBe('10033');
    expect(view.form.fields[DEVICE]).toBeDefined();

    await expect(
      ledgerService.getWorkflowDetail('L4', '10026', 'web'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      ledgerService.getWorkflowRecordView('L4', '10026', 'web'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('数据范围外的 openToAll 待办行仍有「审批」操作', async () => {
    updateState((draft) => {
      const role = draft.platform.roles.find(
        (item) => item.id === 'r-biz-dept',
      );
      if (role && !role.buttonPermKeys.includes('ledger:LDG0004:approve')) {
        role.buttonPermKeys.push('ledger:LDG0004:approve');
      }
    });
    switchUser('u-wangwu');
    // 王五是动力车间（生产部下级），10029 的创建部门是公司根部门，不在其数据范围。
    const ledger = ledgerOf('L4');
    expect(ledger.id).toBe('L4');
    const todo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const row = todo.rows.find((item) => item.recordId === '10029');
    expect(row).toBeDefined();
    expect(row?.ops).toContain('approve');
    // 尚未办理，不是参与人，也没有查看权限。
    expect(row?.ops).not.toContain('view');
  });
});

describe('FX7 契约字段、新增台账与筛选项排序', () => {
  it('WorkflowDocRow 返回 ledgerCode、instanceId、taskId 契约字段', async () => {
    const draft = await ledgerService.listWorkflowDocs({
      tab: 'draft',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const row10026 = draft.rows.find((row) => row.recordId === '10026');
    expect(row10026).toMatchObject({
      ledgerCode: 'LDG0004',
      instanceId: null,
      taskId: null,
    });

    switchUser('u-sunqi');
    const todo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const row10028 = todo.rows.find((row) => row.recordId === '10028');
    expect(row10028).toMatchObject({
      ledgerCode: 'LDG0004',
      instanceId: 'wfi-l4-01',
      taskId: 'wft-l4-01-dept',
    });
  });

  it('listAddableWorkflowLedgers 列出 0 条记录的审批台账；没有新增权限的台账不列出', async () => {
    addZeroRecordApprovalLedger();
    const before = await ledgerService.listAddableWorkflowLedgers('web');
    expect(before).toEqual(
      expect.arrayContaining([
        {
          ledgerId: 'L4',
          ledgerCode: 'LDG0004',
          ledgerName: '设备检修申请',
        },
        {
          ledgerId: 'L6',
          ledgerCode: 'LDG0006',
          ledgerName: '零记录审批台账',
        },
      ]),
    );
    expect(before.some((item) => item.ledgerCode === 'LDG0001')).toBe(false);
    expect(before.some((item) => item.ledgerCode === 'LDG0005')).toBe(false);
    expect(
      getState().ledgers.find((item) => item.id === 'L6')?.versions[0].snapshot
        .menu.name,
    ).toBe('零记录审批台账');

    switchUser('u-zhaoliu');
    const forbidden = await ledgerService.listAddableWorkflowLedgers('web');
    expect(forbidden).toEqual([]);
  });

  it('listWorkflowDocFilters 的状态按字典顺序排列', async () => {
    const filters = await ledgerService.listWorkflowDocFilters('web');
    expect(filters.statuses.map((item) => item.optionId)).toEqual([
      'oi-wf-draft',
      'oi-wf-pending',
      'oi-wf-processing',
      'oi-wf-approved',
      'oi-wf-rejected',
      'oi-wf-withdrawn',
      'oi-wf-terminated',
    ]);
  });

  it('listPosts 按 order 排序返回平台岗位', async () => {
    const posts = await ledgerService.listPosts();
    expect(posts.map((item) => item.id)).toEqual([
      'post-dept-leader',
      'post-safety-manager',
      'post-equip-manager',
      'post-team-leader',
      'post-safety-officer',
    ]);
  });
});

describe('FX7 审批不可编辑字段静默忽略（验收 6）', () => {
  it('approveTask 传入不可编辑字段的值时成功且这些值没有写入', async () => {
    switchUser('u-lisi');
    const before = recordOf('10032');
    const deviceBefore = before.values[DEVICE];
    const approved = await ledgerService.approveTask({
      taskId: 'wft-l4-05-equip',
      terminal: 'web',
      baseRev: before.rev,
      values: {
        [DEVICE]: '不允许修改的设备',
        [REMARK]: '同意实施',
      },
      comment: '同意实施',
      attachments: [],
      ccUserIds: [],
      signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
    });
    expect(approved.values[DEVICE]).toBe(deviceBefore);
    expect(approved.values[REMARK]).toBe('同意实施');
    expect(approved.sys.status).toBe('oi-wf-approved');
  });
});
