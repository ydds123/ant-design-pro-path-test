import type { WorkflowConfig } from '../../../engine/types';
import { initiatorSelectNodes } from '../submit';

const workflow: WorkflowConfig = {
  nodes: [
    { id: 'start', kind: 'start', name: '开始' },
    {
      id: 'a1',
      kind: 'approval',
      name: '部门负责人审批',
      assigneeRules: [
        { kind: 'deptLeader', from: 'initiatorDept', fieldId: null },
      ],
      mode: 'any',
      ratio: null,
      fieldPermissions: [],
      allowBack: true,
    },
    {
      id: 'a2',
      kind: 'approval',
      name: '发起人选审批人',
      assigneeRules: [
        { kind: 'initiatorSelect', multiple: false },
        { kind: 'initiatorSelect', multiple: true },
      ],
      mode: 'all',
      ratio: null,
      fieldPermissions: [],
      allowBack: true,
    },
    {
      id: 'cc1',
      kind: 'cc',
      name: '抄送发起人选择',
      recipients: [{ kind: 'initiatorSelect', multiple: false }],
    },
    { id: 'end', kind: 'end', name: '结束', result: 'approved' },
  ],
  edges: [],
};

describe('提交审批弹窗：发起人自选节点（P05）', () => {
  it('按流程节点顺序找出审批与抄送节点上的「发起人自选」规则', () => {
    expect(initiatorSelectNodes(workflow)).toEqual([
      { nodeId: 'a2', nodeName: '发起人选审批人', multiple: true },
      { nodeId: 'cc1', nodeName: '抄送发起人选择', multiple: false },
    ]);
  });

  it('流程没有发起人自选节点时返回空数组（只需确认提交）', () => {
    const noSelect: WorkflowConfig = {
      nodes: [
        { id: 'start', kind: 'start', name: '开始' },
        {
          id: 'a1',
          kind: 'approval',
          name: '审批',
          assigneeRules: [{ kind: 'users', userIds: ['u1'] }],
          mode: 'any',
          ratio: null,
          fieldPermissions: [],
          allowBack: true,
        },
        { id: 'end', kind: 'end', name: '结束', result: 'approved' },
      ],
      edges: [],
    };
    expect(initiatorSelectNodes(noSelect)).toEqual([]);
  });
});
