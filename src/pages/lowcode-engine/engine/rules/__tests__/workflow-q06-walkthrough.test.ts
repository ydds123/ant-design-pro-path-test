import { message } from 'antd';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState } from '../../store';
import type {
  ConfigSnapshot,
  LedgerFunction,
  WorkflowInstance,
} from '../../types';
import { deleteCustomField, publishedFieldIdsOf } from '../canvasOps';
import { validateWorkflowForSave } from '../draftValidation.workflow';
import { pendingDeleteImpacts } from '../publishPreview';

function ledgerOf(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`台账缺失：${id}`);
  }
  return ledger;
}

function currentSnapshotOf(ledger: LedgerFunction): ConfigSnapshot {
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error('正式版本缺失');
  }
  return version.snapshot;
}

describe('Q06 走查：已发布字段删除与流程引用', () => {
  beforeEach(() => {
    jest.spyOn(message, 'info').mockReturnValue({} as never);
    __resetStoreForTest();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('有记录值的已发布字段删除走待删除，发布影响清单含「流程」且裁剪维度为 none', async () => {
    const ledger = ledgerOf('L4');
    const snapshot = currentSnapshotOf(ledger);
    const publishedFieldIds = publishedFieldIdsOf(ledger);
    // L4 种子里的「创建部门」被部门负责人审批的部门维度引用。
    expect(publishedFieldIds).toContain('fld-l4-create-dept');

    // UX1 1.5-4 保留两条删除路径：有记录值字段二次确认后置待删除并发布；无记录值直接移除。
    const mutated = deleteCustomField(snapshot.form, 'fld-l4-create-dept', [
      'fld-l4-create-dept',
    ]);
    expect(mutated.fields['fld-l4-create-dept']?.pendingDelete).toBe(true);
    const draft: ConfigSnapshot = { ...snapshot, form: mutated };
    expect(validateWorkflowForSave(draft)).toEqual([]);
    expect(pendingDeleteImpacts(draft, 'fld-l4-create-dept')).toContain('流程');

    const saved = await ledgerService.saveDraft({
      ledgerId: 'L4',
      snapshot: draft,
      baseDraftRev: ledger.draftRev,
    });
    const preview = await ledgerService.preparePublish('L4');
    expect(
      preview.pendingDeleteFields.find(
        (item) => item.fieldId === 'fld-l4-create-dept',
      )?.impacts,
    ).toContain('流程');
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: saved.ledger.draftRev,
      note: 'Q06 删除被流程引用的字段',
    });
    expect(published.version).toBe(ledger.currentVersion + 1);
    const latest = ledgerOf('L4');
    const latestSnapshot = currentSnapshotOf(latest);
    const deptNode = latestSnapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    );
    expect(
      deptNode && deptNode.kind === 'approval' ? deptNode.assignee.depts : null,
    ).toEqual({ source: 'none' });
    expect(latestSnapshot.form.fields['fld-l4-create-dept']).toBeUndefined();
  });

  it('删除从未发布的字段仍彻底删除；publishedFieldIdsOf 对未发布台账返回空数组', () => {
    const form = currentSnapshotOf(ledgerOf('L4')).form;
    const fresh = deleteCustomField(form, 'fld-l4-remark', []);
    expect(fresh.fields['fld-l4-remark']).toBeUndefined();
    expect(publishedFieldIdsOf(null)).toEqual([]);
    expect(
      publishedFieldIdsOf({
        currentVersion: 0,
        versions: [],
      } as Pick<LedgerFunction, 'currentVersion' | 'versions'>),
    ).toEqual([]);
  });

  it('发布删除被引用字段后，已启动的在途实例仍按原版本审批完成', async () => {
    // 模拟在途实例：10028 已在部门负责人审批（启动版本 V1）。
    const before = getState();
    const running = before.workflowInstances.find(
      (item) => item.id === 'wfi-l4-01',
    );
    expect(running?.status).toBe('running');

    const ledger = ledgerOf('L4');
    const snapshot = currentSnapshotOf(ledger);
    const draft: ConfigSnapshot = {
      ...snapshot,
      form: deleteCustomField(
        snapshot.form,
        'fld-l4-create-dept',
        publishedFieldIdsOf(ledger),
      ),
    };
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L4',
      snapshot: draft,
      baseDraftRev: ledger.draftRev,
    });
    await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: saved.ledger.draftRev,
      note: 'Q06 字段删除后审批在途实例',
    });

    await ledgerService.demoSwitchUser('u-sunqi');
    const form = await ledgerService.getApprovalForm('wft-l4-01-dept');
    expect(form.node.id).toBe('wf-l4-dept');
    expect(form.form.fields['fld-l4-create-dept']).toBeDefined();
    const record = await ledgerService.getRecord('L4', '10028');
    await ledgerService.approveTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      baseRev: record.rev,
      values: {},
      comment: '同意。',
      attachments: [],
      ccUserIds: [],
      signatures: [],
    });
    const after = getState();
    const recordAfter = after.records.find((item) => item.id === '10028');
    expect(recordAfter?.sys.status).toBe('oi-wf-approved');
    const instance = after.workflowInstances.find(
      (item): item is WorkflowInstance => item.id === 'wfi-l4-01',
    );
    expect(instance?.status).toBe('approved');
  });

  it('字段删除保存校验：待删除字段仍被流程引用时不拦截保存', () => {
    const ledger = ledgerOf('L4');
    const snapshot = currentSnapshotOf(ledger);
    const draft: ConfigSnapshot = {
      ...snapshot,
      form: deleteCustomField(
        snapshot.form,
        'fld-l4-create-dept',
        publishedFieldIdsOf(ledger),
      ),
    };
    expect(validateWorkflowForSave(draft)).toEqual([]);
  });
});

describe('Q06 走查：权限、创建人与只读角色', () => {
  beforeEach(() => {
    jest.spyOn(message, 'info').mockReturnValue({} as never);
    __resetStoreForTest();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('撤销模式角色 Web 端审批记录权限后：非参与人 Web 直接调用 FORBIDDEN、APP 正常、Web 行无「进度」', async () => {
    await ledgerService.demoSwitchUser('u-zhaoliu');
    const role = getState().platform.roles.find(
      (item) => item.id === 'r-biz-all',
    );
    expect(role).toBeDefined();
    if (!role) {
      return;
    }
    const nextPerms = role.buttonPermKeys.filter(
      (key) => key !== 'ledger:LDG0004:approvalRecord',
    );
    expect(nextPerms).toContain('ledger:LDG0004:app:approvalRecord');
    await ledgerService.updateRole({
      roleId: 'r-biz-all',
      menuIds: role.menuIds,
      buttonPermKeys: nextPerms,
      dataScope: role.dataScope,
      consolePerms: role.consolePerms,
    });

    await ledgerService.demoSwitchUser('u-lisi');
    // 10028 的参与人只有张三（发起人）与孙七（待办办理人），李四是非参与人。
    await expect(
      ledgerService.getWorkflowDetail('L4', '10028', 'web'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权查看该记录的审批记录',
    });
    const appDetail = await ledgerService.getWorkflowDetail(
      'L4',
      '10028',
      'app',
    );
    expect(appDetail.instance?.id).toBe('wfi-l4-01');

    const webAll = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const webRow = webAll.rows.find((row) => row.recordId === '10028');
    expect(webRow?.ops).not.toContain('progress');
    expect(webRow?.ops).toContain('view');
    const appAll = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'app',
      page: 1,
      pageSize: 50,
    });
    const appRow = appAll.rows.find((row) => row.recordId === '10028');
    expect(appRow?.ops).toContain('progress');

    // v2.1 流程参与人仍可只读查看进度（10033 李四是审批参与人）。
    const participantRow = webAll.rows.find((row) => row.recordId === '10033');
    expect(participantRow?.ops).toContain('progress');
    const participantDetail = await ledgerService.getWorkflowDetail(
      'L4',
      '10033',
      'web',
    );
    expect(participantDetail.instance?.id).toBe('wfi-l4-06');
  });

  it('非创建人不能提交（界面 ops 无「提交」，直接调用返回 FORBIDDEN），创建人可见提交', async () => {
    const before = await ledgerService.listWorkflowDocs({
      tab: 'draft',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const creatorRow = before.rows.find((row) => row.recordId === '10037');
    expect(creatorRow?.ops).toContain('submit');

    await ledgerService.demoSwitchUser('u-lisi');
    const after = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const nonCreatorRow = after.rows.find((row) => row.recordId === '10037');
    expect(nonCreatorRow).toBeDefined();
    expect(nonCreatorRow?.ops).not.toContain('submit');
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10037',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '只有创建人可以提交该记录',
    });
  });

  it('只读角色可在 L5 查看记录，并在流程审批「全部」页签查看参与记录', async () => {
    await ledgerService.demoSwitchUser('u-wangwu');
    const meta = await ledgerService.getRuntimeMeta('LDG0005', 'web');
    expect(meta.allowedOps).toContain('view');
    const records = await ledgerService.queryRecords({
      ledgerId: meta.ledger.id,
      terminal: 'web',
      category: 'all',
      filters: {},
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      page: 1,
      pageSize: 50,
    });
    expect(records.total).toBeGreaterThan(0);

    const all = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(all.rows.map((row) => row.recordId).sort()).toEqual([
      '10030',
      '10032',
      '10035',
    ]);
    for (const row of all.rows) {
      expect(row.ops).toContain('view');
      expect(row.ops).toContain('progress');
    }
  });

  it('失败注入超时：集中页查询返回 TIMEOUT 且不改动数据', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'q06-timeout',
        op: 'listWorkflowDocs',
        mode: 'timeout',
        message: '查询超时测试',
        once: true,
      },
    ]);
    const before = getState().records.length;
    await expect(
      ledgerService.listWorkflowDocs({
        tab: 'all',
        terminal: 'web',
        page: 1,
        pageSize: 10,
      }),
    ).rejects.toMatchObject({ code: 'TIMEOUT', message: '查询超时测试' });
    expect(getState().records.length).toBe(before);
    expect(getState().demo.faults).toHaveLength(0);
    // 规则已消耗，再次查询恢复正常。
    const page = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 10,
    });
    expect(page.total).toBeGreaterThan(0);
  });

  it('openToAll 任务所有人在我的待办可见，转办后仅目标用户可见', async () => {
    // 种子 10029 的部门维度交集为空（openToAll）。
    await ledgerService.demoSwitchUser('u-sunqi');
    const beforeTodo = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    const openRow = beforeTodo.rows.find((row) => row.recordId === '10029');
    expect(openRow).toBeDefined();
    expect(openRow?.ops).toContain('approve');
    const taskId = openRow?.taskId;
    expect(taskId).toBeTruthy();
    if (!taskId) {
      return;
    }
    await ledgerService.transferTask({
      taskId,
      terminal: 'web',
      targetUserId: 'u-wangwu',
      comment: '转给王五',
    });
    const afterSunqi = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(afterSunqi.rows.some((row) => row.recordId === '10029')).toBe(false);
    await ledgerService.demoSwitchUser('u-wangwu');
    const afterWangwu = await ledgerService.listWorkflowDocs({
      tab: 'todo',
      terminal: 'web',
      page: 1,
      pageSize: 50,
    });
    expect(afterWangwu.rows.some((row) => row.recordId === '10029')).toBe(true);
  });
});
