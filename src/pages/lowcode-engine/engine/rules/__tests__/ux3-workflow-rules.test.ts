import EventBus from 'diagram-js/lib/core/EventBus';
import { validateConnection } from '../../../shared/workflow/canvas/connectionRules';
import WorkflowRulesProvider from '../../../shared/workflow/canvas/modules/rules';
import { createSeedState } from '../../seed';
import type {
  ConfigSnapshot,
  EndNode,
  StartNode,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
} from '../../types';
import { progressStates } from '../workflowProgress';
import { validateWorkflowGraph } from '../workflowValidate';

function l4Snapshot(): ConfigSnapshot {
  const seed = createSeedState();
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return snapshot;
}

function platformOf() {
  const seed = createSeedState();
  return {
    depts: seed.platform.depts,
    users: seed.platform.users,
    posts: seed.platform.posts,
    roles: seed.platform.roles,
    optionSources: seed.platform.optionSources,
  };
}

describe('禁止自环', () => {
  it('connectionRules：起点和终点是同一个节点时不允许连线', () => {
    expect(
      validateConnection({
        sourceId: 'wf-l4-dept',
        sourceKind: 'approval',
        targetId: 'wf-l4-dept',
        targetKind: 'approval',
        existingEdges: [],
      }),
    ).toEqual({ allowed: false, reason: 'self' });
  });

  it('画布规则优先级高于内置 BpmnRules：自环连接被 connection.create 规则拒绝', () => {
    const eventBus = new EventBus();
    // 模拟内置 BpmnRules 先注册且允许 SequenceFlow 自环。
    eventBus.on('commandStack.connection.create.canExecute', 1000, () => ({
      type: 'bpmn:SequenceFlow',
    }));
    new WorkflowRulesProvider(eventBus, { getAll: () => [] });
    const node = { id: 'wf-l4-dept', type: 'bpmn:UserTask' };
    const result = eventBus.fire('commandStack.connection.create.canExecute', {
      context: { source: node, target: node },
    });
    expect(result).toBe(false);
  });

  it('进度路径按记录值选择条件分支：已处理 + 隐患属实，整改有效走到对应结束节点', () => {
    const startNode: StartNode = {
      id: 'start',
      kind: 'start',
      name: '开始',
      position: { x: 0, y: 0 },
      statusOptionId: null,
      fieldPermissions: [],
      fieldDefaults: [],
    };
    const endNode = (id: string, name: string): EndNode => ({
      id,
      kind: 'end',
      name,
      position: { x: 0, y: 0 },
      result: 'approved',
      statusOptionId: null,
    });
    const workflow: WorkflowConfig = {
      statusSourceId: 'os-wf-status',
      actionStatus: { back: null, withdraw: null, terminate: null },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [
        startNode,
        {
          id: 'cond',
          kind: 'condition',
          name: '属地意见',
          position: { x: 0, y: 0 },
        },
        endNode('end-a', '非隐患'),
        endNode('end-b', '隐患属实，整改有效'),
      ],
      edges: [
        {
          id: 'e-start-cond',
          sourceId: 'start',
          targetId: 'cond',
          condition: null,
          isDefault: false,
        },
        {
          id: 'e-cond-a',
          sourceId: 'cond',
          targetId: 'end-a',
          condition: {
            match: 'all',
            rules: [
              { ref: { kind: 'field', fieldId: 'f1' }, op: 'eq', value: 'A' },
            ],
          },
          isDefault: false,
        },
        {
          id: 'e-cond-b',
          sourceId: 'cond',
          targetId: 'end-b',
          condition: {
            match: 'all',
            rules: [
              { ref: { kind: 'field', fieldId: 'f1' }, op: 'eq', value: 'B' },
            ],
          },
          isDefault: false,
        },
        {
          id: 'e-cond-default',
          sourceId: 'cond',
          targetId: 'end-a',
          condition: null,
          isDefault: true,
        },
      ],
    };
    const instance: WorkflowInstance = {
      id: 'wfi-1',
      ledgerId: 'L4',
      recordId: 'r1',
      definitionVersion: 1,
      status: 'approved',
      currentNodeId: null,
      pendingOperation: null,
      startedBy: 'u1',
      startedAt: '2026-12-17 09:00:00',
      endedAt: '2026-12-17 09:01:00',
    };
    const submit: WorkflowAction = {
      id: 'a1',
      instanceId: 'wfi-1',
      recordId: 'r1',
      taskId: null,
      nodeId: 'start',
      nodeName: '开始',
      action: 'submit',
      operatorId: 'u1',
      comment: '',
      attachments: [],
      targetNodeId: null,
      targetNodeName: null,
      transferToId: null,
      ccUserIds: [],
      signatures: [],
      createdAt: '2026-12-17 09:00:00',
    };
    const result = progressStates(
      workflow,
      instance,
      [submit],
      [],
      { f1: 'B' },
      null,
    );
    expect(result.edges['e-cond-b']).toBe(true);
    expect(result.edges['e-cond-a']).toBe(false);
    expect(result.edges['e-cond-default']).toBe(false);
    expect(result.nodes['end-b'].state).toBe('done');
    expect(result.nodes['end-a'].state).toBe('skipped');
  });

  it('发布校验：节点连回自己报专门文案，不再重复报流程循环', () => {
    const snapshot = l4Snapshot();
    const workflow: WorkflowConfig = {
      ...snapshot.workflow,
      edges: [
        ...snapshot.workflow.edges,
        {
          id: 'wfe-self-loop',
          sourceId: 'wf-l4-dept',
          targetId: 'wf-l4-dept',
          condition: null,
          isDefault: false,
        },
      ],
    };
    const issues = validateWorkflowGraph(workflow, snapshot.form, platformOf());
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: 'wf-l4-dept',
      message:
        '节点「部门负责人审批」不能连回自己；退回请用节点操作配置里的「退回」',
    });
    expect(
      issues.some((issue) => issue.message === '流程存在循环，请调整连线'),
    ).toBe(false);
  });
});
