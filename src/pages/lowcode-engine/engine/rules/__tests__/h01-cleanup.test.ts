import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type {
  ApprovalNode,
  ConfigSnapshot,
  SelectField,
  TextField,
} from '../../types';
import {
  deleteFieldWithRefCleanup,
  fieldRefCleanupMessage,
  removeWorkflowHiddenOptionRefs,
} from '../fieldRefCleanup';
import { pendingDeleteImpacts } from '../publishPreview';

const NEW_FIELD = 'fld-h01-new';

function l4Snapshot(): ConfigSnapshot {
  const l4 = createSeedState().ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return deepClone(snapshot);
}

function newTextField(): TextField {
  return {
    id: NEW_FIELD,
    type: 'text',
    name: '新增被引用字段',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-17 09:00:00',
    binding: {
      kind: 'column',
      column: 'f_h01_new_1768000000000',
      columnStatus: 'ready',
    },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

describe('H01 字段引用清理与发布影响清单（契约 v2.2）', () => {
  it('删除被节点默认值引用（目标和来源）的字段：影响清单列出流程，引用被清理且 toast 计数', () => {
    const snapshot = l4Snapshot();
    const field = newTextField();
    snapshot.form.fields[field.id] = field;
    const group = snapshot.form.canvas.find((node) => node.kind === 'group');
    if (!group || group.kind !== 'group') {
      throw new Error('缺少分组');
    }
    group.fieldIds.push(field.id);
    const start = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-start',
    );
    if (!start || start.kind !== 'start') {
      throw new Error('缺少开始节点');
    }
    start.fieldDefaults = [
      {
        targetFieldId: field.id,
        source: { kind: 'currentUser' },
      },
    ];
    const dept = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    ) as ApprovalNode;
    dept.fieldDefaults = [
      {
        targetFieldId: 'fld-l4-remark',
        source: { kind: 'field', ref: { kind: 'field', fieldId: field.id } },
      },
    ];

    expect(pendingDeleteImpacts(snapshot, field.id)).toContain('流程');

    const cleaned = deleteFieldWithRefCleanup(snapshot, field.id);
    const nextStart = cleaned.snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-start',
    );
    if (!nextStart || nextStart.kind !== 'start') {
      throw new Error('缺少开始节点');
    }
    expect(nextStart.fieldDefaults).toEqual([]);
    const nextDept = cleaned.snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    ) as ApprovalNode;
    expect(nextDept.fieldDefaults).toEqual([]);
    expect(cleaned.summary.workflow).toBe(2);
    expect(fieldRefCleanupMessage('新增被引用字段', cleaned.summary)).toContain(
      '并同步清理 2 处引用：流程 2',
    );
  });

  it('删除自定义选项时去掉节点 hiddenOptionIds 中对应的选项 id', () => {
    const snapshot = l4Snapshot();
    const dept = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    ) as ApprovalNode;
    const permission = dept.fieldPermissions.find(
      (item) =>
        item.ref.kind === 'field' && item.ref.fieldId === 'fld-l4-level',
    );
    if (!permission) {
      throw new Error('缺少检修等级字段权限');
    }
    permission.hiddenOptionIds = ['co-l4-major', 'co-l4-general'];
    const removed = removeWorkflowHiddenOptionRefs(
      snapshot.workflow,
      'fld-l4-level',
      new Set(['co-l4-major']),
    );
    expect(removed).toBe(1);
    expect(permission.hiddenOptionIds).toEqual(['co-l4-general']);

    const level = snapshot.form.fields['fld-l4-level'] as SelectField;
    expect(level.type).toBe('select');
  });
});
