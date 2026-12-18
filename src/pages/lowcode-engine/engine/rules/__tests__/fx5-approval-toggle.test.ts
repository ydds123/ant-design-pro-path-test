import { deepClone } from '../../clone';
import { SERVICE_OPS } from '../../constants';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { ConfigSnapshot, LedgerFunction } from '../../types';
import { allowedOps } from '../dataScope';
import { validateForPublish } from '../publishValidation';

function getLedger(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`台账 ${id} 不存在`);
  }
  return ledger;
}

function formalSnapshot(id: string): ConfigSnapshot {
  const ledger = getLedger(id);
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error(`台账 ${id} 没有正式版本`);
  }
  return deepClone(version.snapshot);
}

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('「是否涉及审批」与 FX6 并入条目（契约 v2.0）', () => {
  it('种子 L4 涉及审批为真，其他台账为假；流程配置不再有旧 enabled 字段', () => {
    for (const ledger of getState().ledgers) {
      for (const version of ledger.versions) {
        const workflow = version.snapshot.workflow;
        expect('enabled' in workflow).toBe(false);
        if (ledger.id === 'L4') {
          expect(version.snapshot.menu.involveApproval).toBe(true);
        } else {
          expect(version.snapshot.menu.involveApproval).toBe(false);
        }
      }
    }
  });

  it('有审批中/已驳回记录时关闭审批被拦截，问题定位到菜单配置', async () => {
    const snapshot = formalSnapshot('L4');
    snapshot.menu.involveApproval = false;
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      if (ledger) {
        ledger.draft = snapshot;
        ledger.draftRev += 1;
      }
    });
    const draftRev = getLedger('L4').draftRev;
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L4',
        baseDraftRev: draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      expect.objectContaining({
        tab: 'menu',
        target: 'involveApproval',
        message: '还有 7 条记录在审批中或已退回，请处理完成后再关闭审批',
      }),
    ]);
  });

  it('不涉及审批的台账发布不做流程校验', async () => {
    const snapshot = formalSnapshot('L1');
    snapshot.menu.involveApproval = true;
    // L1 无流程节点；开启审批后发布应被流程校验拦截
    const l1 = getLedger('L1');
    const ledger: LedgerFunction = {
      ...deepClone(l1),
      draft: snapshot,
    };
    const state = getState();
    const issues = validateForPublish({
      ledger,
      snapshot,
      published: formalSnapshot('L1'),
      records: state.records.filter((record) => record.ledgerId === 'L1'),
      menus: state.platform.menus,
      ledgers: state.ledgers,
      icons: state.platform.icons,
      optionSources: state.platform.optionSources,
      posts: state.platform.posts,
      selectCtx: {
        optionSources: state.platform.optionSources,
        businessData: state.platform.businessData,
        users: state.platform.users,
        depts: state.platform.depts,
        roles: state.platform.roles,
      },
    });
    expect(issues.some((issue) => issue.tab === 'workflow')).toBe(true);
  });

  it('记录状态为 null（否→是）时仍可提交进入审批', async () => {
    updateState((draft) => {
      const record = draft.records.find((item) => item.id === '10026');
      if (record) {
        record.sys.status = null;
      }
    });
    const saved = await ledgerService.submitRecord({
      ledgerId: 'L4',
      recordId: '10026',
      terminal: 'web',
    });
    expect(saved.sys.status).toBe('oi-wf-pending');
    expect(saved.sys.taskNodeName).toBe('部门负责人审批');
  });

  it('L5 只读角色获得隐患治理两端查看权限与菜单（FX6）', async () => {
    await ledgerService.demoSwitchUser('u-wangwu');
    const webMenus = await ledgerService.listVisibleMenus('web');
    const appMenus = await ledgerService.listVisibleMenus('app');
    expect(webMenus.some((menu) => menu.id === 'w-hazard-manage')).toBe(true);
    expect(appMenus.some((menu) => menu.id === 'a-hazard-manage')).toBe(true);

    const webMeta = await ledgerService.getRuntimeMeta('LDG0005', 'web');
    const appMeta = await ledgerService.getRuntimeMeta('LDG0005', 'app');
    expect(webMeta.allowedOps).toContain('view');
    expect(webMeta.allowedOps).not.toContain('edit');
    expect(appMeta.allowedOps).toContain('view');
    expect(appMeta.allowedOps).not.toContain('delete');
  });

  it('演示面板失败注入操作包含 v2.0 新流程方法标签', () => {
    expect(SERVICE_OPS.listWorkflowDocs).toBe('读取流程审批列表');
    expect(SERVICE_OPS.listWorkflowDocFilters).toBe('读取流程审批筛选项');
    expect(SERVICE_OPS.listNodeCandidates).toBe('读取可参与审批人员');
    expect(SERVICE_OPS.saveTaskDraft).toBe('暂存审批表单');
    expect(SERVICE_OPS.transferTask).toBe('转办');
    expect('listTodo' in SERVICE_OPS).toBe(false);
  });

  it('allowedOps 在关闭审批后不返回流程三项', () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (version) {
        version.snapshot.menu.involveApproval = false;
      }
    });
    expect(allowedOps(getState(), getLedger('L4'), 'web')).not.toEqual(
      expect.arrayContaining(['submit', 'approve', 'approvalRecord']),
    );
  });
});
