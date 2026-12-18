import { createSeedState } from '../../seed';
import { ledgerService } from '../../service';
import { __resetStoreForTest, updateState } from '../../store';
import type {
  ApprovalNode,
  AssigneeSpec,
  ConfigSnapshot,
  FieldValue,
  FormConfig,
  LedgerRecord,
  User,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowTask,
} from '../../types';
import { estimateApprovers, resolveAssignees } from '../workflowAssignees';
import { autoLayout } from '../workflowLayout';
import { docOps } from '../workflowOps';
import { effectivePermissions } from '../workflowPermissions';
import { progressStates } from '../workflowProgress';
import { nextStatus } from '../workflowStatus';
import {
  validateWorkflowGraph,
  type WorkflowPlatform,
} from '../workflowValidate';

function emptySpec(): AssigneeSpec {
  return {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

function seedSnapshot(): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return snapshot;
}

function seedPlatform(): WorkflowPlatform {
  const seed = createSeedState();
  return {
    depts: seed.platform.depts,
    users: seed.platform.users,
    posts: seed.platform.posts,
    roles: seed.platform.roles,
    optionSources: seed.platform.optionSources,
  };
}

function l4Definition(): WorkflowConfig {
  return seedSnapshot().workflow;
}

function user(
  id: string,
  name: string,
  deptId: string,
  postIds: string[],
  roleIds: string[] = [],
  enabled = true,
): User {
  return { id, name, deptId, postIds, roleIds, enabled };
}

const DIRECTORY = {
  users: [
    user(
      'u-equip-lisi',
      '李四',
      'd-equip',
      ['post-dept-leader', 'post-equip-manager'],
      ['r-biz-all'],
    ),
    user('u-prod-lisi', '李四', 'd-prod', ['post-dept-leader'], ['r-biz-all']),
    user(
      'u-wangwu',
      '王五',
      'd-power',
      ['post-dept-leader', 'post-team-leader'],
      ['r-biz-dept'],
    ),
    user(
      'u-zhaoliu',
      '赵六',
      'd-safe',
      ['post-dept-leader', 'post-safety-manager'],
      ['r-admin'],
    ),
    user(
      'u-disabled',
      '停用用户',
      'd-equip',
      ['post-equip-manager'],
      ['r-biz-all'],
      false,
    ),
  ],
  posts: [
    { id: 'post-dept-leader', name: '部门负责人', order: 10, enabled: true },
    { id: 'post-equip-manager', name: '设备主管', order: 20, enabled: true },
    { id: 'post-team-leader', name: '班组长', order: 30, enabled: true },
    { id: 'post-safety-manager', name: '安全主管', order: 40, enabled: true },
  ],
  depts: [
    {
      id: 'd-root',
      name: '公司',
      parentId: null,
      order: 1,
      enabled: true,
      leaderId: null,
    },
    {
      id: 'd-equip',
      name: '设备部',
      parentId: 'd-root',
      order: 2,
      enabled: true,
      leaderId: 'u-equip-lisi',
    },
    {
      id: 'd-prod',
      name: '生产部',
      parentId: 'd-root',
      order: 3,
      enabled: true,
      leaderId: 'u-prod-lisi',
    },
    {
      id: 'd-power',
      name: '动力车间',
      parentId: 'd-prod',
      order: 4,
      enabled: true,
      leaderId: 'u-wangwu',
    },
    {
      id: 'd-safe',
      name: '安环部',
      parentId: 'd-root',
      order: 5,
      enabled: true,
      leaderId: 'u-zhaoliu',
    },
  ],
  roles: [
    {
      id: 'r-biz-all',
      name: '业务用户（全部数据）',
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
      autoGrantNewLedgers: true,
    },
    {
      id: 'r-biz-dept',
      name: '业务用户（本部门只读）',
      menuIds: [],
      buttonPermKeys: [],
      dataScope: 'dept' as const,
      consolePerms: {
        enter: false,
        create: false,
        edit: false,
        publish: false,
        dedupe: false,
      },
      autoGrantNewLedgers: false,
    },
    {
      id: 'r-admin',
      name: '权限管理员',
      menuIds: [],
      buttonPermKeys: [],
      dataScope: 'all' as const,
      consolePerms: {
        enter: true,
        create: false,
        edit: false,
        publish: false,
        dedupe: false,
      },
      autoGrantNewLedgers: false,
    },
  ],
};

const DEPT_FIELD_FORM: FormConfig = {
  canvas: [
    {
      kind: 'group',
      id: 'g',
      name: '分组',
      fieldIds: ['f-createDept', 'f-user'],
    },
  ],
  fields: {
    'f-createDept': {
      id: 'f-createDept',
      type: 'system',
      name: '创建部门',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '',
      binding: { kind: 'system', systemKey: 'createDept' },
      systemKey: 'createDept',
    },
    'f-user': {
      id: 'f-user',
      type: 'select',
      name: '负责人',
      status: 'enabled',
      pendingDelete: false,
      removedFromCanvas: false,
      required: false,
      widthRatio: 50,
      tipHtml: '',
      createdAt: '',
      binding: { kind: 'column', column: 'c', columnStatus: 'ready' },
      sourceType: 'employee',
      sourceId: null,
      customOptions: [],
      personRange: null,
      deptRange: null,
      selectMode: 'single',
      defaultOptionIds: [],
      conditionalDefaults: [],
      logicRules: [],
      optionRules: [],
      valueDefault: { mode: 'manual', nodeId: null },
    },
  },
};

function recordWithDept(deptId: string): LedgerRecord {
  return {
    id: '1',
    ledgerId: 'L4',
    values: {},
    sys: {
      createDeptId: deptId,
      createBy: 'u-prod-lisi',
      updateDeptId: deptId,
      updateBy: 'u-prod-lisi',
      createTime: '2026-12-15 08:00:00',
      updateTime: '2026-12-15 08:00:00',
      businessNo: null,
      version: 1,
      status: null,
      taskNodeName: null,
      taskAssignee: null,
      workflowInstanceId: null,
    },
    deleted: false,
    rev: 1,
  };
}

describe('resolveAssignees 四维度交集（Q01 验收 2）', () => {
  const context = {
    ...DIRECTORY,
    form: DEPT_FIELD_FORM,
  };

  it('四个维度都为 none 时 openToAll', () => {
    expect(resolveAssignees(emptySpec(), context)).toEqual({
      userIds: [],
      openToAll: true,
    });
  });

  it('部门 ∩ 岗位典型用法：设备部 ∩ 设备主管 → 李四（设备部）', () => {
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-equip'] },
      posts: { source: 'fixed', ids: ['post-equip-manager'] },
      roles: { source: 'none' },
    };
    expect(resolveAssignees(spec, context)).toEqual({
      userIds: ['u-equip-lisi'],
      openToAll: false,
    });
  });

  it('交集为空时 openToAll（部门精确匹配不含下级部门）', () => {
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-root'] },
      posts: { source: 'fixed', ids: ['post-equip-manager'] },
      roles: { source: 'none' },
    };
    expect(resolveAssignees(spec, context)).toEqual({
      userIds: [],
      openToAll: true,
    });
    // 生产部 ∩ 部门负责人 只命中生产部负责人，不包含下级动力车间王五
    const deptOnly: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-prod'] },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    expect(resolveAssignees(deptOnly, context).userIds).toEqual([
      'u-prod-lisi',
    ]);
  });

  it('引用系统字段「创建部门」与人员类表单字段', () => {
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'formField', fieldIds: ['f-createDept'] },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    expect(
      resolveAssignees(spec, {
        ...context,
        record: recordWithDept('d-power'),
      }),
    ).toEqual({ userIds: ['u-wangwu'], openToAll: false });

    const userSpec: AssigneeSpec = {
      users: { source: 'formField', fieldIds: ['f-user'] },
      depts: { source: 'none' },
      posts: { source: 'fixed', ids: ['post-equip-manager'] },
      roles: { source: 'none' },
    };
    const values: Record<string, FieldValue> = {
      'f-user': [
        { sourceId: 'employee', id: 'u-equip-lisi', label: '李四' },
        { sourceId: 'employee', id: 'u-zhaoliu', label: '赵六' },
      ],
    };
    expect(resolveAssignees(userSpec, { ...context, values }).userIds).toEqual([
      'u-equip-lisi',
    ]);
  });

  it('停用用户被排除；指定但未选任何 id 的维度按未配置处理', () => {
    const spec: AssigneeSpec = {
      users: { source: 'fixed', ids: ['u-disabled', 'u-equip-lisi'] },
      depts: { source: 'fixed', ids: [] },
      posts: { source: 'none' },
      roles: { source: 'none' },
    };
    expect(resolveAssignees(spec, context)).toEqual({
      userIds: ['u-equip-lisi'],
      openToAll: false,
    });
    const onlyDisabled: AssigneeSpec = {
      users: { source: 'fixed', ids: ['u-disabled'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    };
    expect(resolveAssignees(onlyDisabled, context).openToAll).toBe(true);
  });
});

describe('estimateApprovers（Q01 验收 3）', () => {
  const node = (
    assignee: AssigneeSpec,
    mode: 'any' | 'ratio' = 'ratio',
    ratio: number | null = 50,
  ): Pick<ApprovalNode, 'assignee' | 'mode' | 'ratio'> => ({
    assignee,
    mode,
    ratio,
  });

  it('只有指定类维度时按 ceil(比例 × 交集人数) 计算', () => {
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-equip'] },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    // 设备部只有 u-equip-lisi 一人是部门负责人：ceil(50% * 1)=1
    expect(estimateApprovers(node(spec), DIRECTORY)).toEqual({
      kind: 'count',
      count: 1,
    });
    const allLeaders: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'none' },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    // 4 个启用的部门负责人，ceil(60% * 4)=3
    expect(estimateApprovers(node(allLeaders, 'ratio', 60), DIRECTORY)).toEqual(
      { kind: 'count', count: 3 },
    );
    expect(estimateApprovers(node(allLeaders, 'any', null), DIRECTORY)).toEqual(
      { kind: 'count', count: 1 },
    );
  });

  it('含引用表单字段的维度返回 afterSubmit', () => {
    const spec: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'formField', fieldIds: ['f-createDept'] },
      posts: { source: 'fixed', ids: ['post-dept-leader'] },
      roles: { source: 'none' },
    };
    expect(estimateApprovers(node(spec), DIRECTORY)).toEqual({
      kind: 'afterSubmit',
    });
  });

  it('都未配置或交集为空返回 openToAll', () => {
    expect(estimateApprovers(node(emptySpec()), DIRECTORY)).toEqual({
      kind: 'openToAll',
    });
    const empty: AssigneeSpec = {
      users: { source: 'none' },
      depts: { source: 'fixed', ids: ['d-root'] },
      posts: { source: 'fixed', ids: ['post-team-leader'] },
      roles: { source: 'none' },
    };
    expect(estimateApprovers(node(empty), DIRECTORY)).toEqual({
      kind: 'openToAll',
    });
  });
});

describe('effectivePermissions（Q01 验收 4）', () => {
  function snapshotOf(enableApproval: boolean): ConfigSnapshot {
    const seed = createSeedState();
    const l4 = seed.ledgers.find((item) => item.id === 'L4');
    const snapshot = JSON.parse(
      JSON.stringify(l4?.versions[0]?.snapshot),
    ) as ConfigSnapshot;
    snapshot.menu.involveApproval = enableApproval;
    return snapshot;
  }

  it('分类来源字段强制可见、必填，不受节点权限影响', () => {
    const snapshot = snapshotOf(true);
    snapshot.list.category = {
      source: 'selector',
      fieldId: 'fld-l4-level',
      structure: 'flat',
      maxDepth: 4,
      duplicateRule: 'allow',
      countScope: 'self',
      showTree: false,
      showCount: false,
    };
    // 设备部审批节点里「检修等级」原本只读且不要求必填
    const perms = effectivePermissions(snapshot, 'wf-l4-equip');
    const level = perms.find((item) => item.fieldId === 'fld-l4-level');
    expect(level).toMatchObject({
      visible: true,
      editable: true,
      required: true,
    });
  });

  it('不涉及审批时回退到字段属性', () => {
    const snapshot = snapshotOf(false);
    const perms = effectivePermissions(snapshot, 'wf-l4-equip');
    const device = perms.find((item) => item.fieldId === 'fld-l4-device');
    const planDate = perms.find((item) => item.fieldId === 'fld-l4-plan-date');
    expect(device).toMatchObject({ visible: true, required: true });
    expect(planDate).toMatchObject({ visible: true, required: false });
  });

  it('字段已停用或不在画布时排除', () => {
    const snapshot = snapshotOf(true);
    snapshot.form.fields['fld-l4-content'].status = 'disabled';
    // remark 在 fields 里但不在画布上也应排除
    snapshot.form.canvas = snapshot.form.canvas.map((node) =>
      node.kind === 'group'
        ? {
            ...node,
            fieldIds: node.fieldIds.filter((id) => id !== 'fld-l4-remark'),
          }
        : node,
    );
    const perms = effectivePermissions(snapshot, 'start');
    const ids = perms.map((item) => item.fieldId);
    expect(ids).not.toContain('fld-l4-content');
    expect(ids).not.toContain('fld-l4-remark');
    expect(ids).toContain('fld-l4-device');
  });
});

describe('nextStatus 状态写值（Q01 验收 5）', () => {
  const config = l4Definition();

  it('覆盖第 2 节全部 10 行写值', () => {
    // 1. 不涉及审批 → 写入 null
    expect(nextStatus(config, { type: 'notInvolved' })).toEqual({
      action: 'set',
      statusOptionId: null,
    });
    // 2. 暂存 → 开始节点的状态
    expect(nextStatus(config, { type: 'saveDraft' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-wf-draft',
    });
    // 3. 提交后到达审批节点 / 4. 同意后到达下一审批节点
    expect(
      nextStatus(config, { type: 'advanceToNode', nodeId: 'wf-l4-dept' }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-wf-pending' });
    expect(
      nextStatus(config, { type: 'advanceToNode', nodeId: 'wf-l4-equip' }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-wf-processing' });
    // 5. 比例未达成、转办 → 不变
    expect(nextStatus(config, { type: 'unchanged' })).toEqual({
      action: 'keep',
    });
    // 6. 到达结束节点
    expect(
      nextStatus(config, { type: 'advanceToEnd', nodeId: 'wf-l4-end' }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-wf-approved' });
    expect(
      nextStatus(config, {
        type: 'advanceToEnd',
        nodeId: 'wf-l4-end-terminate',
      }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-wf-terminated' });
    // 7. 办理人终止 → 不改 sys.status（展示时按实例 terminated 显示「已终止」）
    expect(nextStatus(config, { type: 'terminate' })).toEqual({
      action: 'keep',
    });
    // 8. 退回发起人 → 开始节点的节点状态 / 9. 退回到已完成的审批节点 → 目标节点状态
    expect(nextStatus(config, { type: 'backToStart' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-wf-draft',
    });
    expect(
      nextStatus(config, { type: 'backToNode', nodeId: 'wf-l4-dept' }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-wf-pending' });
    // 10. 撤回 → 开始节点的节点状态
    expect(nextStatus(config, { type: 'withdraw' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-wf-draft',
    });
  });

  it('配置为 null 时保持原值不变', () => {
    const nulled: WorkflowConfig = {
      ...config,
      nodes: config.nodes.map((node) =>
        node.kind === 'start' || node.kind === 'approval' || node.kind === 'end'
          ? { ...node, statusOptionId: null }
          : node,
      ),
    };
    expect(nextStatus(nulled, { type: 'saveDraft' })).toEqual({
      action: 'keep',
    });
    expect(nextStatus(nulled, { type: 'terminate' })).toEqual({
      action: 'keep',
    });
    expect(nextStatus(nulled, { type: 'backToStart' })).toEqual({
      action: 'keep',
    });
    expect(nextStatus(nulled, { type: 'withdraw' })).toEqual({
      action: 'keep',
    });
    expect(
      nextStatus(nulled, { type: 'advanceToNode', nodeId: 'wf-l4-dept' }),
    ).toEqual({ action: 'keep' });
    expect(
      nextStatus(nulled, { type: 'advanceToEnd', nodeId: 'wf-l4-end' }),
    ).toEqual({ action: 'keep' });
  });
});

describe('docOps 操作可用条件（Q01 验收 6）', () => {
  const allOps = [
    'view',
    'edit',
    'delete',
    'submit',
    'approve',
    'approvalRecord',
  ] as const;

  it('查看需要数据范围与查看权限；创建人可在可编辑阶段编辑、提交、删除', () => {
    const base = {
      stage: null,
      inDataScope: true,
      isCreator: true,
      isInitiator: true,
      hasPendingTask: false,
      allowedOps: allOps,
    };
    expect(docOps(base)).toEqual([
      'view',
      'edit',
      'submit',
      'progress',
      'delete',
    ]);
    expect(docOps({ ...base, inDataScope: false })).toEqual([]);
    expect(docOps({ ...base, allowedOps: ['view', 'edit'] })).toEqual([
      'view',
      'edit',
    ]);
  });

  it('审批中、已通过、已终止时不能编辑、删除、提交；发起人可撤回', () => {
    const base = {
      stage: 'running' as const,
      inDataScope: true,
      isCreator: true,
      isInitiator: true,
      hasPendingTask: true,
      allowedOps: allOps,
    };
    expect(docOps(base)).toEqual(['view', 'approve', 'progress', 'withdraw']);
    expect(
      docOps({ ...base, stage: 'approved', hasPendingTask: false }),
    ).toEqual(['view', 'progress']);
    expect(
      docOps({ ...base, stage: 'terminated', hasPendingTask: false }),
    ).toEqual(['view', 'progress']);
  });

  it('非创建人不能编辑/提交/删除；非办理人不能审批；非发起人不能撤回', () => {
    const base = {
      stage: null,
      inDataScope: true,
      isCreator: false,
      isInitiator: false,
      hasPendingTask: false,
      allowedOps: allOps,
    };
    expect(docOps(base)).toEqual(['view', 'progress']);
    expect(
      docOps({
        ...base,
        stage: 'back',
        isCreator: true,
        isInitiator: true,
      }),
    ).toEqual(['view', 'edit', 'submit', 'progress', 'delete']);
    expect(
      docOps({
        ...base,
        stage: 'withdrawn',
        isCreator: true,
        isInitiator: true,
      }),
    ).toEqual(['view', 'edit', 'submit', 'progress', 'delete']);
    expect(
      docOps({
        ...base,
        stage: 'running',
        hasPendingTask: false,
        allowedOps: allOps,
      }),
    ).toEqual(['view', 'progress']);
  });

  it('需要对应的按钮权限', () => {
    const base = {
      stage: 'running' as const,
      inDataScope: true,
      isCreator: true,
      isInitiator: true,
      hasPendingTask: true,
      allowedOps: ['view'] as const,
    };
    expect(docOps(base)).toEqual(['view']);
  });
});

describe('validateWorkflowGraph（Q01 验收 7）', () => {
  const platform = seedPlatform();
  const snapshot = seedSnapshot();

  it('种子 L4 零问题', () => {
    expect(
      validateWorkflowGraph(snapshot.workflow, snapshot.form, platform),
    ).toEqual([]);
  });

  it('签字人员仅在「需要签字 + 指定签字 + 四个维度无数据」时校验并必填', () => {
    const missingSigner = broken((config) => {
      const node = config.nodes.find((item) => item.kind === 'approval');
      if (!node || node.kind !== 'approval') throw new Error('缺少审批节点');
      node.sign = {
        required: true,
        scope: 'designated',
        signers: emptySpec(),
        multiple: false,
      };
    });
    expect(
      missingSigner.some((issue) =>
        issue.message.includes('为需要签字的节点，请指定签字人员'),
      ),
    ).toBe(true);

    const unlimited = broken((config) => {
      const node = config.nodes.find((item) => item.kind === 'approval');
      if (!node || node.kind !== 'approval') throw new Error('缺少审批节点');
      node.sign = {
        required: true,
        scope: 'any',
        signers: emptySpec(),
        multiple: false,
      };
    });
    expect(
      unlimited.some((issue) => issue.message.includes('请指定签字人员')),
    ).toBe(false);

    const configuredSigner = broken((config) => {
      const node = config.nodes.find((item) => item.kind === 'approval');
      if (!node || node.kind !== 'approval') throw new Error('缺少审批节点');
      node.sign = {
        required: true,
        scope: 'designated',
        signers: {
          ...emptySpec(),
          users: { source: 'fixed', ids: ['u-lisi'] },
        },
        multiple: false,
      };
    });
    expect(
      configuredSigner.some((issue) =>
        issue.message.includes('请指定签字人员'),
      ),
    ).toBe(false);
  });

  function broken(mutate: (config: WorkflowConfig, form: FormConfig) => void) {
    const config = JSON.parse(
      JSON.stringify(snapshot.workflow),
    ) as WorkflowConfig;
    const form = JSON.parse(JSON.stringify(snapshot.form)) as FormConfig;
    mutate(config, form);
    return validateWorkflowGraph(config, form, platform);
  }

  function idsOf(config: WorkflowConfig): string[] {
    return config.nodes.map((node) => node.id);
  }

  it('开始节点数量与结束节点至少一个', () => {
    expect(
      broken((config) => {
        config.nodes = config.nodes.filter((node) => node.kind !== 'start');
      }).some((issue) => issue.message.includes('开始节点')),
    ).toBe(true);
    expect(
      broken((config) => {
        config.nodes = config.nodes.filter((node) => node.kind !== 'end');
      }).some((issue) => issue.message.includes('结束节点')),
    ).toBe(true);
    expect(
      broken((config) => {
        config.nodes.push({
          id: 'wf-extra-start',
          kind: 'start',
          name: '另一个开始',
          position: { x: 0, y: 0 },
          statusOptionId: 'oi-wf-draft',
          fieldPermissions: [],
        });
      }).some((issue) => issue.message.includes('开始节点')),
    ).toBe(true);
  });

  it('检测环', () => {
    expect(
      broken((config) => {
        config.edges.push({
          id: 'edge-cycle',
          sourceId: 'wf-l4-cc',
          targetId: 'wf-l4-dept',
          condition: null,
          isDefault: false,
        });
      }).some((issue) => issue.message.includes('循环')),
    ).toBe(true);
  });

  it('除孤立的终止结束节点外都必须能从开始到达', () => {
    // 孤立的终止结束节点合法
    expect(idsOf(snapshot.workflow)).toContain('wf-l4-end-terminate');
    // 删除指向抄送节点的连线使其不可达，应报错
    expect(
      broken((config) => {
        config.edges = config.edges.filter(
          (edge) => edge.targetId !== 'wf-l4-cc',
        );
      }).some((issue) => issue.message.includes('无法从开始节点到达')),
    ).toBe(true);
  });

  it('非结束节点必须有出线；条件节点至少两条出线且恰好一条默认', () => {
    expect(
      broken((config) => {
        config.edges = config.edges.filter(
          (edge) => edge.targetId !== 'wf-l4-cc',
        );
      }).some((issue) => issue.message.includes('没有后续节点')),
    ).toBe(true);
    expect(
      broken((config) => {
        config.edges = config.edges.filter(
          (edge) => edge.id !== 'wfe-l4-condition-default',
        );
      }).some((issue) => issue.message.includes('默认出线')),
    ).toBe(true);
    expect(
      broken((config) => {
        config.edges.push({
          id: 'wfe-extra-default',
          sourceId: 'wf-l4-cond',
          targetId: 'wf-l4-end-terminate',
          condition: null,
          isDefault: true,
        });
      }).some((issue) => issue.message.includes('默认出线')),
    ).toBe(true);
  });

  it('审批节点名称和状态必填，比例 1～100', () => {
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.name = ' ';
        }
      }).some((issue) => issue.message.includes('审批节点名称')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.statusOptionId = null;
        }
      }).some((issue) => issue.message.includes('节点状态')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.mode = 'ratio';
          node.ratio = 0;
        }
      }).some((issue) => issue.message.includes('1–100')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.mode = 'ratio';
          node.ratio = 101;
        }
      }).some((issue) => issue.message.includes('1–100')),
    ).toBe(true);
  });

  it('字段引用、字典选项、岗位、部门、角色、人员必须存在且启用', () => {
    expect(
      broken((_config, form) => {
        form.fields['fld-l4-device'].status = 'disabled';
      }).some((issue) => issue.message.includes('字段不存在或已停用')),
    ).toBe(true);
    expect(
      broken((config) => {
        config.statusSourceId = 'missing-dict';
      }).some((issue) => issue.message.includes('状态字典不存在')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.statusOptionId = 'missing-option';
        }
      }).some((issue) => issue.message.includes('节点状态不存在或已停用')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.assignee.posts = { source: 'fixed', ids: ['post-missing'] };
        }
      }).some((issue) => issue.message.includes('岗位不存在或已停用')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-equip');
        if (node?.kind === 'approval') {
          node.assignee.depts = { source: 'fixed', ids: ['d-missing'] };
        }
      }).some((issue) => issue.message.includes('部门不存在或已停用')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.assignee.roles = { source: 'fixed', ids: ['r-missing'] };
        }
      }).some((issue) => issue.message.includes('角色不存在')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-cc');
        if (node?.kind === 'cc') {
          node.recipients.users = {
            source: 'fixed',
            ids: ['u-missing'],
          };
        }
      }).some((issue) => issue.message.includes('用户不存在或已停用')),
    ).toBe(true);
  });

  it('引用表单字段的维度要求字段类型合法', () => {
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.assignee.depts = {
            source: 'formField',
            fieldIds: ['fld-l4-device'],
          };
        }
      }).some((issue) => issue.message.includes('字段类型不合法')),
    ).toBe(true);
    expect(
      broken((config) => {
        const node = config.nodes.find((item) => item.id === 'wf-l4-dept');
        if (node?.kind === 'approval') {
          node.assignee.posts = {
            source: 'formField',
            fieldIds: ['fld-l4-create-dept'],
          };
        }
      }).some((issue) => issue.message.includes('不支持引用表单字段')),
    ).toBe(true);
  });
});

describe('progressStates（Q01 验收 8）', () => {
  const definition = l4Definition();
  const seed = createSeedState();

  function instanceOf(id: string): WorkflowInstance {
    const found = seed.workflowInstances.find((item) => item.id === id);
    if (!found) {
      throw new Error(`缺少实例 ${id}`);
    }
    return found;
  }

  function actionsOf(instanceId: string): WorkflowAction[] {
    return seed.workflowActions.filter(
      (item) => item.instanceId === instanceId,
    );
  }

  function tasksOf(instanceId: string): WorkflowTask[] {
    return seed.workflowTasks.filter((item) => item.instanceId === instanceId);
  }

  it('重大检修走完时抄送节点和设备部审批为 done，走到的连线标记走过', () => {
    const result = progressStates(
      definition,
      instanceOf('wfi-l4-06'),
      actionsOf('wfi-l4-06'),
      tasksOf('wfi-l4-06'),
    );
    expect(result.nodes['wf-l4-dept'].state).toBe('done');
    expect(result.nodes['wf-l4-equip'].state).toBe('done');
    expect(result.nodes['wf-l4-cc'].state).toBe('done');
    expect(result.nodes['wf-l4-end'].state).toBe('done');
    expect(result.edges['wfe-l4-condition-major']).toBe(true);
    expect(result.edges['wfe-l4-condition-default']).toBe(false);
    expect(result.nodes['wf-l4-end-terminate'].state).toBe('pending');
  });

  it('一般检修时设备部审批与抄送节点为 skipped', () => {
    const result = progressStates(
      definition,
      instanceOf('wfi-l4-07'),
      actionsOf('wfi-l4-07'),
      tasksOf('wfi-l4-07'),
    );
    expect(result.nodes['wf-l4-dept'].state).toBe('done');
    expect(result.nodes['wf-l4-equip'].state).toBe('skipped');
    expect(result.nodes['wf-l4-cc'].state).toBe('skipped');
    expect(result.nodes['wf-l4-end'].state).toBe('done');
    expect(result.edges['wfe-l4-condition-major']).toBe(false);
    expect(result.edges['wfe-l4-condition-default']).toBe(true);
  });

  it('退回后重走的节点取最近一次的结果', () => {
    const result = progressStates(
      definition,
      instanceOf('wfi-l4-08'),
      actionsOf('wfi-l4-08'),
      tasksOf('wfi-l4-08'),
    );
    expect(result.nodes['wf-l4-dept'].state).toBe('done');
    expect(result.nodes['wf-l4-dept'].latestAction?.action).toBe('approve');
    expect(result.nodes['wf-l4-equip'].state).toBe('done');
    expect(result.nodes['wf-l4-end'].state).toBe('done');
  });

  it('进行中节点为 active，未提交时全部 pending 且连线未走过', () => {
    const running = progressStates(
      definition,
      instanceOf('wfi-l4-01'),
      actionsOf('wfi-l4-01'),
      tasksOf('wfi-l4-01'),
    );
    expect(running.nodes['wf-l4-start'].state).toBe('done');
    expect(running.nodes['wf-l4-dept'].state).toBe('active');
    expect(running.nodes['wf-l4-cond'].state).toBe('pending');
    expect(running.edges['wfe-l4-start-dept']).toBe(true);
    expect(running.edges['wfe-l4-dept-condition']).toBe(false);

    const empty = progressStates(definition, null, [], []);
    for (const node of definition.nodes) {
      expect(empty.nodes[node.id].state).toBe('pending');
    }
    for (const edge of definition.edges) {
      expect(empty.edges[edge.id]).toBe(false);
    }
  });
});

describe('autoLayout（Q01 布局规则）', () => {
  it('按开始节点层次排布：x = 80 + 层次×220，同层 y 从 200 起每行加 140', () => {
    const config = autoLayout(l4Definition());
    const byId = new Map(config.nodes.map((node) => [node.id, node]));
    expect(byId.get('wf-l4-start')?.position).toEqual({ x: 80, y: 200 });
    expect(byId.get('wf-l4-dept')?.position).toEqual({ x: 300, y: 200 });
    expect(byId.get('wf-l4-cond')?.position).toEqual({ x: 520, y: 200 });
    // equip 在第 3 层，end 也在第 3 层（条件默认出线直达），同层 y 递增
    expect(byId.get('wf-l4-equip')?.position.x).toBe(740);
    expect(byId.get('wf-l4-end')?.position.x).toBe(740);
    expect(byId.get('wf-l4-equip')?.position.y).toBe(200);
    expect(byId.get('wf-l4-end')?.position.y).toBe(340);
  });
});

describe('占位服务方法与权限（Q01 适配）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('Q03 服务方法已实现：listPosts、流程审批集中页与可参与审批人员不再抛未实现', async () => {
    const posts = await ledgerService.listPosts();
    expect(posts.map((item) => item.name)).toEqual([
      '部门负责人',
      '安全主管',
      '设备主管',
      '班组长',
      '安全员',
    ]);
    const page = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      page: 1,
      pageSize: 10,
    });
    expect(page.total).toBeGreaterThan(0);
    expect(page.tabCounts.all).toBeGreaterThan(0);
    const filters = await ledgerService.listWorkflowDocFilters('web');
    expect(filters.initiators.length).toBeGreaterThan(0);
    expect(filters.nodeNames.length).toBeGreaterThan(0);
    expect(filters.statuses.length).toBeGreaterThan(0);
    const candidates = await ledgerService.listNodeCandidates({
      ledgerId: 'L4',
      recordId: '10026',
      nodeId: 'wf-l4-dept',
      terminal: 'web',
      page: 1,
      pageSize: 10,
    });
    expect(candidates.openToAll).toBe(false);
    expect(candidates.total).toBe(1);
  });

  it('getWorkflowDetail 按端判断审批记录权限：APP 无权限时 FORBIDDEN', async () => {
    updateState((draft) => {
      const role = draft.platform.roles.find((item) => item.id === 'r-config');
      if (role) {
        role.buttonPermKeys = role.buttonPermKeys.filter(
          (key) => key !== 'ledger:LDG0004:app:approvalRecord',
        );
      }
    });
    // v2.1：参与人（如发起人）不受按钮权限限制；用未参与过的 10034 验证按端判断。
    const web = await ledgerService.getWorkflowDetail('L4', '10034', 'web');
    expect(web.instance?.id).toBe('wfi-l4-07');
    expect(web.nodes.length).toBeGreaterThan(0);
    await expect(
      ledgerService.getWorkflowDetail('L4', '10034', 'app'),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '当前无权查看该记录的审批记录',
    });
  });

  it('非创建人提交返回 FORBIDDEN「只有创建人可以提交该记录」', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-sunqi';
    });
    await expect(
      ledgerService.submitRecord({
        ledgerId: 'L4',
        recordId: '10026',
        terminal: 'web',
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: '只有创建人可以提交该记录',
    });
  });
});
