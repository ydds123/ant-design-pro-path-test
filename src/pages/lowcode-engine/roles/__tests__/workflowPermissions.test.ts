import { ledgerService } from '../../engine/service';
import { __resetStoreForTest, getState } from '../../engine/store';
import type { Role } from '../../engine/types';

function roleOf(roleId: string): Role {
  const role = getState().platform.roles.find((item) => item.id === roleId);
  if (!role) {
    throw new Error(`种子角色缺失：${roleId}`);
  }
  return role;
}

/** 赵六（权限管理员）整体保存某角色的授权。 */
async function saveRoleAsAdmin(
  roleId: string,
  buttonPermKeys: string[],
): Promise<Role> {
  await ledgerService.demoSwitchUser('u-zhaoliu');
  const role = roleOf(roleId);
  return ledgerService.updateRole({
    roleId,
    menuIds: role.menuIds,
    buttonPermKeys,
    dataScope: role.dataScope,
    consolePerms: role.consolePerms,
  });
}

describe('角色授权撤销流程按钮后的权限对照（P07）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('李四原本有审批与审批记录权限，撤销后看不到且直接调用被拒', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    const before = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    expect(before.allowedOps).toEqual(
      expect.arrayContaining(['submit', 'approve', 'approvalRecord']),
    );

    const role = roleOf('r-biz-all');
    const revoked = role.buttonPermKeys.filter(
      (key) =>
        key !== 'ledger:LDG0004:approve' &&
        key !== 'ledger:LDG0004:approvalRecord' &&
        key !== 'ledger:LDG0004:app:approve' &&
        key !== 'ledger:LDG0004:app:approvalRecord',
    );
    await saveRoleAsAdmin('r-biz-all', revoked);

    await ledgerService.demoSwitchUser('u-lisi');
    const webMeta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    expect(webMeta.allowedOps).not.toContain('approve');
    expect(webMeta.allowedOps).not.toContain('approvalRecord');
    expect(webMeta.allowedOps).toContain('submit');

    const appMeta = await ledgerService.getRuntimeMeta('LDG0004', 'app');
    expect(appMeta.allowedOps).not.toContain('approve');
    expect(appMeta.allowedOps).not.toContain('approvalRecord');

    const record = getState().records.find((item) => item.id === '10028');
    if (!record) {
      throw new Error('种子记录 10028 缺失');
    }
    await expect(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: record.rev,
        values: {},
        comment: '',
        attachments: [],
        ccUserIds: [],
        signatures: [],
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权审批该记录',
    });
    await expect(
      ledgerService.getWorkflowDetail('L4', '10028', 'web'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权查看该记录的审批记录',
    });
  });

  it('重新授予审批与审批记录按钮后，李四恢复对应操作与审批记录', async () => {
    const original = [...roleOf('r-biz-all').buttonPermKeys];
    const revoked = original.filter(
      (key) =>
        key !== 'ledger:LDG0004:approve' &&
        key !== 'ledger:LDG0004:approvalRecord' &&
        key !== 'ledger:LDG0004:app:approve' &&
        key !== 'ledger:LDG0004:app:approvalRecord',
    );
    await saveRoleAsAdmin('r-biz-all', revoked);
    await saveRoleAsAdmin('r-biz-all', original);

    await ledgerService.demoSwitchUser('u-lisi');
    const meta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    expect(meta.allowedOps).toEqual(
      expect.arrayContaining(['approve', 'approvalRecord']),
    );
    const detail = await ledgerService.getWorkflowDetail('L4', '10028', 'web');
    expect(detail.instance).not.toBeNull();
    expect(detail.nodes.length).toBeGreaterThan(0);
  });
});
