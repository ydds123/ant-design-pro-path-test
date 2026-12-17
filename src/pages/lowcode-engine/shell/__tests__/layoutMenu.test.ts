import { ledgerService } from '../../engine/service';
import { __resetStoreForTest } from '../../engine/store';
import { getLedgerMenuItems, getLedgerMenuSignature } from '../layoutMenu';

describe('左侧菜单「业务端台账」', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('张三：包含巡检点台账与设备检修申请，名称带一级目录，路径带台账编号', () => {
    expect(getLedgerMenuItems()).toEqual([
      {
        name: '智能巡检 / 巡检点台账',
        path: '/lowcode-engine/ledger/LDG0001',
      },
      {
        name: '设备管理 / 设备检修申请',
        path: '/lowcode-engine/ledger/LDG0004',
      },
      {
        name: '隐患排查治理 / 隐患治理',
        path: '/lowcode-engine/ledger/LDG0005',
      },
    ]);
  });

  it('切换为没有该台账菜单权限的赵六后返回空数组', async () => {
    await ledgerService.demoSwitchUser('u-zhaoliu');
    expect(getLedgerMenuItems()).toEqual([]);
  });

  it('菜单签名：与菜单无关的写操作不改变签名，切换演示身份后改变', async () => {
    const before = getLedgerMenuSignature();

    await ledgerService.demoSetFaults([
      {
        id: 'fault-signature',
        op: 'listMenus',
        mode: 'fail',
        message: '模拟失败',
        once: false,
      },
    ]);
    expect(getLedgerMenuSignature()).toBe(before);

    await ledgerService.demoSwitchUser('u-lisi');
    expect(getLedgerMenuSignature()).not.toBe(before);
  });
});
