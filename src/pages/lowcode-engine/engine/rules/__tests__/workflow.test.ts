import {
  LEDGER_OP_LABELS,
  SERVICE_OPS,
  WORKFLOW_STATUS_LABELS,
} from '../../constants';
import { createSeedState } from '../../seed';
import type {
  AssigneeRule,
  Dept,
  FieldValue,
  FormConfig,
  LedgerRecord,
  NodeFieldPermission,
  Role,
  User,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
  WorkflowTask,
} from '../../types';
import { createEmptySnapshot } from '../draftDefaults';
import { createField } from '../fieldFactory';
import {
  advance,
  applyFieldPermissions,
  defaultFieldPermissions,
  defaultWorkflow,
  evalCondition,
  resolveAssignees,
  taskPassed,
  validateWorkflowStructure,
  WORKFLOW_CONDITION_MAX,
  writeback,
} from '../workflow';

const NOW = '2026-12-15 09:00:00';

function makeRole(id: string): Role {
  return {
    id,
    name: id,
    menuIds: [],
    buttonPermKeys: [],
    dataScope: 'all',
    consolePerms: {
      enter: false,
      create: false,
      edit: false,
      publish: false,
      dedupe: false,
    },
    autoGrantNewLedgers: false,
  };
}

function makeDept(id: string, leaderId: string | null): Dept {
  return {
    id,
    name: id,
    parentId: null,
    order: 10,
    enabled: true,
    leaderId,
  };
}

function makeUser(
  id: string,
  deptId: string,
  roleIds: string[],
  enabled = true,
): User {
  return { id, name: id, deptId, roleIds, enabled };
}

function makeRecord(
  id: string,
  overrides: Partial<LedgerRecord['sys']> = {},
): LedgerRecord {
  return {
    id,
    ledgerId: 'L1',
    values: {},
    sys: {
      createDeptId: 'd1',
      createBy: 'u1',
      updateDeptId: 'd1',
      updateBy: 'u1',
      createTime: NOW,
      updateTime: NOW,
      businessNo: null,
      version: 1,
      status: null,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
      ...overrides,
    },
    deleted: false,
    rev: 1,
  };
}

describe('resolveAssignees 办理人解析', () => {
  const users = [
    makeUser('u1', 'd1', ['r1']),
    makeUser('u2', 'd2', ['r2']),
    makeUser('u3', 'd1', ['r1'], false),
    makeUser('u4', 'd3', ['r2']),
  ];
  const roles = [makeRole('r1'), makeRole('r2')];
  const depts = [
    makeDept('d1', 'u2'),
    makeDept('d2', 'u4'),
    makeDept('d3', null),
  ];
  const baseCtx = {
    users,
    roles,
    depts,
    initiatorId: 'u1',
    values: {} as Record<string, FieldValue>,
    selected: undefined as string[] | undefined,
  };

  it('五种规则各一例', () => {
    expect(
      resolveAssignees([{ kind: 'users', userIds: ['u1'] }], baseCtx),
    ).toEqual(['u1']);
    expect(
      resolveAssignees([{ kind: 'roles', roleIds: ['r2'] }], baseCtx),
    ).toEqual(['u2', 'u4']);
    expect(
      resolveAssignees(
        [{ kind: 'deptLeader', from: 'initiatorDept', fieldId: null }],
        baseCtx,
      ),
    ).toEqual(['u2']);
    expect(
      resolveAssignees(
        [{ kind: 'deptLeader', from: 'formField', fieldId: 'fld-dept' }],
        {
          ...baseCtx,
          values: {
            'fld-dept': [{ sourceId: 'dept', id: 'd2', label: '设备部' }],
          },
        },
      ),
    ).toEqual(['u4']);
    expect(
      resolveAssignees([{ kind: 'formField', fieldId: 'fld-user' }], {
        ...baseCtx,
        values: {
          'fld-user': [{ sourceId: 'employee', id: 'u4', label: 'u4' }],
        },
      }),
    ).toEqual(['u4']);
    expect(
      resolveAssignees([{ kind: 'initiatorSelect', multiple: true }], {
        ...baseCtx,
        selected: ['u4', 'u2'],
      }),
    ).toEqual(['u2', 'u4']);
  });

  it('多条规则取并集并去重，结果按 users 原顺序', () => {
    const rules: AssigneeRule[] = [
      { kind: 'initiatorSelect', multiple: true },
      { kind: 'roles', roleIds: ['r2'] },
      { kind: 'users', userIds: ['u1', 'u2'] },
    ];
    expect(
      resolveAssignees(rules, {
        ...baseCtx,
        selected: ['u2', 'u1'],
      }),
    ).toEqual(['u1', 'u2', 'u4']);
  });

  it('停用用户被剔除', () => {
    expect(
      resolveAssignees(
        [
          { kind: 'users', userIds: ['u1', 'u3'] },
          { kind: 'roles', roleIds: ['r1'] },
        ],
        baseCtx,
      ),
    ).toEqual(['u1']);
  });

  it('部门无负责人时该规则得到空集', () => {
    expect(
      resolveAssignees(
        [{ kind: 'deptLeader', from: 'formField', fieldId: 'fld-dept' }],
        {
          ...baseCtx,
          values: {
            'fld-dept': [{ sourceId: 'dept', id: 'd3', label: 'd3' }],
          },
        },
      ),
    ).toEqual([]);
  });
});

describe('evalCondition 条件求值', () => {
  const record = makeRecord('10001', { status: 'waiting' });

  it('选择器按 OptionRef.id 集合比较：eq 包含即命中，ne 取反', () => {
    const values: Record<string, FieldValue> = {
      fld: [
        { sourceId: 'custom:fld', id: 'opt-a', label: 'A' },
        { sourceId: 'custom:fld', id: 'opt-b', label: 'B' },
      ],
    };
    const ref = { kind: 'field' as const, fieldId: 'fld' };
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref,
              op: 'eq',
              value: [{ sourceId: 'custom:fld', id: 'opt-a', label: 'A' }],
            },
          ],
        },
        values,
        null,
      ),
    ).toBe(true);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref,
              op: 'eq',
              value: [{ sourceId: 'custom:fld', id: 'opt-c', label: 'C' }],
            },
          ],
        },
        values,
        null,
      ),
    ).toBe(false);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref,
              op: 'ne',
              value: [{ sourceId: 'custom:fld', id: 'opt-a', label: 'A' }],
            },
          ],
        },
        values,
        null,
      ),
    ).toBe(false);
  });

  it('文本按规范化后全等，数值按数值相等', () => {
    const values: Record<string, FieldValue> = { fld: '  文本  ', fldNum: 2 };
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            { ref: { kind: 'field', fieldId: 'fld' }, op: 'eq', value: '文本' },
          ],
        },
        values,
        null,
      ),
    ).toBe(true);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            { ref: { kind: 'field', fieldId: 'fld' }, op: 'eq', value: '其它' },
          ],
        },
        values,
        null,
      ),
    ).toBe(false);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref: { kind: 'field', fieldId: 'fldNum' },
              op: 'eq',
              value: 2,
            },
          ],
        },
        values,
        null,
      ),
    ).toBe(true);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref: { kind: 'field', fieldId: 'fldNum' },
              op: 'eq',
              value: 3,
            },
          ],
        },
        values,
        null,
      ),
    ).toBe(false);
  });

  it('空值只与空值相等', () => {
    const values: Record<string, FieldValue> = { empty: null, blank: '   ' };
    const emptyRef = { kind: 'field' as const, fieldId: 'empty' };
    const blankRef = { kind: 'field' as const, fieldId: 'blank' };
    expect(
      evalCondition(
        { match: 'all', rules: [{ ref: emptyRef, op: 'eq', value: null }] },
        values,
        null,
      ),
    ).toBe(true);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [{ ref: emptyRef, op: 'eq', value: '有值' }],
        },
        values,
        null,
      ),
    ).toBe(false);
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [{ ref: emptyRef, op: 'ne', value: '有值' }],
        },
        values,
        null,
      ),
    ).toBe(true);
    expect(
      evalCondition(
        { match: 'all', rules: [{ ref: blankRef, op: 'eq', value: null }] },
        values,
        null,
      ),
    ).toBe(true);
  });

  it('match all 全部命中才为真，any 任一命中即为真', () => {
    const values: Record<string, FieldValue> = { a: 'x', b: 1 };
    const rules: Array<{
      ref: { kind: 'field'; fieldId: string };
      op: 'eq';
      value: FieldValue;
    }> = [
      { ref: { kind: 'field', fieldId: 'a' }, op: 'eq', value: 'x' },
      { ref: { kind: 'field', fieldId: 'b' }, op: 'eq', value: 2 },
    ];
    expect(evalCondition({ match: 'all', rules }, values, null)).toBe(false);
    expect(evalCondition({ match: 'any', rules }, values, null)).toBe(true);
  });

  it('系统字段条件从 record.sys 取值', () => {
    expect(
      evalCondition(
        {
          match: 'all',
          rules: [
            {
              ref: { kind: 'system', key: 'status' },
              op: 'eq',
              value: 'waiting',
            },
          ],
        },
        {},
        record,
      ),
    ).toBe(true);
  });
});

function l4Workflow(): WorkflowConfig {
  const seed = createSeedState();
  const ledger = seed.ledgers.find((item) => item.id === 'L4');
  const workflow = ledger?.versions[0]?.snapshot.workflow;
  if (!workflow) {
    throw new Error('L4 种子缺少流程');
  }
  return workflow;
}

function l4LevelValue(level: 'general' | 'major'): FieldValue {
  return [
    {
      sourceId: 'custom:fld-l4-level',
      id: level === 'major' ? 'co-l4-major' : 'co-l4-general',
      label: level === 'major' ? '重大' : '一般',
    },
  ];
}

function l4Values(level: 'general' | 'major'): Record<string, FieldValue> {
  return { 'fld-l4-level': l4LevelValue(level) };
}

describe('advance 流程推进', () => {
  const workflow = l4Workflow();

  it('L4：重大检修从部门负责人审批进入设备部审批；一般检修直接到「通过」结束', () => {
    const major = advance(workflow, 'wf-l4-dept', l4Values('major'), null);
    expect(major.ok).toBe(true);
    if (major.ok) {
      expect(major.target.id).toBe('wf-l4-equip');
      expect(major.target.kind).toBe('approval');
      expect(major.ccNodes).toEqual([]);
    }

    const general = advance(workflow, 'wf-l4-dept', l4Values('general'), null);
    expect(general.ok).toBe(true);
    if (general.ok) {
      expect(general.target.kind).toBe('end');
      expect(general.target.id).toBe('wf-l4-end');
      expect(general.target.kind === 'end' && general.target.result).toBe(
        'approved',
      );
    }
  });

  it('L4：从开始节点走到首个审批节点', () => {
    const result = advance(workflow, 'wf-l4-start', l4Values('major'), null);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.target.id).toBe('wf-l4-dept');
    }
  });

  it('L4：经过抄送节点时 ccNodes 含「通知安环部」', () => {
    const result = advance(workflow, 'wf-l4-equip', l4Values('major'), null);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.target.kind).toBe('end');
      expect(result.ccNodes.map((node) => node.id)).toEqual(['wf-l4-cc']);
      expect(result.ccNodes[0]?.name).toBe('通知安环部');
    }
  });

  it('构造环返回错误', () => {
    const cycle: WorkflowConfig = {
      enabled: true,
      nodes: [
        { id: 's', kind: 'start', name: '开始' },
        { id: 'c', kind: 'condition', name: '分支' },
        { id: 'e', kind: 'end', name: '通过', result: 'approved' },
      ],
      edges: [
        {
          id: 'e1',
          sourceId: 's',
          targetId: 'c',
          condition: null,
          isDefault: false,
        },
        {
          id: 'e2',
          sourceId: 'c',
          targetId: 'c',
          condition: {
            match: 'all',
            rules: [
              {
                ref: { kind: 'field', fieldId: 'fld' },
                op: 'eq',
                value: 'x',
              },
            ],
          },
          isDefault: false,
        },
        {
          id: 'e3',
          sourceId: 'c',
          targetId: 'e',
          condition: null,
          isDefault: true,
        },
      ],
    };
    const result = advance(cycle, 's', { fld: 'x' }, null);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain('循环');
    }
  });

  it('无路可走返回错误', () => {
    const broken: WorkflowConfig = {
      enabled: true,
      nodes: [
        { id: 's', kind: 'start', name: '开始' },
        {
          id: 'a',
          kind: 'approval',
          name: '审批',
          assigneeRules: [],
          mode: 'any',
          ratio: null,
          fieldPermissions: [],
          allowBack: true,
        },
      ],
      edges: [],
    };
    const result = advance(broken, 's', {}, null);
    expect(result.ok).toBe(false);
  });
});

describe('taskPassed 任务达成', () => {
  const base: Pick<
    WorkflowTask,
    'mode' | 'ratio' | 'assigneeIds' | 'approvedByIds'
  > = {
    mode: 'any',
    ratio: null,
    assigneeIds: ['u1', 'u2'],
    approvedByIds: [],
  };

  it('any：一人同意即通过', () => {
    expect(taskPassed({ ...base, approvedByIds: ['u1'] })).toBe(true);
    expect(taskPassed({ ...base, approvedByIds: [] })).toBe(false);
  });

  it('all：全部同意才通过', () => {
    expect(taskPassed({ ...base, mode: 'all', approvedByIds: ['u1'] })).toBe(
      false,
    );
    expect(
      taskPassed({ ...base, mode: 'all', approvedByIds: ['u1', 'u2'] }),
    ).toBe(true);
  });

  it('ratio：50% 时 2 人中 1 人同意为真，边界 100% 需全部同意', () => {
    expect(
      taskPassed({
        ...base,
        mode: 'ratio',
        ratio: 50,
        approvedByIds: ['u1'],
      }),
    ).toBe(true);
    expect(
      taskPassed({
        ...base,
        mode: 'ratio',
        ratio: 50,
        approvedByIds: [],
      }),
    ).toBe(false);
    expect(
      taskPassed({
        ...base,
        mode: 'ratio',
        ratio: 100,
        approvedByIds: ['u1'],
      }),
    ).toBe(false);
    expect(
      taskPassed({
        ...base,
        mode: 'ratio',
        ratio: 100,
        approvedByIds: ['u1', 'u2'],
      }),
    ).toBe(true);
  });

  it('没有办理人时不通过，非办理人的同意不计入', () => {
    expect(
      taskPassed({ ...base, assigneeIds: [], approvedByIds: ['u1'] }),
    ).toBe(false);
    expect(taskPassed({ ...base, approvedByIds: ['u9'] })).toBe(false);
  });
});

describe('applyFieldPermissions 审批表单字段权限', () => {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const form = l4?.versions[0]?.snapshot.form;
  const workflow = l4?.versions[0]?.snapshot.workflow;

  it('L4「设备部审批」只有「审批说明」可编辑且必填，其余只读', () => {
    const node = workflow?.nodes.find((item) => item.id === 'wf-l4-equip');
    if (!form || !node || node.kind !== 'approval') {
      throw new Error('缺少 L4 设备部审批节点');
    }
    const result = applyFieldPermissions(form, node.fieldPermissions);
    expect(result.editableFieldIds).toEqual(['fld-l4-remark']);
    const group = result.form.canvas[0];
    expect(group?.kind).toBe('group');
    if (group?.kind === 'group') {
      expect(group.fieldIds).toEqual([
        'fld-l4-device',
        'fld-l4-level',
        'fld-l4-plan-date',
        'fld-l4-content',
        'fld-l4-remark',
      ]);
    }
    expect(result.form.fields['fld-l4-remark']?.required).toBe(true);
    expect(result.form.fields['fld-l4-device']?.required).toBe(false);
    expect(result.form.fields['fld-l4-content']?.required).toBe(false);
  });

  it('不可见字段从画布移除，未列出的字段视为不可见', () => {
    const perms: NodeFieldPermission[] = [
      {
        ref: { kind: 'field', fieldId: 'fld-l4-device' },
        visible: true,
        editable: true,
        required: true,
      },
      {
        ref: { kind: 'field', fieldId: 'fld-l4-remark' },
        visible: false,
        editable: false,
        required: false,
      },
    ];
    if (!form) {
      throw new Error('缺少 L4 表单');
    }
    const result = applyFieldPermissions(form, perms);
    const group = result.form.canvas[0];
    expect(group?.kind).toBe('group');
    if (group?.kind === 'group') {
      expect(group.fieldIds).toEqual(['fld-l4-device']);
    }
    expect(result.editableFieldIds).toEqual(['fld-l4-device']);
    expect(result.form.fields['fld-l4-device']?.required).toBe(true);
  });

  it('系统字段始终只读，即使权限给出可编辑', () => {
    const l1 = seed.ledgers.find((item) => item.id === 'L1');
    const l1Form = l1?.versions[1]?.snapshot.form;
    if (!l1Form) {
      throw new Error('缺少 L1 表单');
    }
    const sysField = Object.values(l1Form.fields).find(
      (field) => field.type === 'system',
    );
    if (!sysField) {
      throw new Error('缺少系统字段');
    }
    const perms: NodeFieldPermission[] = [
      {
        ref: { kind: 'system', key: 'updateTime' },
        visible: true,
        editable: true,
        required: true,
      },
    ];
    const result = applyFieldPermissions(l1Form, perms);
    expect(result.editableFieldIds).not.toContain(sysField.id);
    expect(result.form.fields[sysField.id]?.required).toBe(false);
  });
});

function baseWorkflow(): WorkflowConfig {
  return {
    enabled: true,
    nodes: [
      { id: 'n-start', kind: 'start', name: '开始' },
      {
        id: 'n-a',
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
      { id: 'n-end', kind: 'end', name: '通过', result: 'approved' },
    ],
    edges: [
      {
        id: 'e1',
        sourceId: 'n-start',
        targetId: 'n-a',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e2',
        sourceId: 'n-a',
        targetId: 'n-end',
        condition: null,
        isDefault: false,
      },
    ],
  };
}

function baseForm(): FormConfig {
  return createEmptySnapshot(null).form;
}

function approvalNode(
  config: WorkflowConfig,
): Extract<WorkflowNode, { kind: 'approval' }> {
  const node = config.nodes.find((item) => item.id === 'n-a');
  if (!node || node.kind !== 'approval') {
    throw new Error('缺少审批节点');
  }
  return node;
}

function hasIssue(
  issues: Array<{ tab?: string; target: string; message: string }>,
  message: string,
  target?: string,
): boolean {
  return issues.some(
    (issue) =>
      issue.tab === 'workflow' &&
      issue.message === message &&
      (target === undefined || issue.target === target),
  );
}

describe('validateWorkflowStructure 结构校验', () => {
  it('合法流程两级都无问题；enabled=false 返回空', () => {
    const result = validateWorkflowStructure(baseWorkflow(), baseForm());
    expect(result.save).toEqual([]);
    expect(result.publish).toEqual([]);

    const disabled = baseWorkflow();
    disabled.enabled = false;
    disabled.nodes[0].name = '';
    expect(validateWorkflowStructure(disabled, baseForm())).toEqual({
      save: [],
      publish: [],
    });
  });

  it('节点名称为空或超过 20 字', () => {
    const empty = baseWorkflow();
    empty.nodes[0].name = '   ';
    expect(
      hasIssue(
        validateWorkflowStructure(empty, baseForm()).save,
        '请输入节点名称（最多 20 字）',
        'n-start',
      ),
    ).toBe(true);

    const tooLong = baseWorkflow();
    tooLong.nodes[0].name = '一二三四五六七八九十一二三四五六七八九十一';
    expect(
      hasIssue(
        validateWorkflowStructure(tooLong, baseForm()).save,
        '请输入节点名称（最多 20 字）',
        'n-start',
      ),
    ).toBe(true);
  });

  it('节点名称不能重复', () => {
    const config = baseWorkflow();
    config.nodes[2].name = '部门负责人审批';
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).save,
        '节点名称不能重复',
        'n-end',
      ),
    ).toBe(true);
  });

  it('连线指向的节点已不存在', () => {
    const config = baseWorkflow();
    const bad: WorkflowEdge = {
      id: 'e-bad',
      sourceId: 'nope',
      targetId: 'n-end',
      condition: null,
      isDefault: false,
    };
    config.edges.push(bad);
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).save,
        '连线指向的节点已不存在',
        'e-bad',
      ),
    ).toBe(true);
  });

  it('条件最多 10 条', () => {
    const config = baseWorkflow();
    const rules = Array.from(
      { length: WORKFLOW_CONDITION_MAX + 1 },
      (_, index) => ({
        ref: { kind: 'field' as const, fieldId: `fld-${index}` },
        op: 'eq' as const,
        value: 'x',
      }),
    );
    config.edges[0].condition = { match: 'all', rules };
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).save,
        '条件最多 10 条',
        'e1',
      ),
    ).toBe(true);
  });

  it('通过比例须为 1–100', () => {
    const config = baseWorkflow();
    const node = approvalNode(config);
    node.mode = 'ratio';
    node.ratio = 0;
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).save,
        '通过比例须为 1–100',
        'n-a',
      ),
    ).toBe(true);
    node.ratio = 101;
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).save,
        '通过比例须为 1–100',
        'n-a',
      ),
    ).toBe(true);
  });

  it('流程须有且只有一个开始节点', () => {
    const config = baseWorkflow();
    config.nodes = config.nodes.filter((node) => node.kind !== 'start');
    config.edges = config.edges.filter((edge) => edge.sourceId !== 'n-start');
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '流程须有且只有一个开始节点',
      ),
    ).toBe(true);

    const twoStarts = baseWorkflow();
    twoStarts.nodes.push({ id: 'n-start-2', kind: 'start', name: '开始2' });
    twoStarts.edges.push({
      id: 'e-start-2',
      sourceId: 'n-start-2',
      targetId: 'n-a',
      condition: null,
      isDefault: false,
    });
    expect(
      hasIssue(
        validateWorkflowStructure(twoStarts, baseForm()).publish,
        '流程须有且只有一个开始节点',
      ),
    ).toBe(true);
  });

  it('流程至少需要一个结束节点', () => {
    const config = baseWorkflow();
    config.nodes = config.nodes.filter((node) => node.kind !== 'end');
    config.edges = config.edges.filter((edge) => edge.targetId !== 'n-end');
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '流程至少需要一个结束节点',
      ),
    ).toBe(true);
  });

  it('非结束节点没有出线', () => {
    const config = baseWorkflow();
    config.edges = config.edges.filter((edge) => edge.sourceId !== 'n-a');
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '部门负责人审批没有后续节点',
        'n-a',
      ),
    ).toBe(true);
  });

  it('节点从开始不可达', () => {
    const config = baseWorkflow();
    config.nodes.push({
      id: 'n-orphan',
      kind: 'end',
      name: '孤立节点',
      result: 'approved',
    });
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '孤立节点无法从开始节点到达',
        'n-orphan',
      ),
    ).toBe(true);
  });

  it('分支节点的非默认出线缺条件或默认出线不是恰好 1 条', () => {
    const config: WorkflowConfig = {
      enabled: true,
      nodes: [
        { id: 'n-start', kind: 'start', name: '开始' },
        { id: 'n-cond', kind: 'condition', name: '条件分支' },
        {
          id: 'n-a',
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
        { id: 'n-end', kind: 'end', name: '通过', result: 'approved' },
      ],
      edges: [
        {
          id: 'e1',
          sourceId: 'n-start',
          targetId: 'n-cond',
          condition: null,
          isDefault: false,
        },
        {
          id: 'e2',
          sourceId: 'n-cond',
          targetId: 'n-a',
          condition: null,
          isDefault: false,
        },
        {
          id: 'e3',
          sourceId: 'n-cond',
          targetId: 'n-end',
          condition: null,
          isDefault: true,
        },
        {
          id: 'e4',
          sourceId: 'n-a',
          targetId: 'n-end',
          condition: null,
          isDefault: false,
        },
      ],
    };
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '条件分支的分支须配置条件，并保留一条默认出线',
        'n-cond',
      ),
    ).toBe(true);
  });

  it('流程存在循环', () => {
    const config = baseWorkflow();
    config.edges.push({
      id: 'e-loop',
      sourceId: 'n-end',
      targetId: 'n-start',
      condition: null,
      isDefault: false,
    });
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '流程存在循环，请调整连线',
      ),
    ).toBe(true);
  });

  it('审批节点未配置办理人', () => {
    const config = baseWorkflow();
    approvalNode(config).assigneeRules = [];
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '部门负责人审批未配置办理人',
        'n-a',
      ),
    ).toBe(true);

    const emptyRule = baseWorkflow();
    approvalNode(emptyRule).assigneeRules = [{ kind: 'users', userIds: [] }];
    expect(
      hasIssue(
        validateWorkflowStructure(emptyRule, baseForm()).publish,
        '部门负责人审批未配置办理人',
        'n-a',
      ),
    ).toBe(true);
  });

  it('抄送节点未配置办理人', () => {
    const config = baseWorkflow();
    config.nodes = [
      { id: 'n-start', kind: 'start', name: '开始' },
      {
        id: 'n-a',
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
      { id: 'n-cc', kind: 'cc', name: '通知安环部', recipients: [] },
      { id: 'n-end', kind: 'end', name: '通过', result: 'approved' },
    ];
    config.edges = [
      {
        id: 'e1',
        sourceId: 'n-start',
        targetId: 'n-a',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e2',
        sourceId: 'n-a',
        targetId: 'n-cc',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e3',
        sourceId: 'n-cc',
        targetId: 'n-end',
        condition: null,
        isDefault: false,
      },
    ];
    expect(
      hasIssue(
        validateWorkflowStructure(config, baseForm()).publish,
        '通知安环部未配置办理人',
        'n-cc',
      ),
    ).toBe(true);
  });
});

describe('defaultWorkflow 与 defaultFieldPermissions', () => {
  it('默认流程：开始 → 部门负责人审批（发起人所在部门、或签）→ 结束（通过）', () => {
    const form = createEmptySnapshot(null).form;
    const ids = ['n1', 'n2', 'n3', 'e1', 'e2'];
    let index = 0;
    const workflow = defaultWorkflow(form, () => ids[index++] ?? 'x');
    expect(workflow.enabled).toBe(true);
    expect(workflow.nodes.map((node) => node.kind)).toEqual([
      'start',
      'approval',
      'end',
    ]);
    const approval = workflow.nodes[1];
    expect(approval?.name).toBe('部门负责人审批');
    if (approval && approval.kind === 'approval') {
      expect(approval.assigneeRules).toEqual([
        { kind: 'deptLeader', from: 'initiatorDept', fieldId: null },
      ]);
      expect(approval.mode).toBe('any');
      expect(approval.ratio).toBeNull();
    }
    const end = workflow.nodes[2];
    expect(end?.kind === 'end' && end.result).toBe('approved');
    expect(workflow.edges.map((edge) => edge.sourceId)).toEqual(['n1', 'n2']);
    expect(workflow.edges.map((edge) => edge.targetId)).toEqual(['n2', 'n3']);
  });

  it('默认字段权限：全部可见字段 visible，可录入字段默认不可编辑/非必填，系统字段只读', () => {
    const text = createField('text', {
      id: 'fld-text',
      name: '文本',
      now: NOW,
    });
    const textarea = createField('textarea', {
      id: 'fld-area',
      name: '多行',
      now: NOW,
    });
    const seed = createSeedState();
    const l1 = seed.ledgers.find((item) => item.id === 'L1');
    const l1Form = l1?.versions[1]?.snapshot.form;
    if (!l1Form) {
      throw new Error('缺少 L1 表单');
    }
    const sysField = Object.values(l1Form.fields).find(
      (field) => field.type === 'system',
    );
    if (!sysField) {
      throw new Error('缺少系统字段');
    }
    const form: FormConfig = {
      canvas: [
        { kind: 'group', id: 'g1', name: '分组', fieldIds: ['fld-text'] },
        { kind: 'standalone', fieldId: 'fld-area' },
        { kind: 'standalone', fieldId: sysField.id },
      ],
      fields: {
        'fld-text': text,
        'fld-area': textarea,
        [sysField.id]: sysField,
      },
    };
    const perms = defaultFieldPermissions(form);
    expect(perms).toHaveLength(3);
    for (const perm of perms) {
      expect(perm.visible).toBe(true);
      expect(perm.editable).toBe(false);
      expect(perm.required).toBe(false);
    }
    expect(
      perms.some(
        (perm) =>
          perm.ref.kind === 'field' &&
          perm.ref.fieldId === sysField.id &&
          perm.editable === false,
      ),
    ).toBe(true);
  });
});

describe('writeback 状态写值', () => {
  it('draft / finish / termination / cancel 均清空节点与办理人', () => {
    for (const kind of ['draft', 'finish', 'termination', 'cancel'] as const) {
      expect(writeback(kind)).toEqual({
        status: kind,
        taskNodeName: null,
        taskAssignee: null,
      });
    }
  });

  it('waiting 写当前节点名与办理人', () => {
    expect(
      writeback('waiting', { name: '部门负责人审批', assigneeIds: ['u1'] }),
    ).toEqual({
      status: 'waiting',
      taskNodeName: '部门负责人审批',
      taskAssignee: ['u1'],
    });
  });

  it('back 写目标节点；退回发起人不传节点时节点名为空', () => {
    expect(
      writeback('back', { name: '部门负责人审批', assigneeIds: ['u1'] }),
    ).toEqual({
      status: 'back',
      taskNodeName: '部门负责人审批',
      taskAssignee: ['u1'],
    });
    expect(writeback('back')).toEqual({
      status: 'back',
      taskNodeName: null,
      taskAssignee: null,
    });
  });
});

describe('流程相关常量', () => {
  it('SERVICE_OPS、WORKFLOW_STATUS_LABELS、LEDGER_OP_LABELS 含流程项', () => {
    expect(SERVICE_OPS).toMatchObject({
      submitRecord: '提交审批',
      approveTask: '同意',
      backTask: '退回',
      withdrawInstance: '撤回',
      terminateTask: '终止',
      listTodo: '读取待办',
      getWorkflowDetail: '读取审批记录',
      getApprovalForm: '读取审批表单',
    });
    expect(WORKFLOW_STATUS_LABELS).toEqual({
      draft: '草稿',
      waiting: '审批中',
      back: '已退回',
      cancel: '已撤回',
      finish: '已通过',
      termination: '已终止',
    });
    expect(LEDGER_OP_LABELS).toMatchObject({
      submit: '提交',
      approve: '审批',
      approvalRecord: '审批记录',
    });
  });
});

describe('L4 演示种子一致性', () => {
  const seed = createSeedState();

  it('每个 waiting 记录恰好有一个 running 实例和对应 pending 任务，sys 三字段与任务一致', () => {
    const waiting = seed.records.filter(
      (record) => record.sys.status === 'waiting',
    );
    expect(waiting.length).toBeGreaterThan(0);
    for (const record of waiting) {
      const instances = seed.workflowInstances.filter(
        (instance) => instance.recordId === record.id,
      );
      const running = instances.filter(
        (instance) => instance.status === 'running',
      );
      expect(running).toHaveLength(1);
      const instance = running[0];
      expect(record.sys.workflowInstanceId).toBe(instance.id);
      expect(instance.ledgerId).toBe(record.ledgerId);
      expect(instance.currentNodeId).not.toBeNull();
      const pending = seed.workflowTasks.filter(
        (task) => task.instanceId === instance.id && task.status === 'pending',
      );
      expect(pending).toHaveLength(1);
      const task = pending[0];
      expect(task.nodeId).toBe(instance.currentNodeId);
      expect(record.sys.taskNodeName).toBe(task.nodeName);
      expect(record.sys.taskAssignee).toEqual(task.assigneeIds);
    }
  });

  it('L4 台账、菜单、按钮与授权已注册，6 条记录覆盖六种场景', () => {
    const l4 = seed.ledgers.find((item) => item.id === 'L4');
    expect(l4?.code).toBe('LDG0004');
    expect(l4?.currentVersion).toBe(1);
    expect(l4?.versions[0]?.snapshot.workflow.enabled).toBe(true);
    expect(seed.sequences.ledgerCode).toBe(5);
    expect(l4?.registeredMenuIds).toEqual({
      web: 'w-equip-repair',
      app: 'a-equip-repair',
    });
    const l4Records = seed.records.filter((record) => record.ledgerId === 'L4');
    expect(l4Records).toHaveLength(6);
    expect(l4Records.map((record) => record.sys.status).sort()).toEqual(
      ['back', 'cancel', 'draft', 'finish', 'waiting', 'waiting'].sort(),
    );
    const webButtons = seed.platform.menus.filter(
      (menu) =>
        menu.terminal === 'web' &&
        menu.parentId === 'w-equip-repair' &&
        menu.kind === 'button',
    );
    const webPerms = webButtons.map((menu) => menu.permKey);
    expect(webPerms).toEqual(
      expect.arrayContaining([
        'ledger:LDG0004:submit',
        'ledger:LDG0004:approve',
        'ledger:LDG0004:approvalRecord',
      ]),
    );
    const role = seed.platform.roles.find((item) => item.id === 'r-biz-all');
    expect(role?.menuIds).toEqual(
      expect.arrayContaining(['w-equip-repair', 'a-equip-repair']),
    );
    expect(role?.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0004:submit',
        'ledger:LDG0004:approve',
        'ledger:LDG0004:approvalRecord',
      ]),
    );
    const sunqi = seed.platform.users.find((user) => user.id === 'u-sunqi');
    expect(sunqi?.name).toBe('孙七');
    expect(sunqi?.deptId).toBe('d-it');
    expect(sunqi?.roleIds).toContain('r-biz-all');
    const itDept = seed.platform.depts.find((dept) => dept.id === 'd-it');
    expect(itDept?.leaderId).toBe('u-sunqi');
  });

  it('其他台账流程未启用，所有快照均含 workflow 字段', () => {
    for (const ledger of seed.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        expect(snapshot.workflow).toBeDefined();
        if (ledger.id !== 'L4') {
          expect(snapshot.workflow.enabled).toBe(false);
          expect(snapshot.workflow.nodes).toEqual([]);
          expect(snapshot.workflow.edges).toEqual([]);
        }
      }
    }
  });

  it('L1 记录的流程字段为 null', () => {
    for (const record of seed.records.filter(
      (item) => item.ledgerId === 'L1',
    )) {
      expect(record.sys.status).toBeNull();
      expect(record.sys.taskNodeName).toBeNull();
      expect(record.sys.taskAssignee).toBeNull();
      expect(record.sys.workflowInstanceId).toBeNull();
    }
  });
});
