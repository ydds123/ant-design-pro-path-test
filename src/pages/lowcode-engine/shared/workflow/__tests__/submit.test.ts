import type { WorkflowConfig } from '../../../engine/types';
import { initiatorSelectNodes } from '../submit';

const emptySpec = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

const workflow: WorkflowConfig = {
  statusSourceId: 'os-wf-status',
  actionStatus: { back: null, withdraw: null, terminate: null },
  document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
  nodes: [
    {
      id: 'start',
      kind: 'start',
      name: '开始',
      position: { x: 0, y: 0 },
      statusOptionId: 'oi-wf-draft',
      fieldPermissions: [],
      fieldDefaults: [],
    },
    {
      id: 'a1',
      kind: 'approval',
      name: '部门负责人审批',
      position: { x: 0, y: 0 },
      defaultComment: '',
      statusOptionId: 'oi-wf-pending',
      assignee: emptySpec,
      sign: { required: false, sameAsApprover: true, signers: emptySpec },
      mode: 'any',
      ratio: null,
      fieldPermissions: [],
      fieldDefaults: [],
      operations: { back: true, terminate: true, transfer: false },
    },
    {
      id: 'end',
      kind: 'end',
      name: '结束',
      position: { x: 0, y: 0 },
      result: 'approved',
      statusOptionId: 'oi-wf-approved',
    },
  ],
  edges: [],
};

describe('提交审批弹窗（契约 v2.0）', () => {
  it('v2.0 取消发起人自选，提交时不需要再选择节点办理人', () => {
    expect(initiatorSelectNodes(workflow)).toEqual([]);
  });
});
