import { deepClone } from '../clone';
import { ensureDemoBundles, migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ConfigSnapshot,
  DemoState,
  LedgerFunction,
  LedgerRecord,
  WorkflowAction,
  WorkflowInstance,
  WorkflowTask,
} from '../types';

function downgradeSnapshot(snapshot: ConfigSnapshot): void {
  const workflow = snapshot.workflow;
  const nodes = workflow.nodes.map((node) => {
    if (node.kind === 'start') {
      return { id: node.id, name: node.name, kind: 'start' };
    }
    if (node.kind === 'approval') {
      const rules =
        node.id === 'wf-l4-dept'
          ? [{ kind: 'deptLeader', from: 'initiatorDept', fieldId: null }]
          : node.id === 'wf-l4-equip'
            ? [{ kind: 'users', userIds: ['u-lisi'] }]
            : [{ kind: 'users', userIds: ['u-lisi'] }];
      return {
        id: node.id,
        name: node.name,
        kind: 'approval',
        assigneeRules: rules,
        mode: node.mode,
        ratio: node.ratio,
        fieldPermissions: node.fieldPermissions,
        allowBack: node.operations.some(
          (operation) => operation.key === 'back',
        ),
      };
    }
    if (node.kind === 'cc') {
      return {
        id: node.id,
        name: node.name,
        kind: 'cc',
        recipients: [{ kind: 'users', userIds: ['u-zhaoliu'] }],
      };
    }
    if (node.kind === 'end') {
      return {
        id: node.id,
        name: node.name,
        kind: 'end',
        result: node.result,
      };
    }
    return { id: node.id, name: node.name, kind: 'condition' };
  });
  snapshot.workflow = {
    nodes: nodes as unknown as ConfigSnapshot['workflow']['nodes'],
    edges: workflow.edges,
  } as unknown as ConfigSnapshot['workflow'];
}

function statusKeyOf(status: string | null): string | null {
  switch (status) {
    case 'oi-wf-draft':
      return 'draft';
    case 'oi-wf-pending':
    case 'oi-wf-processing':
      return 'waiting';
    case 'oi-wf-approved':
      return 'finish';
    case 'oi-wf-rejected':
      return 'back';
    case 'oi-wf-withdrawn':
      return 'cancel';
    case 'oi-wf-terminated':
      return 'termination';
    default:
      return status;
  }
}

function buildV4State(): DemoState {
  const seed = createSeedState();
  const state = deepClone(seed) as unknown as Record<string, unknown>;
  const platform = state.platform as Record<string, unknown>;
  delete platform.posts;
  delete platform.optionSources;
  platform.optionSources = seed.platform.optionSources.filter(
    (item) => item.id !== 'os-wf-status',
  );
  const users = platform.users as Array<Record<string, unknown>>;
  for (const user of users) {
    delete user.postIds;
  }

  const ledgers = state.ledgers as LedgerFunction[];
  for (const ledger of ledgers) {
    if (ledger.draft) {
      downgradeSnapshot(ledger.draft);
    }
    for (const version of ledger.versions) {
      downgradeSnapshot(version.snapshot);
    }
    if (ledger.id === 'L4') {
      for (const version of ledger.versions) {
        delete version.snapshot.form.fields['fld-l4-create-dept'];
        delete version.snapshot.form.fields['fld-l4-business-no'];
      }
    } else {
      for (const version of ledger.versions) {
        version.snapshot.workflow = {
          nodes: [],
          edges: [],
        } as unknown as ConfigSnapshot['workflow'];
      }
      if (ledger.draft) {
        ledger.draft.workflow = {
          nodes: [],
          edges: [],
        } as unknown as ConfigSnapshot['workflow'];
      }
    }
  }

  const records = state.records as LedgerRecord[];
  for (const record of records) {
    record.sys.status = statusKeyOf(record.sys.status);
  }

  const tasks = state.workflowTasks as Array<
    WorkflowTask & { openToAll?: boolean }
  >;
  let allTaskMarked = false;
  for (const task of tasks) {
    delete (task as unknown as Record<string, unknown>).openToAll;
    if (!allTaskMarked && task.id === 'wft-l4-01-dept') {
      task.mode = 'any';
      allTaskMarked = true;
    }
    if (task.id === 'wft-l4-06-equip') {
      (task as unknown as { mode: string }).mode = 'all';
      (task as { ratio?: number | null }).ratio = null;
    }
  }

  const instances = state.workflowInstances as Array<
    WorkflowInstance & { selectedAssignees?: Record<string, string[]> }
  >;
  for (const instance of instances) {
    instance.selectedAssignees = {};
  }

  const actions = (state.workflowActions as WorkflowAction[]).filter(
    (action) => action.action !== 'transfer',
  );
  for (const action of actions) {
    const loose = action as unknown as Record<string, unknown>;
    delete loose.transferToId;
    delete loose.signatures;
  }
  state.workflowActions = actions;
  state.schemaVersion = 4;
  return state as unknown as DemoState;
}

function migrated(): DemoState {
  const result = migrateState(buildV4State());
  if (!result) {
    throw new Error('v4 迁移失败');
  }
  expect(result.from).toBe(4);
  return result.state;
}

describe('v4 → v5 迁移（Q01 验收 1）', () => {
  it('平台补岗位、用户岗位与状态字典', () => {
    const state = migrated();
    expect(state.schemaVersion).toBe(7);
    expect(state.platform.posts.map((item) => item.name)).toEqual([
      '部门负责人',
      '安全主管',
      '设备主管',
      '班组长',
      '安全员',
    ]);
    const byId = new Map(state.platform.users.map((item) => [item.id, item]));
    expect(byId.get('u-lisi')?.postIds).toEqual(
      expect.arrayContaining(['post-dept-leader', 'post-equip-manager']),
    );
    expect(byId.get('u-lisi2')?.postIds).toContain('post-dept-leader');
    expect(byId.get('u-wangwu')?.postIds).toEqual(
      expect.arrayContaining(['post-dept-leader', 'post-team-leader']),
    );
    expect(byId.get('u-sunqi')?.postIds).toEqual(['post-dept-leader']);
    expect(byId.get('u-zhangsan')?.postIds).toEqual([]);
    expect(byId.get('u-sunba')?.postIds).toEqual(['post-safety-officer']);
    const status = state.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    );
    expect(status?.items.map((item) => item.label)).toEqual([
      '草稿',
      '待审批',
      '审批中',
      '已通过',
      '已驳回',
      '已撤回',
      '已终止',
    ]);
  });

  it('流程配置转成 v2.0：状态、动作状态、文档、节点坐标与节点配置', () => {
    const state = migrated();
    const l4 = state.ledgers.find((item) => item.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('L4 快照缺失');
    }
    const workflow = snapshot.workflow;
    expect(workflow.statusSourceId).toBe('os-wf-status');
    expect(workflow.actionStatus).toEqual({
      back: 'oi-wf-rejected',
      withdraw: 'oi-wf-withdrawn',
      terminate: 'oi-wf-terminated',
    });
    expect(workflow.document).toEqual({
      titleFieldId: null,
      codeFieldId: null,
      deptFieldId: null,
    });

    const nodeById = new Map(workflow.nodes.map((node) => [node.id, node]));
    expect(nodeById.get('wf-l4-start')?.position).toEqual({ x: 80, y: 200 });
    expect(nodeById.get('wf-l4-dept')?.position).toEqual({ x: 300, y: 200 });

    const start = nodeById.get('wf-l4-start');
    expect(start?.kind).toBe('start');
    if (start?.kind === 'start') {
      expect(start.statusOptionId).toBe('oi-wf-draft');
      const device = start.fieldPermissions.find(
        (item) =>
          item.ref.kind === 'field' && item.ref.fieldId === 'fld-l4-device',
      );
      const level = start.fieldPermissions.find(
        (item) =>
          item.ref.kind === 'field' && item.ref.fieldId === 'fld-l4-level',
      );
      expect(device).toMatchObject({
        visible: true,
        editable: true,
        required: true,
      });
      expect(level).toMatchObject({
        visible: true,
        editable: true,
        required: true,
      });
    }

    const dept = nodeById.get('wf-l4-dept');
    expect(dept?.kind).toBe('approval');
    if (dept?.kind === 'approval') {
      expect(dept.defaultComment).toBe('');
      expect(dept.statusOptionId).toBe('oi-wf-processing');
      expect(dept.operations).toEqual([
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
      ]);
      expect(dept.operationsConfigured).toBe(true);
      expect(dept.fieldPermissionsConfigured).toBe(true);
      expect(dept.assignee.posts).toEqual({
        source: 'fixed',
        ids: ['post-dept-leader'],
      });
      expect(dept.assignee.depts.source).toBe('formField');
      const fieldIds =
        dept.assignee.depts.source === 'formField'
          ? dept.assignee.depts.fieldIds
          : [];
      expect(fieldIds).toHaveLength(1);
      const createDeptField = snapshot.form.fields[fieldIds[0]];
      expect(createDeptField).toMatchObject({
        type: 'system',
        systemKey: 'createDept',
        status: 'enabled',
      });
      expect(dept.sign).toEqual({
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
      expect(dept.mode).toBe('any');
      expect(dept.ratio).toBeNull();
    }

    const equip = nodeById.get('wf-l4-equip');
    if (equip?.kind === 'approval') {
      expect(equip.assignee.users).toEqual({
        source: 'fixed',
        ids: ['u-lisi'],
      });
      expect(equip.statusOptionId).toBe('oi-wf-processing');
    } else {
      throw new Error('设备部审批节点缺失');
    }

    const cc = nodeById.get('wf-l4-cc');
    expect(cc?.kind).toBe('cc');
    if (cc?.kind === 'cc') {
      expect(cc.recipients.users).toEqual({
        source: 'fixed',
        ids: ['u-zhaoliu'],
      });
    }

    const end = nodeById.get('wf-l4-end');
    expect(end).toMatchObject({
      kind: 'end',
      result: 'approved',
      statusOptionId: 'oi-wf-approved',
    });
    const endTerminate = nodeById.get('wf-l4-end-terminate');
    expect(endTerminate).toMatchObject({
      kind: 'end',
      result: 'terminated',
      statusOptionId: 'oi-wf-terminated',
    });
  });

  it('记录状态由旧键换成选项 id，waiting 取当前节点状态', () => {
    const state = migrated();
    const statusOf = (id: string) =>
      state.records.find((item) => item.id === id)?.sys.status;
    expect(statusOf('10026')).toBe('oi-wf-draft');
    expect(statusOf('10028')).toBe('oi-wf-processing');
    expect(statusOf('10031')).toBe('oi-wf-processing');
    expect(statusOf('10033')).toBe('oi-wf-approved');
    expect(statusOf('10036')).toBe('oi-wf-rejected');
    expect(statusOf('10037')).toBe('oi-wf-withdrawn');
    expect(statusOf('10038')).toBe('oi-wf-terminated');
    // L1 不涉及审批的记录保持 null
    expect(statusOf('10001')).toBeNull();
  });

  it('任务 all→ratio 100 且补 openToAll；实例删 selectedAssignees；流转记录补字段', () => {
    const state = migrated();
    const task = state.workflowTasks.find(
      (item) => item.id === 'wft-l4-06-equip',
    );
    expect(task).toMatchObject({
      mode: 'ratio',
      ratio: 100,
      openToAll: false,
    });
    const other = state.workflowTasks.find(
      (item) => item.id === 'wft-l4-01-dept',
    );
    expect(other?.openToAll).toBe(false);
    for (const instance of state.workflowInstances) {
      expect('selectedAssignees' in instance).toBe(false);
    }
    for (const action of state.workflowActions) {
      expect(action.transferToId).toBeNull();
      expect(Array.isArray(action.signatures)).toBe(true);
    }
  });

  it('迁移后再执行 ensureDemoBundles 结果不变（幂等）', () => {
    const state = migrated();
    const before = JSON.stringify(state);
    ensureDemoBundles(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});
