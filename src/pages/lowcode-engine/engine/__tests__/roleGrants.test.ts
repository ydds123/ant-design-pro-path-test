import { deepClone } from '../clone';
import { allowedOps, canSeeRecord } from '../rules/dataScope';
import { ledgerService } from '../service';
import { __resetStoreForTest, getState } from '../store';
import type { Role } from '../types';

function roleOf(roleId: string): Role {
  const role = getState().platform.roles.find((item) => item.id === roleId);
  if (!role) {
    throw new Error(`种子角色缺失：${roleId}`);
  }
  return role;
}

async function updateAsAdmin(
  roleId: string,
  patch: Partial<
    Pick<Role, 'menuIds' | 'buttonPermKeys' | 'dataScope' | 'consolePerms'>
  >,
): Promise<Role> {
  await ledgerService.demoSwitchUser('u-zhaoliu');
  const role = roleOf(roleId);
  return ledgerService.updateRole({
    roleId,
    menuIds: patch.menuIds ?? role.menuIds,
    buttonPermKeys: patch.buttonPermKeys ?? role.buttonPermKeys,
    dataScope: patch.dataScope ?? role.dataScope,
    consolePerms: patch.consolePerms ?? role.consolePerms,
  });
}

describe('角色授权 service（契约 v1.1）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('listRoles 返回种子 4 个角色', async () => {
    const roles = await ledgerService.listRoles();

    expect(roles).toHaveLength(4);
    expect(roles.map((role) => role.id)).toEqual([
      'r-config',
      'r-biz-all',
      'r-biz-dept',
      'r-admin',
    ]);
  });

  it('张三无权保存授权，返回 FORBIDDEN', async () => {
    const role = roleOf('r-biz-all');
    await expect(
      ledgerService.updateRole({
        roleId: role.id,
        menuIds: role.menuIds,
        buttonPermKeys: role.buttonPermKeys,
        dataScope: role.dataScope,
        consolePerms: role.consolePerms,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权修改角色授权',
    });
  });

  it('赵六可保存：整体替换、去重、丢弃不存在的 id，autoGrantNewLedgers 不变', async () => {
    const before = roleOf('r-biz-all');
    expect(before.autoGrantNewLedgers).toBe(true);

    const saved = await updateAsAdmin('r-biz-all', {
      menuIds: [
        'w-inspect-ledger',
        'w-inspect-ledger',
        'w-not-exist',
        'a-inspect-ledger',
      ],
      buttonPermKeys: [
        'ledger:LDG0001:view',
        'ledger:LDG0001:view',
        'ledger:nope:view',
        'ledger:LDG0001:delete',
      ],
      dataScope: 'dept',
      consolePerms: {
        enter: false,
        create: false,
        edit: true,
        publish: false,
        dedupe: false,
      },
    });

    expect(saved.menuIds).toEqual(['w-inspect-ledger', 'a-inspect-ledger']);
    expect(saved.buttonPermKeys).toEqual([
      'ledger:LDG0001:view',
      'ledger:LDG0001:delete',
    ]);
    expect(saved.dataScope).toBe('dept');
    expect(saved.consolePerms.edit).toBe(true);
    expect(saved.autoGrantNewLedgers).toBe(true);

    const persisted = roleOf('r-biz-all');
    expect(persisted.menuIds).toEqual(['w-inspect-ledger', 'a-inspect-ledger']);
    expect(persisted.dataScope).toBe('dept');
  });

  it('角色不存在时返回 NOT_FOUND', async () => {
    const role = roleOf('r-biz-all');
    await expect(
      (async () => {
        await ledgerService.demoSwitchUser('u-zhaoliu');
        return ledgerService.updateRole({
          roleId: 'r-not-exist',
          menuIds: role.menuIds,
          buttonPermKeys: role.buttonPermKeys,
          dataScope: role.dataScope,
          consolePerms: role.consolePerms,
        });
      })(),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: '角色不存在' });
  });

  it('撤销菜单授权后，李四的 listVisibleMenus 不再包含巡检点台账', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    const before = await ledgerService.listVisibleMenus('web');
    expect(before.map((menu) => menu.id)).toContain('w-inspect-ledger');

    await updateAsAdmin('r-biz-all', {
      menuIds: roleOf('r-biz-all').menuIds.filter(
        (id) => id !== 'w-inspect-ledger',
      ),
    });

    await ledgerService.demoSwitchUser('u-lisi');
    const after = await ledgerService.listVisibleMenus('web');
    expect(after.map((menu) => menu.id)).not.toContain('w-inspect-ledger');
    // 智能巡检下仍有「巡检任务管理」，目录继续保留
    expect(after.map((menu) => menu.id)).toContain('w-inspect');
  });

  it('撤销删除按钮授权后，李四的 allowedOps 不再含 delete', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    const before = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(before.allowedOps).toContain('delete');

    await updateAsAdmin('r-biz-all', {
      buttonPermKeys: roleOf('r-biz-all').buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0001:delete',
      ),
    });

    await ledgerService.demoSwitchUser('u-lisi');
    const after = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(after.allowedOps).not.toContain('delete');
    expect(after.allowedOps).toContain('view');
  });

  it('数据范围改为全部数据后，王五 canSeeRecord 的记录数增加', async () => {
    await ledgerService.demoSwitchUser('u-wangwu');
    const state = getState();
    const before = state.records.filter((record) =>
      canSeeRecord(state, record),
    ).length;
    expect(before).toBeLessThan(state.records.length);

    await updateAsAdmin('r-biz-dept', { dataScope: 'all' });
    await ledgerService.demoSwitchUser('u-wangwu');

    const next = getState();
    const after = next.records.filter((record) =>
      canSeeRecord(next, record),
    ).length;
    expect(after).toBe(next.records.length);
    expect(after).toBeGreaterThan(before);
    // 纯函数 allowedOps 仍按角色当前授权返回
    expect(allowedOps(next, next.ledgers[0], 'web')).toEqual(
      expect.arrayContaining(['view']),
    );
  });

  it('撤销删除授权后，李四直接调用 deleteRecord 返回 FORBIDDEN', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    const record = getState().records.find((item) => item.ledgerId === 'L1');
    if (!record) {
      throw new Error('缺少种子记录');
    }

    await updateAsAdmin('r-biz-all', {
      buttonPermKeys: roleOf('r-biz-all').buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0001:delete',
      ),
    });
    await ledgerService.demoSwitchUser('u-lisi');

    await expect(
      ledgerService.deleteRecord('L1', record.id),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权执行此操作，请返回并刷新列表',
    });
  });

  it('关闭并重新启用操作后发布，已撤销的编辑授权不恢复（含 autoGrant 角色）', async () => {
    await updateAsAdmin('r-biz-all', {
      buttonPermKeys: roleOf('r-biz-all').buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0001:edit',
      ),
    });
    await updateAsAdmin('r-config', {
      buttonPermKeys: roleOf('r-config').buttonPermKeys.filter(
        (key) => key !== 'ledger:LDG0001:edit',
      ),
    });

    await ledgerService.demoSwitchUser('u-zhangsan');
    const first = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const disabled = deepClone(first.snapshot);
    disabled.list.rowOps = disabled.list.rowOps.map((item) =>
      item.key === 'edit' ? { ...item, enabled: false } : item,
    );
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot: disabled,
      baseDraftRev: first.draftRev,
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: saved.ledger.draftRev,
      note: '',
    });

    const second = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const enabled = deepClone(second.snapshot);
    enabled.list.rowOps = enabled.list.rowOps.map((item) =>
      item.key === 'edit' ? { ...item, enabled: true } : item,
    );
    const savedAgain = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot: enabled,
      baseDraftRev: second.draftRev,
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: savedAgain.ledger.draftRev,
      note: '',
    });

    // 重新启用后按钮权限项复用（permKey 不变），但授权按角色当前保留的开放
    const button = getState().platform.menus.find(
      (item) => item.permKey === 'ledger:LDG0001:edit',
    );
    expect(button?.status).toBe('normal');

    await ledgerService.demoSwitchUser('u-lisi');
    const lisi = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(lisi.allowedOps).not.toContain('edit');

    await ledgerService.demoSwitchUser('u-zhangsan');
    const zhangsan = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(zhangsan.allowedOps).not.toContain('edit');
  });
});
