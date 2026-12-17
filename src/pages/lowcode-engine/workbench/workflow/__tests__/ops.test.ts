import { createSeedState } from '../../../engine/seed';
import type {
  AssigneeSpec,
  FormConfig,
  WorkflowConfig,
} from '../../../engine/types';
import {
  APPROVAL_MODE_LABELS,
  addEdge,
  addNode,
  assigneeSummary,
  buildPermissionRows,
  conditionSummary,
  createDefaultNode,
  createWorkflowIdGen,
  moveEdge,
  permissionSummary,
  removeEdge,
  removeNode,
  resolveIssueTarget,
  rowsToPermissions,
  uniqueNodeName,
  updateEdgeCondition,
} from '../ops';

const seed = createSeedState();
const l4 = seed.ledgers.find((item) => item.id === 'L4');
const snapshot = l4?.versions[0]?.snapshot;
if (!snapshot) {
  throw new Error('种子缺少 L4');
}
const form: FormConfig = snapshot.form;
const workflow: WorkflowConfig = snapshot.workflow;

function idGen() {
  return createWorkflowIdGen(workflow, 'test');
}

describe('流程节点定义与新增（契约 v2.0）', () => {
  it('新审批节点默认：状态审批中、审批/暂存两个主要操作、四维度全 none、需要签字关闭', () => {
    const node = createDefaultNode('approval', form, 'n1', []);
    expect(node.kind).toBe('approval');
    if (node.kind === 'approval') {
      expect(node.statusOptionId).toBe('oi-wf-processing');
      expect(node.defaultComment).toBe('');
      expect(node.operations).toEqual([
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
      expect(node.operationsConfigured).toBe(false);
      expect(node.fieldPermissionsConfigured).toBe(false);
      expect(node.assignee).toEqual({
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      });
      expect(node.sign).toEqual({
        required: false,
        scope: 'any',
        signers: {
          users: { source: 'none' },
          depts: { source: 'none' },
          posts: { source: 'none' },
          roles: { source: 'none' },
        },
        multiple: false,
      });
      expect(node.mode).toBe('any');
      expect(node.fieldPermissions.length).toBeGreaterThan(0);
    }
  });

  it('新节点带坐标；开始/结束等节点类型默认值齐全', () => {
    expect(createDefaultNode('start', form, 's', [])).toMatchObject({
      kind: 'start',
      position: { x: 80, y: 200 },
      statusOptionId: 'oi-wf-draft',
    });
    expect(createDefaultNode('end', form, 'e', [])).toMatchObject({
      kind: 'end',
      result: 'approved',
      statusOptionId: 'oi-wf-approved',
    });
    expect(createDefaultNode('condition', form, 'c', [])).toMatchObject({
      kind: 'condition',
    });
    expect(createDefaultNode('cc', form, 'cc', [])).toMatchObject({
      kind: 'cc',
      recipients: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
  });

  it('节点名称重复时追加序号', () => {
    expect(uniqueNodeName('审批节点', workflow.nodes)).toBe('审批节点');
    expect(
      uniqueNodeName('审批节点', [
        ...workflow.nodes,
        {
          id: 'x',
          kind: 'condition',
          name: '审批节点',
          position: { x: 0, y: 0 },
        },
      ]),
    ).toBe('审批节点2');
  });

  it('addNode 插到最后一个结束节点之前并改接进入结束节点的连线', () => {
    const singleEnd: WorkflowConfig = {
      ...workflow,
      nodes: workflow.nodes.filter((node) => node.id !== 'wf-l4-end-terminate'),
    };
    const result = addNode(singleEnd, form, 'approval', null, idGen());
    const newNode = result.workflow.nodes.find(
      (node) => node.id === result.nodeId,
    );
    expect(newNode?.kind).toBe('approval');
    const intoNew = result.workflow.edges.filter(
      (edge) => edge.targetId === result.nodeId,
    );
    expect(intoNew.length).toBeGreaterThan(0);
    expect(
      result.workflow.edges.some(
        (edge) =>
          edge.sourceId === result.nodeId && edge.targetId === 'wf-l4-end',
      ),
    ).toBe(true);
  });

  it('removeNode 删除节点并清理连线，开始节点不可删除', () => {
    const removed = removeNode(workflow, 'wf-l4-cond');
    expect(removed.nodes.some((node) => node.id === 'wf-l4-cond')).toBe(false);
    expect(
      removed.edges.some(
        (edge) =>
          edge.sourceId === 'wf-l4-cond' || edge.targetId === 'wf-l4-cond',
      ),
    ).toBe(false);
    expect(removeNode(workflow, 'wf-l4-start')).toBe(workflow);
  });
});

describe('出线增删改、条件与摘要', () => {
  it('addEdge/removeEdge/moveEdge/updateEdgeCondition', () => {
    const added = addEdge(workflow, 'wf-l4-start', idGen());
    expect(added).not.toBeNull();
    if (!added) {
      return;
    }
    expect(added.workflow.edges.some((edge) => edge.id === added.edgeId)).toBe(
      true,
    );
    // 结束节点不能新增出线
    expect(addEdge(workflow, 'wf-l4-end', idGen())).toBeNull();

    const removed = removeEdge(added.workflow, added.edgeId);
    expect(removed.edges.some((edge) => edge.id === added.edgeId)).toBe(false);

    const condEdges = workflow.edges
      .filter((edge) => edge.sourceId === 'wf-l4-cond')
      .sort((a, b) => a.id.localeCompare(b.id));
    if (condEdges.length >= 2) {
      const moved = moveEdge(workflow, condEdges[0].id, 1);
      const sameSource = moved.edges
        .filter((edge) => edge.sourceId === 'wf-l4-cond')
        .map((edge) => edge.id);
      expect(sameSource[0]).toBe(condEdges[1].id);
    }

    const updated = updateEdgeCondition(
      workflow,
      'wfe-l4-condition-major',
      null,
      true,
    );
    const edge = updated.edges.find(
      (item) => item.id === 'wfe-l4-condition-major',
    );
    expect(edge?.condition).toBeNull();
    expect(edge?.isDefault).toBe(true);
  });

  it('conditionSummary 与 assigneeSummary', () => {
    const majorEdge = workflow.edges.find(
      (edge) => edge.id === 'wfe-l4-condition-major',
    );
    if (!majorEdge) {
      throw new Error('缺少条件连线');
    }
    expect(conditionSummary(majorEdge, form)).toContain('检修等级');
    const defaultEdge = workflow.edges.find(
      (edge) => edge.id === 'wfe-l4-condition-default',
    );
    if (defaultEdge) {
      expect(conditionSummary(defaultEdge, form)).toBe('默认出线');
    }
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-equip'] },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    const summary = assigneeSummary(
      spec,
      form,
      seed.platform.users,
      seed.platform.roles,
      seed.platform.posts,
    );
    expect(summary).toContain('部门：d-equip');
    expect(summary).toContain('岗位：部门负责人');
    expect(APPROVAL_MODE_LABELS).toEqual({
      any: '任意一人审批通过',
      ratio: '指定比例人数审批通过',
    });
  });

  it('字段权限行展开与摘要：系统字段用 system 引用', () => {
    const { rows, extras } = buildPermissionRows(form, []);
    expect(rows.length).toBeGreaterThan(0);
    expect(extras).toEqual([]);
    const perms = rowsToPermissions(rows, extras);
    expect(perms.length).toBe(rows.length);
    expect(permissionSummary(perms)).toContain('可见');
    const sysField = {
      id: 'fld-sys-create-by',
      type: 'system' as const,
      name: '创建人',
      status: 'enabled' as const,
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50 as const,
      tipHtml: '',
      createdAt: '',
      binding: { kind: 'system' as const, systemKey: 'createBy' as const },
      systemKey: 'createBy' as const,
    };
    const { rows: sysRows } = buildPermissionRows(
      {
        ...form,
        fields: { ...form.fields, [sysField.id]: sysField },
        canvas: [...form.canvas, { kind: 'standalone', fieldId: sysField.id }],
      },
      [],
    );
    const sysRow = sysRows.find((row) => row.field.id === sysField.id);
    expect(sysRow?.ref).toEqual({ kind: 'system', key: 'createBy' });
    expect(sysRow?.editable).toBe(false);
  });

  it('问题清单定位：节点与连线', () => {
    expect(resolveIssueTarget('wf-l4-dept', workflow)).toEqual({
      kind: 'node',
      id: 'wf-l4-dept',
    });
    expect(resolveIssueTarget('wfe-l4-cc-end', workflow)).toEqual({
      kind: 'edge',
      id: 'wfe-l4-cc-end',
    });
    expect(resolveIssueTarget('workflow', workflow)).toBeNull();
  });
});
