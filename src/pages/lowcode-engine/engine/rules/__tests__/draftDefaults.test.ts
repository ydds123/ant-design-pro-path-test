import { createSeedState } from '../../seed';
import { createEmptySnapshot } from '../draftDefaults';
import { isMountableParent, suggestAppParent } from '../menuParent';

const seedMenus = createSeedState().platform.menus;

describe('新建台账的空白快照（PRD 3.2 / 3.4）', () => {
  it('各字段等于规格初值', () => {
    expect(createEmptySnapshot('w-permit')).toEqual({
      menu: {
        name: '',
        status: 'normal',
        supportApp: false,
        webParentId: 'w-permit',
        appParentId: null,
        webIcon: null,
        appIcon: null,
        involveApproval: false,
      },
      form: {
        canvas: [],
        fields: {},
      },
      list: {
        columns: [],
        filters: [],
        pageSize: 50,
        fixFirstColumn: false,
        defaultSort: {
          ref: { kind: 'system', key: 'updateTime' },
          order: 'desc',
        },
        toolbarOps: [
          { key: 'add', enabled: true },
          { key: 'batchEdit', enabled: false },
        ],
        rowOps: [
          { key: 'view', enabled: true },
          { key: 'edit', enabled: true },
          { key: 'delete', enabled: true },
        ],
        batchWhitelist: { web: [], app: [] },
        category: null,
      },
      workflow: {
        statusSourceId: 'os-wf-status',
        actionStatus: {
          back: 'oi-wf-rejected',
          withdraw: 'oi-wf-withdrawn',
          terminate: 'oi-wf-terminated',
        },
        document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
        nodes: [],
        edges: [],
      },
    });
  });

  it('webParentId 为空时保持 null', () => {
    expect(createEmptySnapshot(null).menu.webParentId).toBeNull();
  });
});

describe('可挂接上级判断（PRD 3.2）', () => {
  it('正常目录与菜单可挂接', () => {
    expect(isMountableParent(seedMenus, 'w-permit', 'web')).toBe(true);
    expect(isMountableParent(seedMenus, 'w-equip-mgr', 'web')).toBe(true);
  });

  it('停用菜单不可挂接', () => {
    expect(isMountableParent(seedMenus, 'w-alarm', 'web')).toBe(false);
  });

  it('按钮权限项不可挂接', () => {
    expect(isMountableParent(seedMenus, 'w-permit-add', 'web')).toBe(false);
  });

  it('allowChildLedger=false 不可挂接', () => {
    expect(isMountableParent(seedMenus, 'w-inspect-task', 'web')).toBe(false);
    expect(isMountableParent(seedMenus, 'w-monitor', 'web')).toBe(false);
  });

  it('端不匹配、菜单不存在不可挂接', () => {
    expect(isMountableParent(seedMenus, 'a-permit-mgr', 'web')).toBe(false);
    expect(isMountableParent(seedMenus, 'not-exists', 'web')).toBe(false);
  });

  it('上级停用导致整枝不可挂接', () => {
    expect(isMountableParent(seedMenus, 'w-alarm-record', 'web')).toBe(false);
  });
});

describe('行内新增的 APP 上级带入（PRD 3.2 第 2 条）', () => {
  it('Web 上级有可挂接的 APP 对应菜单时返回它', () => {
    expect(suggestAppParent(seedMenus, 'w-permit')).toBe('a-permit-mgr');
  });

  it('Web 上级没有对应菜单时返回 null', () => {
    expect(suggestAppParent(seedMenus, 'w-equip-mgr')).toBeNull();
  });

  it('webParentId 为空时返回 null', () => {
    expect(suggestAppParent(seedMenus, null)).toBeNull();
  });
});
