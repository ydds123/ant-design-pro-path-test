import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  FieldValue,
  LedgerFunction,
  LedgerRecord,
  WorkflowInstance,
  WorkflowTask,
} from '../../types';
import { allowedOps } from '../dataScope';
import { formatSystemValue } from '../fieldDisplay';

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

function l4(): LedgerFunction {
  return must(getState().ledgers.find((item) => item.id === 'L4'));
}

function recordOf(id: string): LedgerRecord {
  return must(getState().records.find((item) => item.id === id));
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

function baseQuery() {
  return {
    ledgerId: 'L4',
    terminal: 'web' as const,
    category: 'all',
    filters: {},
    sort: { refKey: 'sys:updateTime', order: 'desc' as const },
    page: 1,
    pageSize: 50,
  };
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('allowedOps 流程三项', () => {
  it('L4 启用流程且按钮已授权：返回提交、审批、审批记录', () => {
    expect(allowedOps(getState(), l4(), 'web')).toEqual([
      'add',
      'batchEdit',
      'view',
      'edit',
      'delete',
      'submit',
      'approve',
      'approvalRecord',
    ]);
  });

  it('撤销按钮授权后流程项不再返回；关闭流程后也不返回', () => {
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-config');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => key !== 'ledger:LDG0004:submit',
        );
      }
    });
    expect(allowedOps(getState(), l4(), 'web')).not.toContain('submit');
    expect(allowedOps(getState(), l4(), 'web')).toContain('approve');

    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (version) {
        version.snapshot.menu.involveApproval = false;
      }
    });
    const ops = allowedOps(getState(), l4(), 'web');
    expect(ops).not.toContain('submit');
    expect(ops).not.toContain('approve');
    expect(ops).not.toContain('approvalRecord');
  });

  it('未启用流程的 L1 不返回流程三项', () => {
    const l1 = must(getState().ledgers.find((item) => item.id === 'L1'));
    const ops = allowedOps(getState(), l1, 'web');
    expect(ops).not.toContain('submit');
    expect(ops).not.toContain('approve');
    expect(ops).not.toContain('approvalRecord');
  });
});

describe('fieldDisplay 三个流程系统字段', () => {
  function ctx(currentVersion = 1) {
    const state = getState();
    return {
      users: state.platform.users,
      depts: state.platform.depts,
      currentVersion,
    };
  }

  it('状态显示中文标签；节点名与办理人显示姓名，多人用「、」，空值显示「—」', () => {
    expect(formatSystemValue('status', recordOf('10026'), ctx())).toBe('草稿');
    expect(formatSystemValue('status', recordOf('10027'), ctx())).toBe(
      '审批中',
    );
    expect(formatSystemValue('status', recordOf('10029'), ctx())).toBe(
      '已退回',
    );
    expect(formatSystemValue('status', recordOf('10031'), ctx())).toBe(
      '已撤回',
    );
    expect(formatSystemValue('status', recordOf('10030'), ctx())).toBe(
      '已通过',
    );
    const terminated = deepClone(recordOf('10030'));
    terminated.sys.status = 'termination';
    expect(formatSystemValue('status', terminated, ctx())).toBe('已终止');

    expect(formatSystemValue('taskNodeName', recordOf('10027'), ctx())).toBe(
      '部门负责人审批',
    );
    expect(formatSystemValue('taskNodeName', recordOf('10030'), ctx())).toBe(
      '—',
    );
    expect(formatSystemValue('taskAssignee', recordOf('10027'), ctx())).toBe(
      '孙七',
    );
    expect(formatSystemValue('taskAssignee', recordOf('10030'), ctx())).toBe(
      '—',
    );

    const multi = deepClone(recordOf('10027'));
    multi.sys.taskAssignee = ['u-sunqi', 'u-lisi'];
    expect(formatSystemValue('taskAssignee', multi, ctx())).toBe('孙七、李四');

    const unknown = deepClone(recordOf('10027'));
    unknown.sys.taskAssignee = ['u-ghost'];
    expect(formatSystemValue('taskAssignee', unknown, ctx())).toBe('—');

    expect(formatSystemValue('status', null, ctx())).toBe('—');
    expect(formatSystemValue('taskNodeName', null, ctx())).toBe('—');
    expect(formatSystemValue('taskAssignee', null, ctx())).toBe('—');
  });
});

describe('recordQuery 三个系统字段筛选', () => {
  it('状态按枚举精确命中', async () => {
    const waiting = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: { 'sys:status': { kind: 'options', ids: ['waiting'] } },
    });
    expect(waiting.total).toBe(2);
    expect(waiting.rows.map((row) => row.id).sort()).toEqual([
      '10027',
      '10028',
    ]);

    const finish = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: { 'sys:status': { kind: 'options', ids: ['finish'] } },
    });
    expect(finish.rows.map((row) => row.id)).toEqual(['10030']);

    const exact = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: { 'sys:status': { kind: 'exact', value: 'back' } },
    });
    expect(exact.rows.map((row) => row.id)).toEqual(['10029']);
  });

  it('当前任务节点名称按文本包含匹配（清理首尾空白）', async () => {
    const equip = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: {
        'sys:taskNodeName': { kind: 'text', keyword: ' 设备部 ' },
      },
    });
    expect(equip.total).toBe(1);
    expect(equip.rows[0]?.id).toBe('10028');
  });

  it('当前任务节点办理人任一命中；空值记录不匹配', async () => {
    const sunqi = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: {
        'sys:taskAssignee': { kind: 'options', ids: ['u-sunqi'] },
      },
    });
    expect(sunqi.rows.map((row) => row.id)).toEqual(['10027']);

    const both = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: {
        'sys:taskAssignee': {
          kind: 'options',
          ids: ['u-sunqi', 'u-lisi'],
        },
      },
    });
    expect(both.total).toBe(2);

    // 未启用流程的 L1 记录流程字段为空，填条件无匹配。
    const l1 = await ledgerService.queryRecords({
      ...baseQuery(),
      ledgerId: 'L1',
      filters: { 'sys:status': { kind: 'options', ids: ['waiting'] } },
    });
    expect(l1.total).toBe(0);
  });

  it('筛选值与三个系统字段组合时同时满足', async () => {
    const page = await ledgerService.queryRecords({
      ...baseQuery(),
      filters: {
        'sys:status': { kind: 'options', ids: ['waiting'] },
        'sys:taskNodeName': { kind: 'text', keyword: '设备部' },
        'sys:taskAssignee': { kind: 'options', ids: ['u-lisi'] },
      },
    });
    expect(page.total).toBe(1);
    expect(page.rows[0]?.id).toBe('10028');
  });
});

describe('todoOnly 与 getCategoryCounts', () => {
  it('todoOnly 只返回当前用户有待办任务的记录', async () => {
    switchUser('u-sunqi');
    const sunqi = await ledgerService.queryRecords({
      ...baseQuery(),
      todoOnly: true,
    });
    expect(sunqi.total).toBe(1);
    expect(sunqi.rows[0]?.id).toBe('10027');

    switchUser('u-lisi');
    const lisi = await ledgerService.queryRecords({
      ...baseQuery(),
      todoOnly: true,
    });
    expect(lisi.total).toBe(1);
    expect(lisi.rows[0]?.id).toBe('10028');

    switchUser('u-zhangsan');
    const zhangsan = await ledgerService.queryRecords({
      ...baseQuery(),
      todoOnly: true,
    });
    expect(zhangsan.total).toBe(0);
  });

  it('todoOnly 可与系统字段条件组合', async () => {
    switchUser('u-sunqi');
    const combined = await ledgerService.queryRecords({
      ...baseQuery(),
      todoOnly: true,
      filters: {
        'sys:status': { kind: 'options', ids: ['finish'] },
      },
    });
    expect(combined.total).toBe(0);

    const matched = await ledgerService.queryRecords({
      ...baseQuery(),
      todoOnly: true,
      filters: {
        'sys:taskNodeName': { kind: 'text', keyword: '部门' },
      },
    });
    expect(matched.total).toBe(1);
    expect(matched.rows[0]?.id).toBe('10027');
  });

  it('getCategoryCounts 不受 todoOnly 影响', async () => {
    switchUser('u-sunqi');
    const counts = await ledgerService.getCategoryCounts({
      ledgerId: 'L4',
      terminal: 'web',
      todoOnly: true,
    });
    expect(counts).toEqual([
      { key: 'all', count: 6 },
      { key: 'uncategorized', count: 6 },
    ]);
  });

  it('listTodo 按任务创建时间倒序', async () => {
    updateState((draft) => {
      const extraInstance: WorkflowInstance = {
        id: 'wfi-extra',
        ledgerId: 'L4',
        recordId: '10026',
        definitionVersion: 1,
        status: 'running',
        currentNodeId: 'wf-l4-dept',
        startedBy: 'u-zhangsan',
        startedAt: '2026-01-01 08:00:00',
        endedAt: null,
        selectedAssignees: {},
      };
      const extraTask: WorkflowTask = {
        id: 'wft-extra',
        instanceId: 'wfi-extra',
        nodeId: 'wf-l4-dept',
        nodeName: '部门负责人审批',
        status: 'pending',
        assigneeIds: ['u-sunqi'],
        mode: 'any',
        ratio: null,
        approvedByIds: [],
        createdAt: '2026-01-01 08:00:00',
        completedAt: null,
      };
      draft.workflowInstances.push(extraInstance);
      draft.workflowTasks.push(extraTask);
    });
    switchUser('u-sunqi');
    const todo = await ledgerService.listTodo({
      ledgerId: 'L4',
      terminal: 'web',
    });
    expect(todo.map((item) => item.recordId)).toEqual(['10027', '10026']);
  });
});

describe('saveRecord / deleteRecord / batchUpdateRecords 流程状态拦截', () => {
  it('启用流程新增记录状态为 draft；未启用流程为 null', async () => {
    const l4Record = await ledgerService.saveRecord({
      ledgerId: 'L4',
      values: {
        'fld-l4-device': '2号空压机',
        [LEVEL]: levelValue('general'),
        'fld-l4-plan-date': '2026-12-25',
        'fld-l4-content': '检查油位',
        [REMARK]: null,
      },
      terminal: 'web',
    });
    expect(l4Record.sys.status).toBe('draft');

    const l1Record = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: { 'fld-l1-name': '新增巡检点' },
      terminal: 'web',
    });
    expect(l1Record.sys.status).toBeNull();
  });

  it('审批中编辑、删除被拒，提示先撤回', async () => {
    const before = deepClone(recordOf('10027'));
    const editError = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L4',
        recordId: '10027',
        baseRev: before.rev,
        values: { 'fld-l4-content': '尝试修改' },
        terminal: 'web',
      }),
    );
    expect(editError.code).toBe('FORBIDDEN');
    expect(editError.message).toBe('记录正在审批中，请先撤回');

    const deleteError = await capture(
      ledgerService.deleteRecord('L4', '10027'),
    );
    expect(deleteError.code).toBe('FORBIDDEN');
    expect(deleteError.message).toBe('记录正在审批中，请先撤回');
    expect(recordOf('10027')).toEqual(before);
  });

  it('已通过、已终止记录编辑与删除被拒', async () => {
    const finishBefore = deepClone(recordOf('10030'));
    const finishEdit = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L4',
        recordId: '10030',
        baseRev: finishBefore.rev,
        values: { [REMARK]: '尝试修改' },
        terminal: 'web',
      }),
    );
    expect(finishEdit.code).toBe('FORBIDDEN');
    expect(finishEdit.message).toBe('记录已办结，不能修改');
    const finishDelete = await capture(
      ledgerService.deleteRecord('L4', '10030'),
    );
    expect(finishDelete.code).toBe('FORBIDDEN');
    expect(finishDelete.message).toBe('记录已办结，不能修改');

    updateState((draft) => {
      const record = draft.records.find((item) => item.id === '10029');
      if (record) {
        record.sys.status = 'termination';
      }
    });
    const terminatedEdit = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L4',
        recordId: '10029',
        baseRev: recordOf('10029').rev,
        values: { [REMARK]: '尝试修改' },
        terminal: 'web',
      }),
    );
    expect(terminatedEdit.code).toBe('FORBIDDEN');
    expect(terminatedEdit.message).toBe('记录已办结，不能修改');
    const terminatedDelete = await capture(
      ledgerService.deleteRecord('L4', '10029'),
    );
    expect(terminatedDelete.code).toBe('FORBIDDEN');
    expect(terminatedDelete.message).toBe('记录已办结，不能修改');
  });

  it('草稿、已退回、已撤回记录仍可普通编辑', async () => {
    const draft = await ledgerService.saveRecord({
      ledgerId: 'L4',
      recordId: '10026',
      baseRev: recordOf('10026').rev,
      values: l4EditValues(recordOf('10026'), {
        [CONTENT]: '草稿修改',
      }),
      terminal: 'web',
    });
    expect(draft.sys.status).toBe('draft');
    expect(draft.values[CONTENT]).toBe('草稿修改');

    const back = await ledgerService.saveRecord({
      ledgerId: 'L4',
      recordId: '10029',
      baseRev: recordOf('10029').rev,
      values: l4EditValues(recordOf('10029'), {
        [CONTENT]: '退回修改',
      }),
      terminal: 'web',
    });
    expect(back.sys.status).toBe('back');

    const cancel = await ledgerService.saveRecord({
      ledgerId: 'L4',
      recordId: '10031',
      baseRev: recordOf('10031').rev,
      values: l4EditValues(recordOf('10031'), {
        [CONTENT]: '撤回修改',
      }),
      terminal: 'web',
    });
    expect(cancel.sys.status).toBe('cancel');
  });

  it('批量修改：审批中、已通过、已终止记录逐条失败，原因同上', async () => {
    updateState((draft) => {
      const record = draft.records.find((item) => item.id === '10029');
      if (record) {
        record.sys.status = 'termination';
      }
    });
    const beforeWaiting = deepClone(recordOf('10027'));
    const beforeFinish = deepClone(recordOf('10030'));
    const beforeDraft = deepClone(recordOf('10026'));

    const results = await ledgerService.batchUpdateRecords({
      ledgerId: 'L4',
      terminal: 'web',
      recordIds: ['10027', '10030', '10026', '10029'],
      values: { [LEVEL]: levelValue('major') },
    });
    expect(results).toEqual([
      {
        targetId: '10027',
        ok: false,
        message: '记录正在审批中，请先撤回',
      },
      { targetId: '10030', ok: false, message: '记录已办结，不能修改' },
      { targetId: '10026', ok: true },
      { targetId: '10029', ok: false, message: '记录已办结，不能修改' },
    ]);
    expect(recordOf('10027')).toEqual(beforeWaiting);
    expect(recordOf('10030')).toEqual(beforeFinish);
    expect(recordOf('10026').values[LEVEL]).toEqual(levelValue('major'));
    expect(recordOf('10026').rev).toBe(beforeDraft.rev + 1);
  });
});
