import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  ConfigSnapshot,
  FieldConfig,
  FormConfig,
  SelectField,
} from '../../types';
import { validateFieldForPublish, validateFieldForSave } from '../fieldProps';
import { applyPublish } from '../publishApply';
import { pendingDeleteImpacts } from '../publishPreview';
import type { SelectSourceCtx } from '../selectSource';

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-10 10:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function seedCtx(): SelectSourceCtx {
  const state = createSeedState();
  return {
    optionSources: state.platform.optionSources,
    businessData: state.platform.businessData,
    users: state.platform.users,
    depts: state.platform.depts,
    roles: state.platform.roles,
  };
}

function selectField(overrides: Partial<SelectField> = {}): SelectField {
  return {
    ...BASE,
    id: 'fld-select',
    type: 'select',
    name: '选择器',
    sourceType: null,
    sourceId: null,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault: { mode: 'manual', nodeId: null },
    ...overrides,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-publish',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function textField(id: string, name: string): FieldConfig {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

const ENABLED_OPTIONS = [
  { id: 'co-a', label: '一般隐患', order: 10, enabled: true },
  { id: 'co-b', label: '重大隐患', order: 20, enabled: true },
];

describe('选择器保存草稿校验（契约 v1.2 第 5 节）', () => {
  it('7. 自定义选项名称为空、超长、重名', () => {
    expect(
      validateFieldForSave(
        selectField({
          sourceType: 'custom',
          customOptions: [
            { id: 'co-1', label: '  ', order: 10, enabled: true },
          ],
        }),
      ).customOptions,
    ).toBe('请输入选项名称');
    expect(
      validateFieldForSave(
        selectField({
          sourceType: 'custom',
          customOptions: [
            { id: 'co-1', label: '名'.repeat(33), order: 10, enabled: true },
          ],
        }),
      ).customOptions,
    ).toBe('选项名称最多 32 个字符');
    expect(
      validateFieldForSave(
        selectField({
          sourceType: 'custom',
          customOptions: [
            { id: 'co-1', label: '一般隐患', order: 10, enabled: true },
            { id: 'co-2', label: '一般隐患', order: 20, enabled: true },
          ],
        }),
      ).customOptions,
    ).toBe('选项名称不能重复');
  });

  it('7. 逻辑表单指定选项为空、目标字段为空', () => {
    expect(
      validateFieldForSave(
        selectField({
          sourceType: 'custom',
          customOptions: ENABLED_OPTIONS,
          logicRules: [
            { id: 'lr-1', triggerOptionIds: [], targetFieldIds: ['fld-x'] },
          ],
        }),
      ).logicRules,
    ).toBe('第 1 条逻辑的"指定选项"不能为空');
    expect(
      validateFieldForSave(
        selectField({
          sourceType: 'custom',
          customOptions: ENABLED_OPTIONS,
          logicRules: [
            { id: 'lr-1', triggerOptionIds: ['co-b'], targetFieldIds: [] },
          ],
        }),
      ).logicRules,
    ).toBe('第 1 条逻辑的"目标字段"不能为空');
  });
});

describe('选择器发布提醒（契约 v1.2 第 5 节）', () => {
  const ctx = seedCtx();

  it('7. 未选来源、字典失效、自定义没有启用选项', () => {
    expect(validateFieldForPublish(selectField(), formOf([]), ctx)).toEqual({
      sourceType: '请选择选项来源',
    });
    expect(
      validateFieldForPublish(
        selectField({ sourceType: 'dict', sourceId: 'src-material' }),
        formOf([]),
        ctx,
      ),
    ).toEqual({ sourceId: '选项来源已失效，请重新选择' });
    expect(
      validateFieldForPublish(
        selectField({
          sourceType: 'custom',
          customOptions: [
            { id: 'co-1', label: '停用', order: 10, enabled: false },
          ],
        }),
        formOf([]),
        ctx,
      ),
    ).toEqual({ customOptions: '请至少保留一个启用的选项' });
  });

  it('7. 默认选项失效', () => {
    expect(
      validateFieldForPublish(
        selectField({
          sourceType: 'dict',
          sourceId: 'src-equip-status',
          defaultOptionIds: ['oi-es-scrap'],
        }),
        formOf([]),
        ctx,
      ),
    ).toEqual({ defaultOptionIds: '默认选项已失效，请重新选择' });
  });

  it('7. 条件默认的触发项失效', () => {
    const owner = selectField({
      id: 'fld-owner',
      sourceType: 'dict',
      sourceId: 'src-rectify',
      conditionalDefaults: [
        {
          id: 'cdr-1',
          triggerOptionId: 'oi-gone',
          assignments: [
            {
              targetFieldId: 'fld-target',
              source: {
                kind: 'field',
                ref: { kind: 'field', fieldId: 'fld-source' },
              },
            },
          ],
        },
      ],
    });
    expect(
      validateFieldForPublish(
        owner,
        formOf([
          owner,
          textField('fld-target', '目标'),
          textField('fld-source', '来源'),
        ]),
        ctx,
      ).conditionalDefaults,
    ).toBe('触发选项已失效，请重新选择或移除该规则');
  });

  it('7. 逻辑表单的指定选项失效', () => {
    const owner = selectField({
      id: 'fld-owner',
      sourceType: 'custom',
      customOptions: ENABLED_OPTIONS,
      logicRules: [
        {
          id: 'lr-1',
          triggerOptionIds: ['co-gone'],
          targetFieldIds: ['fld-target'],
        },
      ],
    });
    expect(
      validateFieldForPublish(
        owner,
        formOf([owner, textField('fld-target', '目标')]),
        ctx,
      ).logicRules,
    ).toBe('逻辑表单第 1 条的"指定选项"已失效，请重新选择');
  });

  it('7. 逻辑表单的目标字段已停用或待删除', () => {
    const owner = selectField({
      id: 'fld-owner',
      sourceType: 'custom',
      customOptions: ENABLED_OPTIONS,
      logicRules: [
        {
          id: 'lr-1',
          triggerOptionIds: ['co-b'],
          targetFieldIds: ['fld-target'],
        },
      ],
    });
    const target: FieldConfig = {
      ...BASE,
      id: 'fld-target',
      type: 'text',
      name: '挂牌督办单位',
      maxLength: 32,
      defaultValue: '',
      unique: false,
    };
    const form = formOf([owner, target]);
    expect(
      validateFieldForPublish(
        owner,
        {
          ...form,
          fields: {
            ...form.fields,
            'fld-target': { ...target, status: 'disabled' },
          },
        },
        ctx,
      ).logicRules,
    ).toBe('逻辑表单引用的挂牌督办单位已不可用，请重新选择或取消该规则');
    expect(
      validateFieldForPublish(owner, form, ctx).logicRules,
    ).toBeUndefined();
  });

  it('7. 区域来源只能单选', () => {
    expect(
      validateFieldForPublish(
        selectField({ sourceType: 'area', selectMode: 'multiple' }),
        formOf([]),
        ctx,
      ).selectMode,
    ).toBe('区域只能单选');
  });
});

describe('逻辑表单的发布写入与联动影响（契约 v1.2 第 5 节）', () => {
  function l3Snapshot(): ConfigSnapshot {
    const ledger = createSeedState().ledgers.find((item) => item.id === 'L3');
    if (!ledger?.draft) {
      throw new Error('种子缺少隐患登记草稿');
    }
    return deepClone(ledger.draft);
  }

  it('7. 发布写入：待删除字段从 logicRules.targetFieldIds 移除，规则没有目标后整条删除', () => {
    const state = createSeedState();
    const ledger = state.ledgers.find((item) => item.id === 'L3');
    if (!ledger?.draft) {
      throw new Error('种子缺少隐患登记草稿');
    }
    const supervise = ledger.draft.form.fields['fld-l3-supervise-unit'];
    supervise.pendingDelete = true;

    const published = applyPublish(state, 'L3', {
      note: '',
      userId: 'u-zhangsan',
      now: '2026-12-12 10:00:00',
    });
    expect(
      published.snapshot.form.fields['fld-l3-supervise-unit'],
    ).toBeUndefined();
    const level = published.snapshot.form.fields['fld-l3-hazard-level'];
    if (level?.type !== 'select') {
      throw new Error('发布后缺少隐患等级');
    }
    expect(level.logicRules).toEqual([]);
  });

  it('7. pendingDeleteImpacts 的「联动」覆盖逻辑表单', () => {
    const snapshot = l3Snapshot();
    const impacts = pendingDeleteImpacts(snapshot, 'fld-l3-supervise-unit');
    expect(impacts).toContain('表单');
    expect(impacts).toContain('联动');

    const ownerImpacts = pendingDeleteImpacts(snapshot, 'fld-l3-hazard-level');
    expect(ownerImpacts).toContain('联动');
  });
});
