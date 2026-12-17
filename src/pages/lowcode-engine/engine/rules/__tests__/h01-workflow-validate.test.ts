import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type { ApprovalNode, ConfigSnapshot, StartNode } from '../../types';

import { validateWorkflowGraph } from '../workflowValidate';

const seed = createSeedState();
const platform = {
  depts: seed.platform.depts,
  users: seed.platform.users,
  posts: seed.platform.posts,
  roles: seed.platform.roles,
  optionSources: seed.platform.optionSources,
};

function l4Snapshot(): ConfigSnapshot {
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return deepClone(snapshot);
}

function nodeOf<T extends 'start' | 'approval'>(
  snapshot: ConfigSnapshot,
  kind: T,
  id: string,
): Extract<ConfigSnapshot['workflow']['nodes'][number], { kind: T }> {
  const node = snapshot.workflow.nodes.find(
    (item) => item.id === id && item.kind === kind,
  );
  if (!node || node.kind !== kind) {
    throw new Error(`缺少节点 ${id}`);
  }
  return node as Extract<
    ConfigSnapshot['workflow']['nodes'][number],
    { kind: T }
  >;
}

function messagesOf(snapshot: ConfigSnapshot): string[] {
  return validateWorkflowGraph(snapshot.workflow, snapshot.form, platform).map(
    (issue) => issue.message,
  );
}

describe('H01 流程发布校验：节点默认值、隐藏选项（契约 v2.2）', () => {
  it('种子 L4 原样通过校验；合法默认值不报问题', () => {
    const snapshot = l4Snapshot();
    expect(
      validateWorkflowGraph(snapshot.workflow, snapshot.form, platform),
    ).toEqual([]);

    const dept = nodeOf<'approval'>(
      snapshot,
      'approval',
      'wf-l4-dept',
    ) as ApprovalNode;
    // 按种子权限取部门审批节点可编辑的文本类字段
    const editableField = Object.values(snapshot.form.fields).find(
      (field) =>
        (field.type === 'text' || field.type === 'textarea') &&
        field.status === 'enabled' &&
        !field.pendingDelete &&
        dept.fieldPermissions.some(
          (permission) =>
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === field.id &&
            permission.visible &&
            permission.editable,
        ),
    );
    if (!editableField) {
      throw new Error('缺少可编辑文本字段');
    }
    dept.fieldDefaults = [
      {
        targetFieldId: editableField.id,
        source: { kind: 'currentUser' },
      },
    ];
    expect(
      messagesOf(snapshot).filter((message) => message.includes('默认值')),
    ).toEqual([]);
  });

  it('默认值目标字段已删除、来源字段已删除、类型不兼容都会报问题', () => {
    const snapshot = l4Snapshot();
    const dept = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    ) as ApprovalNode;
    const editableTextId = dept.fieldPermissions
      .map((permission) =>
        permission.ref.kind === 'field' ? permission.ref.fieldId : '',
      )
      .find((fieldId) => {
        const field = snapshot.form.fields[fieldId];
        return (
          (field?.type === 'text' || field?.type === 'textarea') &&
          field.status === 'enabled' &&
          !field.pendingDelete &&
          dept.fieldPermissions.some(
            (permission) =>
              permission.ref.kind === 'field' &&
              permission.ref.fieldId === fieldId &&
              permission.visible &&
              permission.editable,
          )
        );
      });
    if (!editableTextId) {
      throw new Error('缺少部门审批可编辑文本字段');
    }
    dept.fieldDefaults = [
      {
        targetFieldId: 'fld-missing',
        source: { kind: 'currentUser' },
      },
      {
        targetFieldId: editableTextId,
        source: { kind: 'field', ref: { kind: 'field', fieldId: 'fld-gone' } },
      },
      {
        targetFieldId: editableTextId,
        source: {
          kind: 'field',
          ref: { kind: 'field', fieldId: 'fld-l4-level' },
        },
      },
    ];
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) =>
        message.includes('默认值引用的目标字段已删除'),
      ),
    ).toBe(true);
    expect(
      messages.some((message) =>
        message.includes('来源字段「fld-gone」已删除'),
      ),
    ).toBe(true);
    expect(messages.some((message) => message.includes('类型不兼容'))).toBe(
      true,
    );
  });

  it('默认值目标在本节点不可编辑时报问题', () => {
    const snapshot = l4Snapshot();
    const start = nodeOf<'start'>(
      snapshot,
      'start',
      'wf-l4-start',
    ) as StartNode;
    const nonEditableText = Object.values(snapshot.form.fields).find(
      (field) =>
        (field.type === 'text' || field.type === 'textarea') &&
        field.status === 'enabled' &&
        !field.pendingDelete &&
        start.fieldPermissions.some(
          (permission) =>
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === field.id &&
            permission.visible &&
            !permission.editable,
        ),
    );
    if (!nonEditableText) {
      throw new Error('开始节点缺少可见但不可编辑的文本字段');
    }
    start.fieldDefaults = [
      {
        targetFieldId: nonEditableText.id,
        source: { kind: 'fixed', value: '默认备注' },
      },
    ];
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) =>
        message.includes(
          `默认值目标字段「${nonEditableText.name}」在本节点不可编辑`,
        ),
      ),
    ).toBe(true);
  });

  it('隐藏选项指向不存在的选项时报问题', () => {
    const snapshot = l4Snapshot();
    const dept = nodeOf<'approval'>(
      snapshot,
      'approval',
      'wf-l4-dept',
    ) as ApprovalNode;
    const permission = dept.fieldPermissions.find(
      (item) =>
        item.ref.kind === 'field' && item.ref.fieldId === 'fld-l4-level',
    );
    if (!permission) {
      throw new Error('缺少检修等级字段权限');
    }
    permission.editable = true;
    permission.hiddenOptionIds = ['co-missing'];
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) =>
        message.includes('隐藏选项引用了不存在的选项'),
      ),
    ).toBe(true);
  });

  it('启用选项全部被隐藏时报问题', () => {
    const snapshot = l4Snapshot();
    const dept = nodeOf<'approval'>(
      snapshot,
      'approval',
      'wf-l4-dept',
    ) as ApprovalNode;
    const permission = dept.fieldPermissions.find(
      (item) =>
        item.ref.kind === 'field' && item.ref.fieldId === 'fld-l4-level',
    );
    if (!permission) {
      throw new Error('缺少检修等级字段权限');
    }
    permission.editable = true;
    permission.hiddenOptionIds = ['co-l4-general', 'co-l4-major'];
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) => message.includes('不能隐藏全部选项')),
    ).toBe(true);
  });
});
