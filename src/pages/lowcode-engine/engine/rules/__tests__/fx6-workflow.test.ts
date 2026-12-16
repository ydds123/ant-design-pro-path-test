import { ensureDemoBundles } from '../../migrations';
import { createSeedState } from '../../seed';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { Role } from '../../types';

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

beforeEach(() => {
  __resetStoreForTest();
});

describe('FX6 验收 1：getWorkflowDetail 按传入端判断审批记录权限', () => {
  it('只有 APP 端有审批记录权限时，web 返回 FORBIDDEN、app 成功', async () => {
    switchUser('u-lisi');
    updateState((draft) => {
      const role = must(
        draft.platform.roles.find((item) => item.id === 'r-biz-all') as
          | Role
          | undefined,
      );
      role.buttonPermKeys = role.buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0004:approvalRecord',
      );
    });
    const webMeta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    const appMeta = await ledgerService.getRuntimeMeta('LDG0004', 'app');
    expect(webMeta.allowedOps).not.toContain('approvalRecord');
    expect(appMeta.allowedOps).toContain('approvalRecord');

    const webDenied = await capture(
      ledgerService.getWorkflowDetail('L4', '10028', 'web'),
    );
    expect(webDenied.code).toBe('FORBIDDEN');
    expect(webDenied.message).toBe('当前无权查看该记录的审批记录');

    const appDetail = await ledgerService.getWorkflowDetail(
      'L4',
      '10028',
      'app',
    );
    expect(appDetail.instances.length).toBeGreaterThan(0);
  });

  it('超出数据范围时两端都返回 FORBIDDEN', async () => {
    switchUser('u-lisi');
    updateState((draft) => {
      const role = must(
        draft.platform.roles.find((item) => item.id === 'r-biz-all') as
          | Role
          | undefined,
      );
      role.dataScope = 'self';
      role.buttonPermKeys = role.buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0004:approvalRecord',
      );
    });
    const initialAppMeta = await ledgerService.getRuntimeMeta('LDG0004', 'app');
    expect(initialAppMeta.allowedOps).toContain('approvalRecord');

    const record = must(getState().records.find((item) => item.id === '10028'));
    expect(record.sys.createBy).not.toBe('u-lisi');

    for (const terminal of ['web', 'app'] as const) {
      const denied = await capture(
        ledgerService.getWorkflowDetail('L4', '10028', terminal),
      );
      expect(denied.code).toBe('FORBIDDEN');
      expect(denied.message).toBe('当前无权查看该记录的审批记录');
    }
  });
});

describe('FX6 验收 2：只有创建人能提交', () => {
  it('非创建人调用 submitRecord 返回 FORBIDDEN 和指定文案', async () => {
    switchUser('u-lisi');
    const error = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('只有创建人可以提交该记录');

    // 退回后的重新提交也按创建人规则。
    const backError = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10029',
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(backError.code).toBe('FORBIDDEN');
    expect(backError.message).toBe('只有创建人可以提交该记录');
    expect(
      must(getState().records.find((item) => item.id === '10026')).sys.status,
    ).toBe('draft');
  });

  it('创建人可以提交草稿记录', async () => {
    switchUser('u-zhangsan');
    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskNodeName).toBe('部门负责人审批');
    expect(submitted.sys.taskAssignee).toEqual(['u-sunqi']);
  });
});

describe('FX6 验收 4：种子里只读角色能打开 L5 两端的列表', () => {
  it('业务用户（本部门只读）拥有 L5 两端查看权限与菜单，可打开两端列表', async () => {
    const seed = createSeedState();
    const role = must(
      seed.platform.roles.find((item) => item.id === 'r-biz-dept'),
    );
    expect(role.menuIds).toEqual(
      expect.arrayContaining(['w-hazard-manage', 'a-hazard-manage']),
    );
    expect(role.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0005:view',
        'ledger:LDG0005:app:view',
      ]),
    );

    switchUser('u-wangwu');
    const webMeta = await ledgerService.getRuntimeMeta('LDG0005', 'web');
    expect(webMeta.ledger.id).toBe('L5');
    expect(webMeta.allowedOps).toContain('view');
    expect(webMeta.allowedOps).not.toContain('edit');
    expect(webMeta.allowedOps).not.toContain('delete');

    const appMeta = await ledgerService.getRuntimeMeta('LDG0005', 'app');
    expect(appMeta.ledger.id).toBe('L5');
    expect(appMeta.allowedOps).toContain('view');
    expect(appMeta.allowedOps).not.toContain('edit');

    const page = await ledgerService.queryRecords({
      ledgerId: 'L5',
      terminal: 'web',
      category: 'all',
      filters: {},
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      page: 1,
      pageSize: 10,
    });
    expect(Array.isArray(page.rows)).toBe(true);
  });

  it('ensureDemoBundles 补入隐患治理包时同步只读角色的 L5 授权', () => {
    const state = createSeedState();
    const l5 = must(state.ledgers.find((item) => item.id === 'L5'));
    const l5MenuIds = new Set(
      state.platform.menus
        .filter(
          (menu) =>
            menu.ledgerId === l5.id ||
            menu.permKey?.startsWith('ledger:LDG0005:') === true,
        )
        .map((menu) => menu.id),
    );
    const l5RecordIds = new Set(
      state.records
        .filter((record) => record.ledgerId === l5.id)
        .map((record) => record.id),
    );
    state.ledgers = state.ledgers.filter((item) => item.id !== l5.id);
    state.platform.menus = state.platform.menus.filter(
      (menu) =>
        menu.ledgerId !== l5.id && !menu.permKey?.startsWith('ledger:LDG0005:'),
    );
    state.records = state.records.filter((record) => record.ledgerId !== l5.id);
    state.detailRows = state.detailRows.filter(
      (row) => !l5RecordIds.has(row.recordId),
    );
    const role = must(
      state.platform.roles.find((item) => item.id === 'r-biz-dept'),
    );
    role.menuIds = role.menuIds.filter((id) => !l5MenuIds.has(id));
    role.buttonPermKeys = role.buttonPermKeys.filter(
      (key) => !key.startsWith('ledger:LDG0005:'),
    );
    for (const item of state.platform.roles) {
      if (item.id === 'r-biz-dept') {
        continue;
      }
      item.menuIds = item.menuIds.filter((id) => !l5MenuIds.has(id));
      item.buttonPermKeys = item.buttonPermKeys.filter(
        (key) => !key.startsWith('ledger:LDG0005:'),
      );
    }
    expect(role.menuIds).not.toContain('w-hazard-manage');
    expect(role.buttonPermKeys).not.toContain('ledger:LDG0005:view');

    ensureDemoBundles(state);

    const restored = must(
      state.platform.roles.find((item) => item.id === 'r-biz-dept'),
    );
    expect(restored.menuIds).toEqual(
      expect.arrayContaining(['w-hazard-manage', 'a-hazard-manage']),
    );
    expect(restored.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0005:view',
        'ledger:LDG0005:app:view',
      ]),
    );
  });
});
