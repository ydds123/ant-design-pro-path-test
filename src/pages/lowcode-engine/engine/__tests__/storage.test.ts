import { createStorage } from '../storage';

describe('存储适配器', () => {
  it('读回值不一致的假 localStorage 会被判为不可用，退回内存实现', () => {
    const broken = {
      getItem: () => 'something-else',
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    const store = createStorage(broken);
    store.setItem('key', 'value');
    expect(store.getItem('key')).toBe('value');
    store.removeItem('key');
    expect(store.getItem('key')).toBeNull();
  });

  it('可用候选直接被采用（写入会落到候选实现）', () => {
    const map = new Map<string, string>();
    const backing = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
    };
    const store = createStorage(backing);
    store.setItem('key', 'value');
    expect(map.get('key')).toBe('value');
    expect(store.getItem('key')).toBe('value');
  });
});
