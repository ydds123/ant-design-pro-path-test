import type {
  CanvasNode,
  ConfigSnapshot,
  FieldConfig,
  ID,
  ListConfig,
  SystemField,
} from '../../types';
import { createField, createSystemField } from '../fieldFactory';
import { syncHazardRegister } from '../hazardRegister';

const NOW = '2026-01-01 00:00:00';

const CUSTOM_REGISTRANT = 'fld-custom-registrant';
const CUSTOM_REGIST_TIME = 'fld-custom-time';
const SYS_CREATE_BY = 'fld-sys-create-by';
const SYS_CREATE_TIME = 'fld-sys-create-time';
const OPINION = 'fld-opinion';
const DEADLINE = 'fld-deadline';

function field(type: FieldConfig['type'], id: ID, name: string): FieldConfig {
  return createField(type as Exclude<FieldConfig['type'], 'system'>, {
    id,
    name,
    now: NOW,
  }) as FieldConfig;
}

function systemField(key: 'createBy' | 'createTime', id: ID): SystemField {
  return createSystemField(key, { id, now: NOW });
}

interface Fixture {
  snapshot: ConfigSnapshot;
  createBy: SystemField;
  createTime: SystemField;
  deadline: FieldConfig;
}

function buildFixture(): Fixture {
  const createBy = systemField('createBy', SYS_CREATE_BY);
  const createTime = systemField('createTime', SYS_CREATE_TIME);
  const customRegistrant = field('select', CUSTOM_REGISTRANT, '登记人姓名');
  const customRegistTime = field('datetime', CUSTOM_REGIST_TIME, '登记时间');
  const opinion = field('select', OPINION, '属地意见');
  const deadline = field('datetime', DEADLINE, '隐患治理期限');

  if (opinion.type === 'select') {
    opinion.conditionalDefaults = [
      {
        id: 'cdr-1',
        triggerOptionId: 'opt-1',
        assignments: [
          {
            targetFieldId: DEADLINE,
            source: {
              kind: 'field',
              ref: { kind: 'field', fieldId: CUSTOM_REGIST_TIME },
            },
          },
          {
            targetFieldId: CUSTOM_REGIST_TIME,
            source: {
              kind: 'field',
              ref: { kind: 'field', fieldId: CUSTOM_REGISTRANT },
            },
          },
          {
            targetFieldId: DEADLINE,
            source: {
              kind: 'field',
              ref: { kind: 'system', key: 'updateTime' },
            },
          },
        ],
      },
    ];
    opinion.logicRules = [
      {
        id: 'lr-1',
        triggerOptionIds: ['opt-1'],
        targetFieldIds: [DEADLINE, CUSTOM_REGIST_TIME],
      },
    ];
  }

  const canvas: CanvasNode[] = [
    {
      kind: 'group',
      id: 'grp-register',
      name: '隐患登记',
      fieldIds: [
        customRegistrant.id,
        customRegistTime.id,
        createBy.id,
        createTime.id,
      ],
    },
    { kind: 'standalone', fieldId: opinion.id },
  ];

  const fields: FieldConfig[] = [
    createBy,
    createTime,
    customRegistrant,
    customRegistTime,
    opinion,
    deadline,
  ];

  const list: ListConfig = {
    columns: [
      {
        ref: { kind: 'field', fieldId: CUSTOM_REGIST_TIME },
        width: 170,
        filterable: false,
        appStyle: 'subtitle',
      },
      {
        ref: { kind: 'system', key: 'createTime' },
        width: 170,
        filterable: false,
        appStyle: 'subtitle',
      },
      {
        ref: { kind: 'field', fieldId: CUSTOM_REGISTRANT },
        width: 120,
        filterable: false,
        appStyle: 'subtitle',
      },
    ],
    pageSize: 10,
    fixFirstColumn: true,
    defaultSort: {
      ref: { kind: 'field', fieldId: CUSTOM_REGIST_TIME },
      order: 'desc',
    },
    toolbarOps: [{ key: 'add', enabled: true }],
    rowOps: [
      { key: 'view', enabled: true },
      { key: 'edit', enabled: true },
      { key: 'delete', enabled: true },
    ],
    batchWhitelist: {
      web: [CUSTOM_REGISTRANT, DEADLINE],
      app: [],
    },
    category: {
      source: 'selector',
      fieldId: CUSTOM_REGISTRANT,
      structure: 'flat',
      maxDepth: 4,
      duplicateRule: 'forbidSameLevel',
      countScope: 'self',
      showTree: false,
      showCount: false,
    },
  };

  return {
    createBy,
    createTime,
    deadline,
    snapshot: {
      menu: {
        name: '隐患治理',
        status: 'normal',
        supportApp: true,
        webParentId: null,
        appParentId: null,
        webIcon: null,
        appIcon: null,
        involveApproval: false,
      },
      form: {
        canvas,
        fields: Object.fromEntries(fields.map((item) => [item.id, item])),
      },
      list,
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
    },
  };
}

describe('syncHazardRegister', () => {
  it('系统创建人/创建时间改名为登记人/登记时间，并删除自定义登记字段', () => {
    const { snapshot, createBy, createTime } = buildFixture();
    expect(syncHazardRegister(snapshot, { createBy, createTime })).toBe(true);

    expect(createBy.name).toBe('登记人');
    expect(createTime.name).toBe('登记时间');
    expect(snapshot.form.fields[CUSTOM_REGISTRANT]).toBeUndefined();
    expect(snapshot.form.fields[CUSTOM_REGIST_TIME]).toBeUndefined();

    const group = snapshot.form.canvas[0];
    expect(group.kind).toBe('group');
    if (group.kind === 'group') {
      expect(group.fieldIds).toEqual([SYS_CREATE_BY, SYS_CREATE_TIME]);
    }
    expect(Object.values(snapshot.form.fields)).toHaveLength(4);
    expect(
      Object.values(snapshot.form.fields).filter(
        (item) => item.name === '登记人',
      ),
    ).toHaveLength(1);
  });

  it('条件默认与逻辑表单里对旧字段的引用改到系统字段，失效目标被清理', () => {
    const { snapshot, createBy, createTime } = buildFixture();
    syncHazardRegister(snapshot, { createBy, createTime });

    const opinion = snapshot.form.fields[OPINION];
    if (opinion.type !== 'select') {
      throw new Error('属地意见应为选择器');
    }
    expect(opinion.conditionalDefaults[0].assignments).toEqual([
      {
        targetFieldId: DEADLINE,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
      {
        targetFieldId: DEADLINE,
        source: { kind: 'field', ref: { kind: 'system', key: 'updateTime' } },
      },
    ]);
    expect(opinion.logicRules?.[0].targetFieldIds).toEqual([DEADLINE]);
  });

  it('列表列、排序、分类来源、批量白名单同步收敛到系统字段', () => {
    const { snapshot, createBy, createTime } = buildFixture();
    syncHazardRegister(snapshot, { createBy, createTime });

    const { list } = snapshot;
    expect(list.columns.map((item) => item.ref)).toEqual([
      { kind: 'system', key: 'createTime' },
      { kind: 'system', key: 'createBy' },
    ]);
    expect(list.defaultSort.ref).toEqual({ kind: 'system', key: 'createTime' });
    expect(list.category).toBeNull();
    expect(list.batchWhitelist).toEqual({ web: [DEADLINE], app: [] });
  });

  it('重复执行无改动，返回 false', () => {
    const { snapshot, createBy, createTime } = buildFixture();
    syncHazardRegister(snapshot, { createBy, createTime });
    expect(syncHazardRegister(snapshot, { createBy, createTime })).toBe(false);
  });

  it('没有隐患登记分组时不处理', () => {
    const { snapshot, createBy, createTime } = buildFixture();
    snapshot.form.canvas = [];
    expect(syncHazardRegister(snapshot, { createBy, createTime })).toBe(false);
    expect(snapshot.form.fields[CUSTOM_REGISTRANT]).toBeDefined();
  });
});
