import { deepClone } from '../../clone';
import type {
  ConfigSnapshot,
  FieldValue,
  FormConfig,
  LedgerRecord,
  NodeFieldPermission,
  WorkflowConfig,
  WorkflowNode,
} from '../../types';
import {
  advance,
  applyFieldPermissions,
  defaultFieldPermissions,
  defaultWorkflow,
  evalCondition,
  isApprovalInvolved,
  taskPassed,
} from '../workflow';

const emptySpec = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

function nodePos() {
  return { x: 0, y: 0 };
}

function startNode(id = 'start'): WorkflowNode {
  return {
    id,
    kind: 'start',
    name: '申请阶段',
    position: nodePos(),
    statusOptionId: 'oi-wf-draft',
    fieldPermissions: [],
    fieldDefaults: [],
  };
}

function endNode(
  id = 'end',
  result: 'approved' | 'terminated' = 'approved',
): WorkflowNode {
  return {
    id,
    kind: 'end',
    name: result === 'approved' ? '通过' : '终止',
    position: nodePos(),
    result,
    statusOptionId:
      result === 'approved' ? 'oi-wf-approved' : 'oi-wf-terminated',
  };
}

function approvalNode(
  id = 'a1',
  name = '部门负责人审批',
  extra: Partial<Extract<WorkflowNode, { kind: 'approval' }>> = {},
): Extract<WorkflowNode, { kind: 'approval' }> {
  return {
    id,
    kind: 'approval',
    name,
    position: nodePos(),
    defaultComment: '同意。',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [
      {
        key: 'approve',
        label: '审批',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'draft',
        label: '暂存',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'back',
        label: '退回',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'terminate',
        label: '终止',
        category: 'other',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: emptySpec,
    sign: {
      required: false,
      scope: 'any',
      signers: emptySpec,
      multiple: false,
    },
    mode: 'any',
    ratio: null,
    ...extra,
  };
}

function workflowOf(nodes: WorkflowNode[], edges: WorkflowConfig['edges']) {
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: {
      back: 'oi-wf-rejected',
      withdraw: 'oi-wf-withdrawn',
      terminate: 'oi-wf-terminated',
    },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes,
    edges,
  } satisfies WorkflowConfig;
}

function edge(
  id: string,
  sourceId: string,
  targetId: string,
  extra: Partial<WorkflowConfig['edges'][number]> = {},
) {
  return {
    id,
    sourceId,
    targetId,
    condition: null,
    isDefault: false,
    ...extra,
  };
}

function makeRecord(id = '10001'): LedgerRecord {
  return {
    id,
    ledgerId: 'L4',
    values: {},
    sys: {
      createDeptId: 'd-it',
      createBy: 'u-zhangsan',
      updateDeptId: 'd-it',
      updateBy: 'u-zhangsan',
      createTime: '2026-12-15 08:30:00',
      updateTime: '2026-12-15 08:30:00',
      businessNo: null,
      version: 1,
      status: 'oi-wf-draft',
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
    },
    deleted: false,
    rev: 1,
  };
}

function simpleForm(): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'g1',
        name: '分组',
        fieldIds: ['f-text', 'f-sys'],
      },
    ],
    fields: {
      'f-text': {
        id: 'f-text',
        type: 'text',
        name: '检修内容',
        status: 'enabled',
        pendingDelete: false,
        removedFromCanvas: false,
        required: true,
        widthRatio: 50,
        tipHtml: '',
        createdAt: '',
        binding: { kind: 'column', column: 'c1', columnStatus: 'ready' },
        maxLength: 32,
        defaultValue: '',
        unique: false,
      },
      'f-sys': {
        id: 'f-sys',
        type: 'system',
        name: '创建人',
        status: 'enabled',
        pendingDelete: false,
        removedFromCanvas: false,
        required: false,
        widthRatio: 50,
        tipHtml: '',
        createdAt: '',
        binding: { kind: 'system', systemKey: 'createBy' },
        systemKey: 'createBy',
      },
    },
  };
}

describe('evalCondition 条件求值（契约 v2.0）', () => {
  const cond = (
    op: 'eq' | 'ne',
    value: FieldValue,
    match: 'all' | 'any' = 'all',
  ) => ({
    match,
    rules: [{ ref: { kind: 'field' as const, fieldId: 'f1' }, op, value }],
  });

  it('文本、数值与空值比较', () => {
    expect(evalCondition(cond('eq', '重大'), { f1: '重大' }, null)).toBe(true);
    expect(evalCondition(cond('ne', '重大'), { f1: '重大' }, null)).toBe(false);
    expect(evalCondition(cond('eq', 3), { f1: 3 }, null)).toBe(true);
    expect(evalCondition(cond('eq', '3'), { f1: 3 }, null)).toBe(true);
    expect(evalCondition(cond('eq', 'a'), { f1: null }, null)).toBe(false);
    expect(evalCondition(cond('eq', null), { f1: null }, null)).toBe(true);
  });

  it('选择器按 OptionRef.id 集合比较，多规则 all / any', () => {
    const actual: FieldValue = [
      { sourceId: 'custom:f1', id: 'major', label: '重大' },
      { sourceId: 'custom:f1', id: 'other', label: '其他' },
    ];
    expect(
      evalCondition(
        cond('eq', [{ sourceId: 'custom:f1', id: 'major', label: '重大' }]),
        { f1: actual },
        null,
      ),
    ).toBe(true);
    const twoRules = {
      match: 'any' as const,
      rules: [
        {
          ref: { kind: 'field' as const, fieldId: 'f1' },
          op: 'eq' as const,
          value: '不存在',
        },
        {
          ref: { kind: 'field' as const, fieldId: 'f2' },
          op: 'eq' as const,
          value: 'x',
        },
      ],
    };
    expect(evalCondition(twoRules, { f1: 'a', f2: 'x' }, null)).toBe(true);
  });

  it('系统字段取值来自记录', () => {
    const record = makeRecord();
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref: { kind: 'system', key: 'createDept' },
              op: 'eq',
              value: 'd-it',
            },
          ],
        },
        {},
        record,
      ),
    ).toBe(true);
  });
});

describe('advance 推进到下一节点（契约 v2.0）', () => {
  const base = workflowOf(
    [startNode(), approvalNode('dept'), endNode()],
    [edge('e1', 'start', 'dept'), edge('e2', 'dept', 'end')],
  );

  it('经过审批节点走到结束节点', () => {
    const result = advance(base, 'start', {}, makeRecord());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.target.id).toBe('dept');
      expect(result.ccNodes).toEqual([]);
    }
  });

  it('条件节点按第一条命中的非默认出线，否则默认出线，并收集抄送节点', () => {
    const majorValue: FieldValue = [
      { sourceId: 'custom:f1', id: 'major', label: '重大' },
    ];
    const config = workflowOf(
      [
        startNode(),
        approvalNode('dept'),
        {
          id: 'cond',
          kind: 'condition',
          name: '是否重大检修',
          position: nodePos(),
        },
        approvalNode('equip', '设备部审批'),
        {
          id: 'cc',
          kind: 'cc',
          name: '抄送安环部',
          position: nodePos(),
          recipients: emptySpec,
        },
        endNode(),
      ],
      [
        edge('e1', 'start', 'dept'),
        edge('e2', 'dept', 'cond'),
        edge('e3', 'cond', 'equip', {
          condition: {
            match: 'all',
            rules: [
              {
                ref: { kind: 'field', fieldId: 'f1' },
                op: 'eq',
                value: majorValue,
              },
            ],
          },
        }),
        edge('e4', 'cond', 'end', { isDefault: true }),
        edge('e5', 'equip', 'cc'),
        edge('e6', 'cc', 'end'),
      ],
    );
    const major = advance(config, 'dept', { f1: majorValue }, makeRecord());
    expect(major.ok).toBe(true);
    if (major.ok) {
      expect(major.target.id).toBe('equip');
    }
    const general = advance(
      config,
      'dept',
      {
        f1: [{ sourceId: 'custom:f1', id: 'general', label: '一般' }],
      },
      makeRecord(),
    );
    expect(general.ok).toBe(true);
    if (general.ok) {
      expect(general.target.id).toBe('end');
      expect(general.ccNodes).toEqual([]);
    }
    const equipDone = advance(
      config,
      'equip',
      { f1: majorValue },
      makeRecord(),
    );
    expect(equipDone.ok).toBe(true);
    if (equipDone.ok) {
      expect(equipDone.target.id).toBe('end');
      expect(equipDone.ccNodes.map((node) => node.id)).toEqual(['cc']);
    }
  });

  it('无后续节点 / 缺默认出线 / 环路返回错误', () => {
    const noOut = workflowOf([startNode()], []);
    expect(advance(noOut, 'start', {}, null).ok).toBe(false);
    const noDefault = workflowOf(
      [
        startNode(),
        {
          id: 'cond',
          kind: 'condition',
          name: '分支',
          position: nodePos(),
        },
        endNode(),
      ],
      [
        edge('e1', 'start', 'cond'),
        edge('e2', 'cond', 'end'),
        edge('e3', 'cond', 'start'),
      ],
    );
    expect(advance(noDefault, 'cond', {}, null).ok).toBe(false);
    const cycle = workflowOf(
      [startNode(), approvalNode('a'), endNode()],
      [edge('e1', 'start', 'a'), edge('e2', 'a', 'a')],
    );
    expect(advance(cycle, 'a', {}, null).ok).toBe(false);
  });
});

describe('taskPassed 任务达成（契约 v2.0）', () => {
  it('any 一人同意；ratio 按比例；openToAll 按任意一人', () => {
    const base = {
      mode: 'any' as const,
      ratio: null,
      assigneeIds: ['u1', 'u2'],
      approvedByIds: [] as string[],
    };
    expect(taskPassed({ ...base, approvedByIds: ['u1'] })).toBe(true);
    expect(taskPassed(base)).toBe(false);
    expect(
      taskPassed({ ...base, mode: 'ratio', ratio: 50, approvedByIds: ['u1'] }),
    ).toBe(true);
    expect(
      taskPassed({
        ...base,
        mode: 'ratio',
        ratio: 50,
        assigneeIds: ['u1', 'u2', 'u3'],
        approvedByIds: ['u1'],
      }),
    ).toBe(false);
    expect(
      taskPassed({
        ...base,
        openToAll: true,
        assigneeIds: [],
        approvedByIds: ['u9'],
      }),
    ).toBe(true);
    expect(
      taskPassed({ ...base, assigneeIds: [], approvedByIds: ['u1'] }),
    ).toBe(false);
  });
});

describe('字段权限与默认流程（契约 v2.0）', () => {
  const form = simpleForm();

  it('applyFieldPermissions 按节点权限过滤画布并覆盖必填', () => {
    const perms: NodeFieldPermission[] = [
      {
        ref: { kind: 'field', fieldId: 'f-text' },
        visible: true,
        editable: true,
        required: true,
      },
      {
        ref: { kind: 'system', key: 'createBy' },
        visible: true,
        editable: true,
        required: false,
      },
    ];
    const result = applyFieldPermissions(form, perms);
    expect(result.editableFieldIds).toEqual(['f-text']);
    expect(result.form.fields['f-text'].required).toBe(true);
    expect(result.form.fields['f-sys'].required).toBe(false);
  });

  it('defaultFieldPermissions 包含系统字段的 system 写法', () => {
    const perms = defaultFieldPermissions(form);
    expect(perms).toEqual([
      {
        ref: { kind: 'field', fieldId: 'f-text' },
        visible: true,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'system', key: 'createBy' },
        visible: true,
        editable: false,
        required: false,
      },
    ]);
  });

  it('defaultWorkflow 生成带状态字典、画布坐标的 开始→部门负责人审批→结束', () => {
    const ids = ['n-start', 'n-dept', 'n-end', 'e1', 'e2'];
    let index = 0;
    const workflow = defaultWorkflow(form, () => ids[index++] ?? 'x');
    expect(workflow.statusSourceId).toBe('os-wf-status');
    expect(workflow.actionStatus).toEqual({
      back: 'oi-wf-rejected',
      withdraw: 'oi-wf-withdrawn',
      terminate: 'oi-wf-terminated',
    });
    expect(workflow.nodes.map((node) => node.kind)).toEqual([
      'start',
      'approval',
      'end',
    ]);
    const approval = workflow.nodes[1];
    expect(approval.kind).toBe('approval');
    if (approval.kind === 'approval') {
      expect(approval.assignee.posts).toEqual({
        source: 'fixed',
        ids: ['post-dept-leader'],
      });
      expect(approval.operations).toEqual([
        {
          key: 'approve',
          label: '审批',
          category: 'primary',
          effectAfterNodeId: null,
        },
        {
          key: 'draft',
          label: '暂存',
          category: 'primary',
          effectAfterNodeId: null,
        },
      ]);
      expect(approval.operationsConfigured).toBe(false);
      expect(approval.fieldPermissionsConfigured).toBe(false);
      expect(approval.sign).toMatchObject({
        required: false,
        scope: 'any',
        multiple: false,
      });
      expect(approval.statusOptionId).toBe('oi-wf-processing');
    }
    expect(
      workflow.nodes.every(
        (node) => node.position.x >= 80 && node.position.y >= 200,
      ),
    ).toBe(true);
  });

  it('isApprovalInvolved 取菜单配置', () => {
    const snapshot = {
      menu: { involveApproval: true },
      workflow: defaultWorkflow(form, () => 'id'),
    } as unknown as ConfigSnapshot;
    expect(isApprovalInvolved(snapshot)).toBe(true);
    const clone = deepClone(snapshot);
    clone.menu.involveApproval = false;
    expect(isApprovalInvolved(clone)).toBe(false);
  });
});
