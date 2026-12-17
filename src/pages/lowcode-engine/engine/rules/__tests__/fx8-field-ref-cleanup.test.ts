import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState } from '../../store';
import type {
  ConfigSnapshot,
  LedgerFunction,
  SelectField,
  TextField,
  WorkflowNode,
} from '../../types';
import { validateWorkflowForSave } from '../draftValidation.workflow';
import {
  deleteFieldWithRefCleanup,
  fieldRefCleanupMessage,
} from '../fieldRefCleanup';

const NEW_FIELD = 'fld-fx8-new';

function l4Snapshot(): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return snapshot;
}

function newTextField(id: string, name: string): TextField {
  return {
    id,
    type: 'text',
    name,
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-16 09:00:00',
    binding: {
      kind: 'column',
      column: 'f_ab12cd_1765846800000',
      columnStatus: 'ready',
    },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function addField(snapshot: ConfigSnapshot, field: TextField): void {
  snapshot.form.fields[field.id] = field;
  const group = snapshot.form.canvas.find((node) => node.kind === 'group');
  if (!group || group.kind !== 'group') {
    throw new Error('L4 缺少分组');
  }
  group.fieldIds.push(field.id);
}

function nodeOf(snapshot: ConfigSnapshot, nodeId: string): WorkflowNode {
  const node = snapshot.workflow.nodes.find((item) => item.id === nodeId);
  if (!node) {
    throw new Error(`缺少节点：${nodeId}`);
  }
  return node;
}

describe('直接删除字段时同步清理草稿引用（FX8 UX1-2）', () => {
  it('被流程字段权限、审批人员维度、连线条件和列表列引用的无记录值字段：删除后引用清空、保存校验通过、计数正确', () => {
    const snapshot = deepClone(l4Snapshot());
    addField(snapshot, newTextField(NEW_FIELD, '检修设备'));

    const start = nodeOf(snapshot, 'wf-l4-start');
    if (start.kind !== 'start') {
      throw new Error('缺少开始节点');
    }
    start.fieldPermissions.push({
      ref: { kind: 'field', fieldId: NEW_FIELD },
      visible: true,
      editable: true,
      required: false,
    });

    const deptNode = nodeOf(snapshot, 'wf-l4-dept');
    if (deptNode.kind !== 'approval') {
      throw new Error('缺少部门负责人审批节点');
    }
    deptNode.assignee.depts = {
      source: 'formField',
      fieldIds: [NEW_FIELD],
    };

    const conditionEdge = snapshot.workflow.edges.find(
      (edge) => edge.id === 'wfe-l4-condition-major',
    );
    if (!conditionEdge?.condition) {
      throw new Error('缺少条件出线');
    }
    conditionEdge.condition.rules.push({
      ref: { kind: 'field', fieldId: NEW_FIELD },
      op: 'eq',
      value: '是',
    });

    snapshot.list.columns.push({
      ref: { kind: 'field', fieldId: NEW_FIELD },
      width: 160,
      appStyle: 'subtitle',
    });
    snapshot.list.filters.push({ kind: 'field', fieldId: NEW_FIELD });

    const before = JSON.stringify(snapshot);
    const result = deleteFieldWithRefCleanup(snapshot, NEW_FIELD);
    expect(JSON.stringify(snapshot)).toBe(before);

    expect(result.snapshot.form.fields[NEW_FIELD]).toBeUndefined();
    expect(result.snapshot.form.canvas).not.toContainEqual(
      expect.objectContaining({
        fieldIds: expect.arrayContaining([NEW_FIELD]),
      }),
    );

    const nextStart = nodeOf(result.snapshot, 'wf-l4-start');
    expect(
      nextStart.kind === 'start' &&
        nextStart.fieldPermissions.some(
          (permission) =>
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === NEW_FIELD,
        ),
    ).toBe(false);
    const nextDept = nodeOf(result.snapshot, 'wf-l4-dept');
    expect(
      nextDept.kind === 'approval' ? nextDept.assignee.depts : null,
    ).toEqual({ source: 'none' });
    const nextCondition = result.snapshot.workflow.edges.find(
      (edge) => edge.id === 'wfe-l4-condition-major',
    )?.condition;
    expect(nextCondition?.rules).toHaveLength(1);
    expect(
      nextCondition?.rules.some(
        (rule) => rule.ref.kind === 'field' && rule.ref.fieldId === NEW_FIELD,
      ),
    ).toBe(false);
    expect(
      result.snapshot.list.columns.some(
        (column) =>
          column.ref.kind === 'field' && column.ref.fieldId === NEW_FIELD,
      ),
    ).toBe(false);
    expect(validateWorkflowForSave(result.snapshot)).toEqual([]);

    expect(result.summary).toEqual({
      workflow: 3,
      list: 2,
      form: 0,
      total: 5,
    });
    expect(fieldRefCleanupMessage('检修设备', result.summary)).toBe(
      '已移除「检修设备」，并同步清理 5 处引用：流程 3、列表 2',
    );
  });

  it('条件行全部删光后条件变为 null；默认排序回退、分类清空、批量白名单与表单规则一并清理', () => {
    const snapshot = deepClone(l4Snapshot());
    addField(snapshot, newTextField(NEW_FIELD, '临时字段'));

    const ccEdge = snapshot.workflow.edges.find(
      (edge) => edge.id === 'wfe-l4-equip-cc',
    );
    if (!ccEdge) {
      throw new Error('缺少审批到抄送连线');
    }
    ccEdge.condition = {
      match: 'all',
      rules: [
        {
          ref: { kind: 'field', fieldId: NEW_FIELD },
          op: 'eq',
          value: '是',
        },
      ],
    };
    snapshot.workflow.document.deptFieldId = NEW_FIELD;

    snapshot.list.defaultSort = {
      ref: { kind: 'field', fieldId: NEW_FIELD },
      order: 'desc',
    };
    snapshot.list.category = {
      source: 'selector',
      fieldId: NEW_FIELD,
      structure: 'flat',
      maxDepth: 4,
      duplicateRule: 'allow',
      countScope: 'self',
      showTree: true,
      showCount: true,
    };
    snapshot.list.batchWhitelist = { web: [NEW_FIELD], app: [NEW_FIELD] };

    const level = snapshot.form.fields['fld-l4-level'];
    if (!level || level.type !== 'select') {
      throw new Error('缺少检修等级选择器');
    }
    const select: SelectField = level;
    select.conditionalDefaults = [
      {
        id: 'cd-fx8',
        triggerOptionId: 'co-l4-general',
        assignments: [
          {
            targetFieldId: NEW_FIELD,
            source: {
              kind: 'field',
              ref: { kind: 'field', fieldId: 'fld-l4-device' },
            },
          },
          {
            targetFieldId: 'fld-l4-remark',
            source: {
              kind: 'field',
              ref: { kind: 'field', fieldId: NEW_FIELD },
            },
          },
        ],
      },
    ];
    select.logicRules = [
      {
        id: 'lr-fx8',
        triggerOptionIds: ['co-l4-general'],
        targetFieldIds: [NEW_FIELD, 'fld-l4-remark'],
      },
    ];

    const planDate = snapshot.form.fields['fld-l4-plan-date'];
    if (!planDate || planDate.type !== 'datetime') {
      throw new Error('缺少计划日期');
    }
    planDate.logic = 'after';
    planDate.refFieldId = NEW_FIELD;

    const result = deleteFieldWithRefCleanup(snapshot, NEW_FIELD);

    expect(
      result.snapshot.workflow.edges.find(
        (edge) => edge.id === 'wfe-l4-equip-cc',
      )?.condition,
    ).toBeNull();
    expect(result.snapshot.workflow.document.deptFieldId).toBeNull();
    expect(result.snapshot.list.defaultSort).toEqual({
      ref: { kind: 'system', key: 'updateTime' },
      order: 'desc',
    });
    expect(result.snapshot.list.category).toBeNull();
    expect(result.snapshot.list.batchWhitelist).toEqual({ web: [], app: [] });

    const nextLevel = result.snapshot.form.fields['fld-l4-level'];
    if (!nextLevel || nextLevel.type !== 'select') {
      throw new Error('检修等级被误删');
    }
    expect(nextLevel.conditionalDefaults).toEqual([]);
    expect(nextLevel.logicRules).toEqual([
      {
        id: 'lr-fx8',
        triggerOptionIds: ['co-l4-general'],
        targetFieldIds: ['fld-l4-remark'],
      },
    ]);
    const nextPlanDate = result.snapshot.form.fields['fld-l4-plan-date'];
    expect(
      nextPlanDate?.type === 'datetime'
        ? { logic: nextPlanDate.logic, refFieldId: nextPlanDate.refFieldId }
        : null,
    ).toEqual({ logic: 'normal', refFieldId: null });

    expect(result.summary).toEqual({
      workflow: 2,
      list: 4,
      form: 4,
      total: 10,
    });
  });

  it('新增字段发布后再删除：保存草稿和再次发布都不报错', async () => {
    __resetStoreForTest();
    const ledger = getState().ledgers.find((item) => item.id === 'L4');
    if (!ledger) {
      throw new Error('缺少种子台账 L4');
    }
    const base = deepClone(l4Snapshot());
    addField(base, newTextField(NEW_FIELD, '临时字段'));
    const start = nodeOf(base, 'wf-l4-start');
    if (start.kind !== 'start') {
      throw new Error('缺少开始节点');
    }
    start.fieldPermissions.push({
      ref: { kind: 'field', fieldId: NEW_FIELD },
      visible: true,
      editable: true,
      required: false,
    });
    base.list.columns.push({
      ref: { kind: 'field', fieldId: NEW_FIELD },
      width: 160,
      appStyle: 'subtitle',
    });

    const saved = await ledgerService.saveDraft({
      ledgerId: ledger.id,
      snapshot: base,
      baseDraftRev: ledger.draftRev,
    });
    await ledgerService.publish({
      ledgerId: ledger.id,
      baseDraftRev: saved.ledger.draftRev,
      note: 'FX8 新增字段',
    });
    const afterPublish = getState().ledgers.find(
      (item): item is LedgerFunction => item.id === ledger.id,
    );
    if (!afterPublish) {
      throw new Error('发布后缺少 L4');
    }
    expect(afterPublish.currentVersion).toBe(ledger.currentVersion + 1);

    const cleaned = deleteFieldWithRefCleanup(base, NEW_FIELD);
    const savedDelete = await ledgerService.saveDraft({
      ledgerId: ledger.id,
      snapshot: cleaned.snapshot,
      baseDraftRev: afterPublish.draftRev,
    });
    const published = await ledgerService.publish({
      ledgerId: ledger.id,
      baseDraftRev: savedDelete.ledger.draftRev,
      note: 'FX8 删除字段并清理引用',
    });
    expect(published.version).toBe(afterPublish.currentVersion + 1);
  }, 20000);
});
