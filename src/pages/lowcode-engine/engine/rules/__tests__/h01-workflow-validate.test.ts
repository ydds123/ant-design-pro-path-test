import { deepClone } from '../../clone';
import { createSeedState } from '../../seed';
import type { ConfigSnapshot } from '../../types';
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

function messagesOf(snapshot: ConfigSnapshot): string[] {
  return validateWorkflowGraph(snapshot.workflow, snapshot.form, platform).map(
    (issue) => issue.message,
  );
}

describe('流程发布校验（契约 v3.0 移除节点默认值与隐藏选项校验）', () => {
  it('种子 L4 原样通过校验', () => {
    const snapshot = l4Snapshot();
    expect(
      validateWorkflowGraph(snapshot.workflow, snapshot.form, platform),
    ).toEqual([]);
  });

  it('节点字段权限引用不存在或已停用的字段时报问题', () => {
    const snapshot = l4Snapshot();
    const dept = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-dept',
    );
    if (!dept || dept.kind !== 'approval') {
      throw new Error('缺少部门负责人审批节点');
    }
    dept.fieldPermissions.push({
      ref: { kind: 'field', fieldId: 'fld-gone' },
      visible: true,
      editable: false,
      required: false,
    });
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) =>
        message.includes('字段权限引用了不存在或已停用的字段'),
      ),
    ).toBe(true);
  });

  it('节点状态选项失效时报问题', () => {
    const snapshot = l4Snapshot();
    const start = snapshot.workflow.nodes.find(
      (node) => node.id === 'wf-l4-start',
    );
    if (!start || start.kind !== 'start') {
      throw new Error('缺少开始节点');
    }
    start.statusOptionId = 'oi-missing';
    const messages = messagesOf(snapshot);
    expect(
      messages.some((message) => message.includes('节点状态不存在或已停用')),
    ).toBe(true);
  });
});
