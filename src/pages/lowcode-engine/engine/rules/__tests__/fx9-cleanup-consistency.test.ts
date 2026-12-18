import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  ConfigSnapshot,
  SelectField,
  TextField,
  WorkflowNode,
} from '../../types';
import { deleteFieldWithRefCleanup } from '../fieldRefCleanup';
import { applyPublish } from '../publishApply';

const NEW_FIELD = 'fld-fx9-new';
const KEEP_FIELD = 'fld-l4-device';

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

/** 一份同时被流程、列表与表单规则引用的草稿。 */
function referencedDraft(): ConfigSnapshot {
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
    fieldIds: [NEW_FIELD, KEEP_FIELD],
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
  snapshot.workflow.document.deptFieldId = NEW_FIELD;

  snapshot.list.columns.push({
    ref: { kind: 'field', fieldId: NEW_FIELD },
    width: 160,
    filterable: true,
    appStyle: 'subtitle',
  });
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
  snapshot.list.batchWhitelist = {
    web: [NEW_FIELD, KEEP_FIELD],
    app: [NEW_FIELD],
  };

  const level = snapshot.form.fields['fld-l4-level'];
  if (!level || level.type !== 'select') {
    throw new Error('缺少检修等级选择器');
  }
  const select: SelectField = level;
  select.conditionalDefaults = [
    {
      id: 'cd-fx9',
      triggerOptionId: 'co-l4-general',
      assignments: [
        {
          targetFieldId: NEW_FIELD,
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: KEEP_FIELD },
          },
        },
        {
          targetFieldId: 'fld-l4-remark',
          source: { kind: 'field', ref: { kind: 'field', fieldId: NEW_FIELD } },
        },
      ],
    },
  ];
  select.logicRules = [
    {
      id: 'lr-fx9',
      triggerOptionIds: ['co-l4-general'],
      targetFieldIds: [NEW_FIELD, 'fld-l4-remark'],
    },
  ];

  const planDate = snapshot.form.fields['fld-l4-plan-date'];
  if (!planDate || planDate.type !== 'datetime') {
    throw new Error('缺少计划日期');
  }
  planDate.range = {
    min: {
      kind: 'field',
      fieldId: NEW_FIELD,
      offset: { value: 0, unit: 'day' },
    },
    max: null,
  };

  return snapshot;
}

describe('删除字段清理与发布裁剪结果一致（FX9 验收 2）', () => {
  it('同一份草稿分别经过删除字段清理与发布裁剪，流程与列表引用一致', () => {
    const draft = referencedDraft();

    const deleted = deleteFieldWithRefCleanup(deepClone(draft), NEW_FIELD);

    const state = createSeedState();
    const ledger = state.ledgers.find((item) => item.id === 'L4');
    if (!ledger) {
      throw new Error('缺少种子台账 L4');
    }
    const pendingDraft = deepClone(draft);
    const pendingField = pendingDraft.form.fields[NEW_FIELD];
    if (!pendingField) {
      throw new Error('缺少待删除字段');
    }
    pendingField.pendingDelete = true;
    ledger.draft = pendingDraft;
    const published = applyPublish(state, 'L4', {
      note: '',
      userId: 'u-zhangsan',
      now: '2026-12-16 10:00:00',
    });

    expect(published.snapshot.workflow).toEqual(deleted.snapshot.workflow);
    expect(published.snapshot.list).toEqual(deleted.snapshot.list);
    expect(published.snapshot.form).toEqual(deleted.snapshot.form);

    // 流程与列表里不再残留对已删除字段的引用，且保留其它字段引用。
    expect(
      JSON.stringify({
        workflow: published.snapshot.workflow,
        list: published.snapshot.list,
      }),
    ).not.toContain(NEW_FIELD);
    expect(JSON.stringify(published.snapshot.list)).toContain(KEEP_FIELD);
  });
});
