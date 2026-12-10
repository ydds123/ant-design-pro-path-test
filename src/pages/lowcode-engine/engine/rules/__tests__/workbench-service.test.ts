import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState } from '../../store';
import type { ConfigSnapshot, LedgerFunction } from '../../types';
import { createEmptySnapshot } from '../draftDefaults';

function getLedger(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`种子台账 ${id} 不存在`);
  }
  return ledger;
}

function snapshotWith(
  webParentId: string | null,
  mutate?: (snapshot: ConfigSnapshot) => void,
): ConfigSnapshot {
  const snapshot = createEmptySnapshot(webParentId);
  mutate?.(snapshot);
  return snapshot;
}

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    return error as ServiceError;
  }
  throw new Error('应当抛出 ServiceError');
}

describe('工作台 service（PRD 2.3、3.2）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('6.1 新增模式打开工作台：ledger 为 null、draftRev 0、带入 webParentId', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'create',
      webParentId: 'w-permit',
    });
    expect(data.ledger).toBeNull();
    expect(data.draftRev).toBe(0);
    expect(data.snapshot.menu.webParentId).toBe('w-permit');
    expect(getState().ledgers).toHaveLength(3);
  });

  it('6.2 编辑已发布且无草稿的 L1：snapshot 为当前正式版（V2）', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const version2 = getLedger('L1').versions.find(
      (version) => version.version === 2,
    );
    expect(data.snapshot).toEqual(version2?.snapshot);
    expect(data.draftRev).toBe(6);
  });

  it('6.3 编辑有草稿的 L2：snapshot 为草稿，draftRev 3', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L2',
    });
    expect(data.snapshot).toEqual(getLedger('L2').draft);
    expect(data.draftRev).toBe(3);
  });

  it('6.4 新增未选 Web 上级：VALIDATION，仅一条 webParentId，台账数量不变', async () => {
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith(null),
        baseDraftRev: 0,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.message).toBe('请选择 Web 上级菜单后再保存草稿。');
    expect(error.issues).toEqual([
      {
        tab: 'menu',
        target: 'webParentId',
        message: '请选择 Web 上级菜单后再保存草稿。',
      },
    ]);
    expect(getState().ledgers).toHaveLength(3);
  });

  it('6.5 新增勾选 APP 且两端上级都未选：两条 issue', async () => {
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith(null, (snapshot) => {
          snapshot.menu.supportApp = true;
        }),
        baseDraftRev: 0,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues.map((issue) => issue.target)).toEqual([
      'webParentId',
      'appParentId',
    ]);
    expect(error.issues[1].message).toBe(
      '已启用 APP，请选择 APP 上级菜单后再保存草稿。',
    );
  });

  it('6.6 + 6.7 首次保存分配 LDG0004 且不建表，补图标后再保存建表', async () => {
    const first = await ledgerService.saveDraft({
      ledgerId: null,
      snapshot: snapshotWith('w-equip-mgr', (snapshot) => {
        snapshot.menu.name = '设备管理台账';
      }),
      baseDraftRev: 0,
    });
    expect(first.ledger.code).toBe('LDG0004');
    expect(first.ledger.draftRev).toBe(1);
    expect(first.ledger.tableStatus).toBe('none');
    expect(first.tableCreated).toBe('none');

    const secondSnapshot = deepClone(first.ledger.draft) as ConfigSnapshot;
    secondSnapshot.menu.webIcon = 'BuildOutlined';
    const second = await ledgerService.saveDraft({
      ledgerId: first.ledger.id,
      snapshot: secondSnapshot,
      baseDraftRev: 1,
    });
    expect(second.tableCreated).toBe('created');
    expect(second.ledger.tableStatus).toBe('ready');
    expect(second.ledger.draftRev).toBe(2);
    expect(second.ledger.tableName).toBe('lc_ldg0004');
  });

  it('6.8 建表失败仍保存草稿，重试建表后变为 ready', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-create-table',
        op: 'createTable',
        mode: 'fail',
        message: '建表失败',
        once: true,
      },
    ]);
    const saved = await ledgerService.saveDraft({
      ledgerId: null,
      snapshot: snapshotWith('w-equip-mgr', (snapshot) => {
        snapshot.menu.name = '设备管理台账';
        snapshot.menu.webIcon = 'BuildOutlined';
      }),
      baseDraftRev: 0,
    });
    expect(saved.tableCreated).toBe('failed');
    expect(saved.ledger.tableStatus).toBe('failed');
    expect(saved.ledger.draftRev).toBe(1);

    const retried = await ledgerService.retryCreateTable(saved.ledger.id);
    expect(retried.tableStatus).toBe('ready');
    expect(retried.tableName).toBe(`lc_${retried.code.toLowerCase()}`);
  });

  it('6.9 编辑 L2 时 baseDraftRev 过期：CONFLICT，草稿与版本号不变', async () => {
    const before = deepClone(getLedger('L2').draft);
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L2',
    });
    await ledgerService.demoBumpDraft('L2');
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: 'L2',
        snapshot: data.snapshot,
        baseDraftRev: 3,
      }),
    );
    expect(error.code).toBe('CONFLICT');
    expect(getLedger('L2').draftRev).toBe(4);
    expect(getLedger('L2').draft).toEqual(before);
  });

  it('6.10 名称 51 个字符：定位名称并提示 50 字符上限', async () => {
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith('w-equip-mgr', (snapshot) => {
          snapshot.menu.name = '名'.repeat(51);
        }),
        baseDraftRev: 0,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      {
        tab: 'menu',
        target: 'name',
        message: '菜单名称最多 50 个字符，请缩短后保存',
      },
    ]);
  });

  it('6.11 同一上级下重名：平台菜单与其他台账草稿都算；改名或改上级可保存', async () => {
    const platformDup = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith('w-inspect', (snapshot) => {
          snapshot.menu.name = '巡检任务管理';
        }),
        baseDraftRev: 0,
      }),
    );
    expect(platformDup.code).toBe('VALIDATION');
    expect(platformDup.issues[0]).toEqual({
      tab: 'menu',
      target: 'name',
      message: 'Web 所选上级下已有同名菜单，请修改名称或重选上级菜单',
    });

    const moved = await ledgerService.saveDraft({
      ledgerId: null,
      snapshot: snapshotWith('w-hazard', (snapshot) => {
        snapshot.menu.name = '巡检任务管理';
      }),
      baseDraftRev: 0,
    });
    expect(moved.ledger.draft?.menu.name).toBe('巡检任务管理');

    const draftDup = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith('w-equip-mgr', (snapshot) => {
          snapshot.menu.name = '设备点检';
        }),
        baseDraftRev: 0,
      }),
    );
    expect(draftDup.code).toBe('VALIDATION');
    expect(draftDup.issues[0].message).toBe(
      'Web 所选上级下已有同名菜单，请修改名称或重选上级菜单',
    );

    const l2 = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L2',
    });
    const savedSelf = await ledgerService.saveDraft({
      ledgerId: 'L2',
      snapshot: l2.snapshot,
      baseDraftRev: 3,
    });
    expect(savedSelf.ledger.draftRev).toBe(4);
  });

  it('6.12 已选 Web 上级停用、按钮项或不允许挂接：提示重新选择', async () => {
    for (const parentId of ['w-alarm', 'w-permit-add', 'w-inspect-task']) {
      const error = await capture(
        ledgerService.saveDraft({
          ledgerId: null,
          snapshot: snapshotWith(parentId),
          baseDraftRev: 0,
        }),
      );
      expect(error.code).toBe('VALIDATION');
      expect(error.issues[0]).toEqual({
        tab: 'menu',
        target: 'webParentId',
        message: '所选 Web 上级菜单已不可用，请重新选择。',
      });
    }
  });

  it('6.13 无配置权限的身份：openWorkbench 与 saveDraft 均 FORBIDDEN', async () => {
    await ledgerService.demoSwitchUser('u-wangwu');
    const openError = await capture(
      ledgerService.openWorkbench({
        mode: 'create',
        webParentId: 'w-permit',
      }),
    );
    expect(openError.code).toBe('FORBIDDEN');
    expect(openError.message).toBe('当前无权执行此操作，请核对角色授权');

    const saveError = await capture(
      ledgerService.saveDraft({
        ledgerId: null,
        snapshot: snapshotWith('w-permit'),
        baseDraftRev: 0,
      }),
    );
    expect(saveError.code).toBe('FORBIDDEN');
  });

  it('6.15 已发布台账改版：保存草稿不改正式版本与正式菜单', async () => {
    const before = getLedger('L1');
    const versionsBefore = deepClone(before.versions);
    const openData = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(openData.snapshot);
    snapshot.menu.name = '巡检点台账（改）';
    const result = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: 6,
    });
    const after = getLedger('L1');
    expect(result.ledger.draftRev).toBe(7);
    expect(after.draft?.menu.name).toBe('巡检点台账（改）');
    expect(after.currentVersion).toBe(2);
    expect(after.versions).toEqual(versionsBefore);
    const webMenu = getState().platform.menus.find(
      (menu) => menu.id === 'w-inspect-ledger',
    );
    expect(webMenu?.name).toBe('巡检点台账');
  });
});
