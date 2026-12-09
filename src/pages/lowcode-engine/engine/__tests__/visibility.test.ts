import { pickVisibleMenus } from '../rules/visibility';
import { ledgerService } from '../service';
import { __resetStoreForTest, getState } from '../store';

describe('侧栏可见菜单', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('张三：含巡检点台账，不含停用目录、按钮和无可见菜单的目录', () => {
    const menus = pickVisibleMenus(getState(), 'web');
    const names = menus.map((menu) => menu.name);

    expect(names).toContain('巡检点台账');
    expect(names).not.toContain('报警管理');
    expect(names).not.toContain('报警记录');
    expect(names).not.toContain('设备完整性');
    expect(names).not.toContain('设备管理');
    expect(menus.every((menu) => menu.kind !== 'button')).toBe(true);
  });

  it('王五：只剩智能巡检、隐患排查治理两组菜单', async () => {
    await ledgerService.demoSwitchUser('u-wangwu');
    const menus = pickVisibleMenus(getState(), 'web');
    expect(menus.map((menu) => menu.name)).toEqual([
      '智能巡检',
      '巡检任务管理',
      '巡检点台账',
      '隐患排查治理',
      '隐患排查计划',
    ]);
  });
});
