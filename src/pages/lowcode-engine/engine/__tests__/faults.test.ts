import { ledgerService } from '../service';
import { __resetStoreForTest, getState } from '../store';
import type { FaultRule } from '../types';

function rule(mode: FaultRule['mode'], op = 'listMenus'): FaultRule {
  return { id: `fault-${mode}`, op, mode, message: `模拟 ${mode}`, once: true };
}

describe('失败注入与深拷贝', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('once 规则触发一次后自动移除，第二次正常返回', async () => {
    await ledgerService.demoSetFaults([rule('fail')]);

    await expect(ledgerService.listMenus('web')).rejects.toMatchObject({
      code: 'FAILED',
      message: '模拟 fail',
    });
    await expect(ledgerService.listMenus('web')).resolves.toBeInstanceOf(Array);
    expect(getState().demo.faults).toHaveLength(0);
  });

  it('fail / timeout / conflict / forbidden 分别映射到对应 code', async () => {
    const cases = [
      ['fail', 'FAILED'],
      ['timeout', 'TIMEOUT'],
      ['conflict', 'CONFLICT'],
      ['forbidden', 'FORBIDDEN'],
    ] as const;

    for (const [mode, code] of cases) {
      await ledgerService.demoSetFaults([rule(mode)]);
      await expect(ledgerService.listMenus('web')).rejects.toMatchObject({
        code,
      });
    }
  });

  it('run() 返回深拷贝，改动返回值不影响下一次读取', async () => {
    const first = await ledgerService.listMenus('web');
    first[0].name = '被外部改过';
    const second = await ledgerService.listMenus('web');
    expect(second[0].name).toBe('平台底座');
  });

  it('demoReset 后当前用户恢复为张三', async () => {
    await ledgerService.demoSwitchUser('u-zhaoliu');
    await ledgerService.demoReset();
    const current = await ledgerService.getCurrentUser();
    expect(current.user.id).toBe('u-zhangsan');
  });

  // R2：演示控制操作不受失败注入影响，否则注入一条规则就会把演示面板本身锁死
  it('注入 demoSetFaults 的失败规则后，仍能通过 demoSetFaults 清空规则', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-demo-set',
        op: 'demoSetFaults',
        mode: 'fail',
        message: '模拟失败',
        once: false,
      },
    ]);
    await expect(ledgerService.demoSetFaults([])).resolves.toBeUndefined();
    expect(getState().demo.faults).toHaveLength(0);
  });

  it('注入 demoReset 的失败规则后，demoReset 仍能重置状态', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    await ledgerService.demoSetFaults([
      {
        id: 'fault-demo-reset',
        op: 'demoReset',
        mode: 'fail',
        message: '模拟失败',
        once: false,
      },
    ]);
    await expect(ledgerService.demoReset()).resolves.toBeUndefined();
    const current = await ledgerService.getCurrentUser();
    expect(current.user.id).toBe('u-zhangsan');
  });
});
