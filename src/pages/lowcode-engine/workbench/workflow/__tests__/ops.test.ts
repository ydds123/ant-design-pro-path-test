import { emptySelectSourceCtx } from '../../../engine/rules/selectSource';
import { defaultFieldPermissions } from '../../../engine/rules/workflow';
import type {
  AttachmentField,
  FieldConfig,
  FormConfig,
  NodeFieldPermission,
  SelectField,
  SystemField,
  TextField,
  WorkflowConfig,
  WorkflowEdge,
  WorkflowNode,
} from '../../../engine/types';
import {
  addEdge,
  addNode,
  allPermissionsReadonly,
  allPermissionsVisible,
  applyPermissionToggle,
  assigneeRuleSummary,
  assigneeSummary,
  buildPermissionRows,
  conditionFieldCandidates,
  conditionSummary,
  createWorkflowIdGen,
  hasConditionValue,
  makeConditionValue,
  moveEdge,
  permissionSummary,
  removeEdge,
  removeNode,
  resolveIssueTarget,
  rowsToPermissions,
  selectedOptionId,
  selectFieldsWithSource,
  updateEdgeCondition,
  updateEdgeTarget,
  workflowIssueLocationLabel,
} from '../ops';

const NOW = '2026-12-15 09:00:00';

const BASE_FIELD = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: NOW,
};

function textField(id: string, name: string): TextField {
  return {
    ...BASE_FIELD,
    id,
    type: 'text',
    name,
    binding: { kind: 'column', column: '', columnStatus: 'ready' },
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function selectField(
  id: string,
  name: string,
  sourceType: SelectField['sourceType'],
  options: Array<{ id: string; label: string; order: number }> = [],
): SelectField {
  return {
    ...BASE_FIELD,
    id,
    type: 'select',
    name,
    binding: { kind: 'column', column: '', columnStatus: 'ready' },
    sourceType,
    sourceId: null,
    customOptions: options.map((item) => ({ ...item, enabled: true })),
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
  };
}

function systemField(
  id: string,
  key: SystemField['systemKey'],
  name: string,
): SystemField {
  return {
    ...BASE_FIELD,
    id,
    type: 'system',
    name,
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
}

function attachmentField(id: string, name: string): AttachmentField {
  return {
    ...BASE_FIELD,
    id,
    type: 'attachment',
    name,
    binding: { kind: 'column', column: '', columnStatus: 'ready' },
    maxCount: 10,
    accept: ['PDF'],
    forcePhoto: false,
  };
}

function makeForm(fields: FieldConfig[]): FormConfig {
  const map: Record<string, FieldConfig> = {};
  for (const field of fields) {
    map[field.id] = field;
  }
  return {
    canvas: [
      {
        kind: 'group',
        id: 'g1',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: map,
  };
}

function approvalNode(
  id: string,
  name: string,
  perms: NodeFieldPermission[] = [],
): WorkflowNode {
  return {
    id,
    kind: 'approval',
    name,
    assigneeRules: [],
    mode: 'any',
    ratio: null,
    fieldPermissions: perms,
    allowBack: true,
  };
}

function makeEdge(
  id: string,
  sourceId: string,
  targetId: string,
  extra: Partial<WorkflowEdge> = {},
): WorkflowEdge {
  return {
    id,
    sourceId,
    targetId,
    condition: null,
    isDefault: false,
    ...extra,
  };
}

function seqGen(prefix = 'new'): () => string {
  let index = 0;
  return () => {
    index += 1;
    return `${prefix}-${index}`;
  };
}

function baseWorkflow(): WorkflowConfig {
  return {
    nodes: [
      { id: 'start', kind: 'start', name: '开始' },
      approvalNode('a1', '部门审批'),
      approvalNode('a2', '设备审批'),
      { id: 'end', kind: 'end', name: '通过', result: 'approved' },
    ],
    edges: [
      makeEdge('e1', 'start', 'a1'),
      makeEdge('e2', 'a1', 'a2'),
      makeEdge('e3', 'a2', 'end'),
    ],
  };
}

describe('节点增删与自动接线', () => {
  const form = makeForm([textField('f-device', '检修设备')]);

  it('新增节点一律插在最后一个结束节点之前，原进入结束节点的连线改接到新节点', () => {
    const result = addNode(baseWorkflow(), form, 'approval', 'a1', seqGen('n'));
    expect(result.nodeId).toBe('n-1');
    expect(result.workflow.nodes.map((node) => node.id)).toEqual([
      'start',
      'a1',
      'a2',
      'n-1',
      'end',
    ]);
    const edgeMap = new Map(
      result.workflow.edges.map((edge) => [edge.id, edge]),
    );
    // 原本指向结束节点的 e3 改接到新节点，再补一条「新节点 → 结束」
    expect(edgeMap.get('e3')?.targetId).toBe('n-1');
    expect(edgeMap.get('e1')?.targetId).toBe('a1');
    expect(edgeMap.get('e2')?.targetId).toBe('a2');
    const added = result.workflow.edges.filter((edge) =>
      result.edgeIds.includes(edge.id),
    );
    expect(added).toHaveLength(1);
    expect(added[0].sourceId).toBe('n-1');
    expect(added[0].targetId).toBe('end');
    const addedNode = result.workflow.nodes.find((node) => node.id === 'n-1');
    expect(addedNode).toMatchObject({
      kind: 'approval',
      mode: 'any',
      ratio: null,
      allowBack: true,
      assigneeRules: [],
    });
    if (addedNode?.kind === 'approval') {
      expect(addedNode.fieldPermissions).toEqual(defaultFieldPermissions(form));
    }
    // 原流程不被修改
    expect(baseWorkflow().edges[2].targetId).toBe('end');
  });

  it('未选中节点时同样插在结束节点之前', () => {
    const result = addNode(baseWorkflow(), form, 'approval', null, seqGen('n'));
    expect(result.nodeId).toBe('n-1');
    expect(result.workflow.nodes.map((node) => node.id)).toEqual([
      'start',
      'a1',
      'a2',
      'n-1',
      'end',
    ]);
    expect(
      result.workflow.edges.find((edge) => edge.id === 'e3')?.targetId,
    ).toBe('n-1');
    expect(
      result.workflow.edges.find((edge) => edge.sourceId === 'n-1')?.targetId,
    ).toBe('end');
  });

  it('多个连线进入结束节点时全部改接到新节点', () => {
    const workflow: WorkflowConfig = {
      nodes: [
        { id: 'start', kind: 'start', name: '开始' },
        { id: 'cond', kind: 'condition', name: '是否重大' },
        approvalNode('a1', '设备审批'),
        { id: 'end', kind: 'end', name: '通过', result: 'approved' },
      ],
      edges: [
        makeEdge('e1', 'start', 'cond'),
        makeEdge('e2', 'cond', 'a1'),
        makeEdge('e3', 'a1', 'end'),
        makeEdge('e4', 'cond', 'end', { isDefault: true }),
      ],
    };
    const result = addNode(workflow, form, 'approval', 'cond', seqGen('n'));
    expect(result.workflow.nodes.map((node) => node.id)).toEqual([
      'start',
      'cond',
      'a1',
      'n-1',
      'end',
    ]);
    const endIncoming = result.workflow.edges.filter(
      (edge) => edge.targetId === 'end',
    );
    expect(endIncoming).toHaveLength(1);
    expect(endIncoming[0].sourceId).toBe('n-1');
    expect(
      result.workflow.edges.find((edge) => edge.id === 'e3')?.targetId,
    ).toBe('n-1');
    expect(
      result.workflow.edges.find((edge) => edge.id === 'e4')?.targetId,
    ).toBe('n-1');
  });

  it('选中结束节点新增节点也插到结束节点之前', () => {
    const result = addNode(
      baseWorkflow(),
      form,
      'approval',
      'end',
      seqGen('n'),
    );
    expect(result.workflow.nodes.map((node) => node.id)).toEqual([
      'start',
      'a1',
      'a2',
      'n-1',
      'end',
    ]);
    const incomingEnd = result.workflow.edges.find((edge) => edge.id === 'e3');
    expect(incomingEnd?.targetId).toBe('n-1');
    expect(
      result.workflow.edges.find((edge) => edge.sourceId === 'n-1')?.targetId,
    ).toBe('end');
  });

  it('节点默认名称重名时追加序号', () => {
    const workflow: WorkflowConfig = {
      nodes: [
        { id: 'start', kind: 'start', name: '开始' },
        approvalNode('a1', '审批节点'),
      ],
      edges: [makeEdge('e1', 'start', 'a1')],
    };
    const result = addNode(workflow, form, 'approval', 'a1', seqGen('n'));
    expect(result.workflow.nodes.find((node) => node.id === 'n-1')?.name).toBe(
      '审批节点2',
    );
  });

  it('开始节点固定不可删除；删除一进一出的审批节点时自动桥接上下游', () => {
    const workflow = baseWorkflow();
    expect(removeNode(workflow, 'start')).toEqual(workflow);
    const removed = removeNode(workflow, 'a1');
    expect(removed.nodes.map((node) => node.id)).toEqual([
      'start',
      'a2',
      'end',
    ]);
    expect(removed.edges.map((edge) => [edge.id, edge.targetId])).toEqual([
      ['e1', 'a2'],
      ['e3', 'end'],
    ]);
  });

  it('删除多出线的条件分支时移除全部相连连线，不跨分支桥接', () => {
    const workflow: WorkflowConfig = {
      nodes: [
        { id: 'start', kind: 'start', name: '开始' },
        { id: 'cond', kind: 'condition', name: '是否重大' },
        approvalNode('a1', '设备审批'),
        { id: 'end', kind: 'end', name: '通过', result: 'approved' },
      ],
      edges: [
        makeEdge('e1', 'start', 'cond'),
        makeEdge('e2', 'cond', 'a1'),
        makeEdge('e3', 'cond', 'end', { isDefault: true }),
      ],
    };
    const removed = removeNode(workflow, 'cond');
    expect(removed.nodes.map((node) => node.id)).toEqual([
      'start',
      'a1',
      'end',
    ]);
    expect(removed.edges).toEqual([]);
  });
});

describe('出线增删改与排序', () => {
  it('新增出线默认指向节点顺序中的下一个节点，结束节点不可新增出线', () => {
    const workflow = baseWorkflow();
    const added = addEdge(workflow, 'a1', seqGen('e'));
    expect(added?.edgeId).toBe('e-1');
    const edge = added?.workflow.edges.find((item) => item.id === 'e-1');
    expect(edge).toMatchObject({
      sourceId: 'a1',
      targetId: 'a2',
      condition: null,
      isDefault: false,
    });
    expect(addEdge(workflow, 'end', seqGen('e'))).toBeNull();
  });

  it('删除出线只移除目标连线', () => {
    const workflow = baseWorkflow();
    const removed = removeEdge(workflow, 'e2');
    expect(removed.edges.map((edge) => edge.id)).toEqual(['e1', 'e3']);
  });

  it('出线排序只在同一来源节点的出线之间交换，不改变其他来源出线的相对顺序', () => {
    const workflow: WorkflowConfig = {
      nodes: [
        { id: 'start', kind: 'start', name: '开始' },
        { id: 'cond', kind: 'condition', name: '条件' },
        approvalNode('a1', 'A'),
        approvalNode('a2', 'B'),
        { id: 'end', kind: 'end', name: '通过', result: 'approved' },
      ],
      edges: [
        makeEdge('e1', 'cond', 'a1'),
        makeEdge('other', 'a1', 'end'),
        makeEdge('e2', 'cond', 'a2'),
        makeEdge('e3', 'cond', 'end', { isDefault: true }),
      ],
    };
    const movedDown = moveEdge(workflow, 'e1', 1);
    expect(movedDown.edges.map((edge) => edge.id)).toEqual([
      'e2',
      'other',
      'e1',
      'e3',
    ]);
    const movedUp = moveEdge(movedDown, 'e3', -1);
    expect(movedUp.edges.map((edge) => edge.id)).toEqual([
      'e2',
      'other',
      'e3',
      'e1',
    ]);
    // 边界处不变
    expect(moveEdge(workflow, 'e1', -1).edges.map((edge) => edge.id)).toEqual([
      'e1',
      'other',
      'e2',
      'e3',
    ]);
    expect(moveEdge(workflow, 'e3', 1)).toEqual(workflow);
  });

  it('修改出线目标与条件；设为默认出线时清空条件', () => {
    const workflow = baseWorkflow();
    const retargeted = updateEdgeTarget(workflow, 'e2', 'end');
    expect(retargeted.edges.find((edge) => edge.id === 'e2')?.targetId).toBe(
      'end',
    );
    const withCondition = updateEdgeCondition(
      retargeted,
      'e2',
      {
        match: 'all',
        rules: [
          {
            ref: { kind: 'field', fieldId: 'f-device' },
            op: 'eq',
            value: 'x',
          },
        ],
      },
      false,
    );
    expect(
      withCondition.edges.find((edge) => edge.id === 'e2')?.condition,
    ).not.toBeNull();
    const asDefault = updateEdgeCondition(
      withCondition,
      'e2',
      withCondition.edges.find((edge) => edge.id === 'e2')?.condition ?? null,
      true,
    );
    const edge = asDefault.edges.find((item) => item.id === 'e2');
    expect(edge?.isDefault).toBe(true);
    expect(edge?.condition).toBeNull();
  });

  it('ID 生成器不与现有节点、连线冲突', () => {
    const workflow = baseWorkflow();
    const gen = createWorkflowIdGen(workflow, 'test');
    const ids = [gen(), gen(), gen()];
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) {
      expect(workflow.nodes.some((node) => node.id === id)).toBe(false);
      expect(workflow.edges.some((edge) => edge.id === id)).toBe(false);
    }
  });
});

describe('字段权限联动规则', () => {
  const basePerm = (overrides: Partial<NodeFieldPermission> = {}) => ({
    ref: { kind: 'field' as const, fieldId: 'f-device' },
    visible: false,
    editable: false,
    required: false,
    ...overrides,
  });

  it('勾必填自动勾显示和编辑；取消显示清编辑和必填；取消编辑清必填', () => {
    const required = applyPermissionToggle(basePerm(), 'required', true, false);
    expect(required).toEqual({
      ref: { kind: 'field', fieldId: 'f-device' },
      visible: true,
      editable: true,
      required: true,
    });

    const hidden = applyPermissionToggle(required, 'visible', false, false);
    expect(hidden).toEqual({
      ref: { kind: 'field', fieldId: 'f-device' },
      visible: false,
      editable: false,
      required: false,
    });

    const notEditable = applyPermissionToggle(
      required,
      'editable',
      false,
      false,
    );
    expect(notEditable).toEqual({
      ref: { kind: 'field', fieldId: 'f-device' },
      visible: true,
      editable: false,
      required: false,
    });

    const editableFromHidden = applyPermissionToggle(
      basePerm(),
      'editable',
      true,
      false,
    );
    expect(editableFromHidden.visible).toBe(true);
    expect(editableFromHidden.editable).toBe(true);
    expect(editableFromHidden.required).toBe(false);
  });

  it('系统字段只能勾显示，编辑与必填始终为否', () => {
    const systemPerm: NodeFieldPermission = {
      ref: { kind: 'field', fieldId: 'sys-status' },
      visible: false,
      editable: false,
      required: false,
    };
    const visibleOnly = applyPermissionToggle(
      systemPerm,
      'visible',
      true,
      true,
    );
    expect(visibleOnly).toEqual({
      ref: { kind: 'field', fieldId: 'sys-status' },
      visible: true,
      editable: false,
      required: false,
    });
    expect(
      applyPermissionToggle(visibleOnly, 'editable', true, true).editable,
    ).toBe(false);
    expect(
      applyPermissionToggle(visibleOnly, 'required', true, true).required,
    ).toBe(false);
  });

  it('权限为空时按默认规则回填；保留表单项之外的旧引用', () => {
    const form = makeForm([
      textField('f-device', '检修设备'),
      systemField('sys-status', 'status', '状态'),
    ]);
    const emptyRows = buildPermissionRows(form, []);
    expect(emptyRows.rows.map((row) => row.field.name)).toEqual([
      '检修设备',
      '状态',
    ]);
    expect(emptyRows.rows.every((row) => row.visible)).toBe(true);
    expect(emptyRows.rows.every((row) => !row.editable)).toBe(true);
    expect(emptyRows.rows[1].isSystem).toBe(true);

    const stale: NodeFieldPermission = {
      ref: { kind: 'field', fieldId: 'f-missing' },
      visible: true,
      editable: true,
      required: false,
    };
    const withStale = buildPermissionRows(form, [
      {
        ref: { kind: 'system', key: 'status' },
        visible: true,
        editable: false,
        required: false,
      },
      stale,
    ]);
    // 系统字段的 sys:status 引用能匹配到表单字段
    expect(withStale.rows[1].visible).toBe(true);
    expect(withStale.extras).toEqual([stale]);
  });

  it('全部显示与全部只读快捷操作', () => {
    const form = makeForm([
      textField('f-device', '检修设备'),
      systemField('sys-status', 'status', '状态'),
    ]);
    const perms: NodeFieldPermission[] = [
      {
        ref: { kind: 'field', fieldId: 'f-device' },
        visible: false,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: 'sys-status' },
        visible: false,
        editable: true,
        required: true,
      },
    ];
    const visible = allPermissionsVisible(form, perms);
    expect(visible.map((item) => item.visible)).toEqual([true, true]);
    const readOnly = allPermissionsReadonly(form, perms);
    expect(
      readOnly.map((item) => [item.visible, item.editable, item.required]),
    ).toEqual([
      [true, false, false],
      [true, false, false],
    ]);
  });

  it('系统字段权限按 system 写法保存，读取时兼容旧 field 引用', () => {
    const form = makeForm([
      textField('f-device', '检修设备'),
      systemField('sys-status', 'status', '状态'),
    ]);
    const legacy: NodeFieldPermission[] = [
      {
        ref: { kind: 'field', fieldId: 'f-device' },
        visible: true,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: 'sys-status' },
        visible: true,
        editable: false,
        required: false,
      },
    ];
    const built = buildPermissionRows(form, legacy);
    expect(built.rows[1].ref).toEqual({ kind: 'system', key: 'status' });
    const saved = rowsToPermissions(built.rows, built.extras);
    expect(saved[1].ref).toEqual({ kind: 'system', key: 'status' });
    expect(
      saved.some(
        (perm) =>
          perm.ref.kind === 'field' && perm.ref.fieldId === 'sys-status',
      ),
    ).toBe(false);

    // 按默认规则回填时系统字段同样写 system 写法。
    expect(buildPermissionRows(form, []).rows[1].ref).toEqual({
      kind: 'system',
      key: 'status',
    });
  });

  it('权限摘要统计可见、可编辑、必填', () => {
    const perms: NodeFieldPermission[] = [
      {
        ref: { kind: 'field', fieldId: 'a' },
        visible: true,
        editable: true,
        required: true,
      },
      {
        ref: { kind: 'field', fieldId: 'b' },
        visible: true,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: 'c' },
        visible: false,
        editable: false,
        required: false,
      },
    ];
    expect(permissionSummary(perms)).toBe('可见 2 · 可编辑 1 · 必填 1');
  });
});

describe('摘要、候选字段与问题定位', () => {
  const levelField = selectField('f-level', '检修等级', 'custom', [
    { id: 'co-general', label: '一般', order: 10 },
    { id: 'co-major', label: '重大', order: 20 },
  ]);
  const userField = selectField('f-user', '审批人', 'employee');
  const deptField = selectField('f-dept', '申请部门', 'dept');
  const attachment = attachmentField('f-attach', '附件');
  const statusField = systemField('sys-status', 'status', '状态');
  const form = makeForm([
    textField('f-device', '检修设备'),
    levelField,
    userField,
    deptField,
    attachment,
    statusField,
  ]);

  it('出线条件摘要：默认出线、无条件、等于/不等于与并且/或者', () => {
    expect(
      conditionSummary(makeEdge('e', 'a', 'b', { isDefault: true }), form),
    ).toBe('默认出线');
    expect(conditionSummary(makeEdge('e', 'a', 'b'), form)).toBe('无条件');
    const cond = conditionSummary(
      makeEdge('e', 'a', 'b', {
        condition: {
          match: 'any',
          rules: [
            {
              ref: { kind: 'field', fieldId: 'f-level' },
              op: 'eq',
              value: [
                { sourceId: 'custom:f-level', id: 'co-major', label: '重大' },
              ],
            },
            {
              ref: { kind: 'field', fieldId: 'f-device' },
              op: 'ne',
              value: '泵',
            },
          ],
        },
      }),
      form,
    );
    expect(cond).toBe('检修等级 等于 重大 或者 检修设备 不等于 泵');
  });

  it('办理人摘要与类型提示', () => {
    const users = [
      { id: 'u1', name: '张三', deptId: 'd1', roleIds: [], enabled: true },
    ];
    const roles = [
      {
        id: 'r1',
        name: '安全管理员',
        menuIds: [],
        buttonPermKeys: [],
        dataScope: 'all' as const,
        consolePerms: {
          enter: false,
          create: false,
          edit: false,
          publish: false,
          dedupe: false,
        },
        autoGrantNewLedgers: false,
      },
    ];
    expect(
      assigneeRuleSummary(
        { kind: 'deptLeader', from: 'initiatorDept', fieldId: null },
        form,
        users,
        roles,
      ),
    ).toBe('部门负责人（发起人所在部门）');
    expect(
      assigneeRuleSummary(
        { kind: 'roles', roleIds: ['r1'] },
        form,
        users,
        roles,
      ),
    ).toBe('角色：安全管理员');
    expect(
      assigneeRuleSummary(
        { kind: 'users', userIds: ['u1'] },
        form,
        users,
        roles,
      ),
    ).toBe('指定人员：张三');
    expect(
      assigneeRuleSummary(
        { kind: 'formField', fieldId: 'f-user' },
        form,
        users,
        roles,
      ),
    ).toBe('表单字段：审批人');
    expect(
      assigneeRuleSummary(
        { kind: 'deptLeader', from: 'formField', fieldId: 'f-dept' },
        form,
        users,
        roles,
      ),
    ).toBe('部门负责人（申请部门）');
    expect(
      assigneeRuleSummary(
        { kind: 'initiatorSelect', multiple: true },
        form,
        users,
        roles,
      ),
    ).toBe('发起人自选（可多人）');
    expect(assigneeSummary([], form, users, roles)).toBe('未配置办理人');
  });

  it('表单字段取人 / 部门负责人候选来自对应来源选择器', () => {
    expect(selectFieldsWithSource(form, 'employee').map((f) => f.id)).toEqual([
      'f-user',
    ]);
    expect(selectFieldsWithSource(form, 'dept').map((f) => f.id)).toEqual([
      'f-dept',
    ]);
  });

  it('条件候选字段只含可比较的可见字段，选择器值写入 OptionRef 数组', () => {
    expect(conditionFieldCandidates(form).map((field) => field.id)).toEqual([
      'f-device',
      'f-level',
      'f-user',
      'f-dept',
    ]);
    const value = makeConditionValue(
      levelField,
      'co-major',
      emptySelectSourceCtx(),
    );
    expect(value).toEqual([
      { sourceId: 'custom:f-level', id: 'co-major', label: '重大' },
    ]);
    expect(selectedOptionId(value)).toBe('co-major');
    expect(hasConditionValue(value)).toBe(true);
    expect(hasConditionValue(null)).toBe(false);
    expect(hasConditionValue('')).toBe(false);
    expect(hasConditionValue('  ')).toBe(false);
    expect(hasConditionValue(0)).toBe(true);
  });

  it('问题 target 支持裸 id 与 workflow.nodes / workflow.edges 前缀', () => {
    const workflow = baseWorkflow();
    expect(resolveIssueTarget('a1', workflow)).toEqual({
      kind: 'node',
      id: 'a1',
    });
    expect(resolveIssueTarget('workflow.nodes.a2', workflow)).toEqual({
      kind: 'node',
      id: 'a2',
    });
    expect(resolveIssueTarget('e2', workflow)).toEqual({
      kind: 'edge',
      id: 'e2',
    });
    expect(resolveIssueTarget('workflow.edges.e3', workflow)).toEqual({
      kind: 'edge',
      id: 'e3',
    });
    expect(resolveIssueTarget('workflow', workflow)).toBeNull();
    expect(resolveIssueTarget('unknown', workflow)).toBeNull();
    expect(
      workflowIssueLocationLabel(
        { tab: 'workflow', target: 'a1', message: '未配置办理人' },
        workflow,
      ),
    ).toBe('部门审批');
    expect(
      workflowIssueLocationLabel(
        { tab: 'workflow', target: 'e2', message: 'x' },
        workflow,
      ),
    ).toBe('连线：部门审批 → 设备审批');
    expect(
      workflowIssueLocationLabel(
        { tab: 'workflow', target: 'workflow', message: 'x' },
        workflow,
      ),
    ).toBe('流程与审批');
  });
});
