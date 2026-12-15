import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError, ValidationIssue } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ConfigSnapshot,
  LedgerFunction,
  WorkflowConfig,
} from '../../types';
import {
  buildPublishPreview,
  currentSnapshotOf,
  pendingDeleteImpacts,
  workflowChanged,
} from '../publishPreview';
import {
  type PublishValidationInput,
  validateForPublish,
} from '../publishValidation';
import { defaultWorkflow } from '../workflow';

const L4_FIELD = {
  device: 'fld-l4-device',
  level: 'fld-l4-level',
  planDate: 'fld-l4-plan-date',
  content: 'fld-l4-content',
  remark: 'fld-l4-remark',
} as const;

const L4_NODE = {
  dept: 'wf-l4-dept',
  condition: 'wf-l4-cond',
  equip: 'wf-l4-equip',
  cc: 'wf-l4-cc',
  end: 'wf-l4-end',
} as const;

const L4_EDGE = {
  conditionMajor: 'wfe-l4-condition-major',
} as const;

function getLedger(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`种子台账 ${id} 不存在`);
  }
  return ledger;
}

function formalSnapshot(id: string): ConfigSnapshot {
  const ledger = getLedger(id);
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error(`台账 ${id} 没有正式版本`);
  }
  return deepClone(version.snapshot);
}

function stageDraft(
  ledgerId: string,
  mutate: (snapshot: ConfigSnapshot) => void,
): number {
  updateState((state) => {
    const ledger = state.ledgers.find((item) => item.id === ledgerId);
    if (!ledger) {
      throw new Error(`台账 ${ledgerId} 不存在`);
    }
    const base = ledger.draft
      ? deepClone(ledger.draft)
      : deepClone(
          ledger.versions.find((item) => item.version === ledger.currentVersion)
            ?.snapshot ?? ({} as ConfigSnapshot),
        );
    if (ledgerId === 'L4') {
      // P01 种子 L4 的 APP 图标 BuildOutlined 不在 APP 图标库内，测试发布前先修正。
      base.menu.appIcon = 'ScheduleOutlined';
    }
    mutate(base);
    ledger.draft = base;
    ledger.draftRev += 1;
  });
  return getLedger(ledgerId).draftRev;
}

function validationInput(
  snapshot: ConfigSnapshot,
  ledgerId = 'L4',
): PublishValidationInput {
  const state = getState();
  const ledger: LedgerFunction = {
    ...deepClone(getLedger(ledgerId)),
    draft: deepClone(snapshot),
  };
  return {
    ledger,
    snapshot: deepClone(snapshot),
    published: currentSnapshotOf(ledger),
    records: state.records.filter((record) => record.ledgerId === ledgerId),
    menus: state.platform.menus,
    ledgers: state.ledgers,
    icons: state.platform.icons,
    optionSources: state.platform.optionSources,
  };
}

function workflowIssues(issues: ValidationIssue[]): ValidationIssue[] {
  return issues.filter((issue) => issue.tab === 'workflow');
}

function approvalNode(snapshot: ConfigSnapshot, nodeId: string) {
  const node = snapshot.workflow.nodes.find((item) => item.id === nodeId);
  if (!node || node.kind !== 'approval') {
    throw new Error(`审批节点 ${nodeId} 不存在`);
  }
  return node;
}

function simpleWorkflow(form: ConfigSnapshot['form']): WorkflowConfig {
  let seq = 0;
  return defaultWorkflow(form, () => `wf-l1-test-${++seq}`);
}

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

function disableField(snapshot: ConfigSnapshot, fieldId: string): void {
  snapshot.form.fields[fieldId].status = 'disabled';
}

function removeFromCanvas(snapshot: ConfigSnapshot, fieldId: string): void {
  snapshot.form.canvas = snapshot.form.canvas
    .map((node) =>
      node.kind === 'group'
        ? {
            ...node,
            fieldIds: node.fieldIds.filter((id) => id !== fieldId),
          }
        : node,
    )
    .filter((node) => node.kind === 'group' || node.fieldId !== fieldId);
}

describe('保存草稿：流程结构校验（P03 第 1 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('流程结构 save 级问题阻止保存，定位到 workflow 页签', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L4',
    });
    const snapshot = deepClone(data.snapshot);
    snapshot.menu.appIcon = 'ScheduleOutlined';
    approvalNode(snapshot, L4_NODE.equip).name = '部门负责人审批';
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: 'L4',
        snapshot,
        baseDraftRev: data.draftRev,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.equip,
      message: '节点名称不能重复',
    });
    expect(getLedger('L4').draftRev).toBe(data.draftRev);
  });

  it('合法流程可正常保存草稿', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L4',
    });
    const snapshot = deepClone(data.snapshot);
    snapshot.menu.appIcon = 'ScheduleOutlined';
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L4',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    expect(saved.ledger.draft).not.toBeNull();
  });

  it('不涉及审批时结构问题不阻止保存', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(data.snapshot);
    snapshot.menu.involveApproval = false;
    snapshot.workflow = {
      nodes: [
        {
          id: 'n1',
          kind: 'approval',
          name: '重名',
          assigneeRules: [],
          mode: 'any',
          ratio: null,
          fieldPermissions: [],
          allowBack: true,
        },
        { id: 'n2', kind: 'end', name: '重名', result: 'approved' },
      ],
      edges: [],
    };
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    expect(saved.ledger.draft?.menu.involveApproval).toBe(false);
  });
});

describe('发布校验：流程字段引用（P03 第 2 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('字段权限引用停用字段：提示字段权限文案', () => {
    const snapshot = formalSnapshot('L4');
    disableField(snapshot, L4_FIELD.level);
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.dept,
      message:
        '部门负责人审批的字段权限引用了检修等级，该字段已不可用，请重新选择或移除',
    });
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.equip,
      message:
        '设备部审批的字段权限引用了检修等级，该字段已不可用，请重新选择或移除',
    });
  });

  it('字段权限引用不存在的字段：提示字段权限文案并退回 fieldId', () => {
    const snapshot = formalSnapshot('L4');
    delete snapshot.form.fields[L4_FIELD.level];
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.dept,
      message: `部门负责人审批的字段权限引用了${L4_FIELD.level}，该字段已不可用，请重新选择或移除`,
    });
  });

  it('字段权限引用不在画布的字段：提示字段权限文案', () => {
    const snapshot = formalSnapshot('L4');
    removeFromCanvas(snapshot, L4_FIELD.level);
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.dept,
      message:
        '部门负责人审批的字段权限引用了检修等级，该字段已不可用，请重新选择或移除',
    });
  });

  it('出线条件引用停用字段：提示分支条件文案（节点为条件分支节点）', () => {
    const snapshot = formalSnapshot('L4');
    disableField(snapshot, L4_FIELD.level);
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_EDGE.conditionMajor,
      message:
        '是否重大检修的分支条件引用了检修等级，该字段已不可用，请重新选择',
    });
  });

  it('出线条件引用不存在或不在画布的字段：提示分支条件文案', () => {
    const missing = formalSnapshot('L4');
    delete missing.form.fields[L4_FIELD.level];
    expect(
      workflowIssues(validateForPublish(validationInput(missing))),
    ).toContainEqual({
      tab: 'workflow',
      target: L4_EDGE.conditionMajor,
      message: `是否重大检修的分支条件引用了${L4_FIELD.level}，该字段已不可用，请重新选择`,
    });

    const offCanvas = formalSnapshot('L4');
    removeFromCanvas(offCanvas, L4_FIELD.level);
    expect(
      workflowIssues(validateForPublish(validationInput(offCanvas))),
    ).toContainEqual({
      tab: 'workflow',
      target: L4_EDGE.conditionMajor,
      message:
        '是否重大检修的分支条件引用了检修等级，该字段已不可用，请重新选择',
    });
  });

  it('办理人规则「表单字段取人」引用停用/不存在/不在画布字段：提示办理人文案', () => {
    for (const mode of ['disabled', 'missing', 'offCanvas'] as const) {
      __resetStoreForTest();
      const snapshot = formalSnapshot('L4');
      const equip = approvalNode(snapshot, L4_NODE.equip);
      equip.assigneeRules = [{ kind: 'formField', fieldId: L4_FIELD.level }];
      if (mode === 'disabled') {
        disableField(snapshot, L4_FIELD.level);
      } else if (mode === 'missing') {
        delete snapshot.form.fields[L4_FIELD.level];
      } else {
        removeFromCanvas(snapshot, L4_FIELD.level);
      }
      const name = mode === 'missing' ? L4_FIELD.level : '检修等级';
      const issues = workflowIssues(
        validateForPublish(validationInput(snapshot)),
      );
      expect(issues).toContainEqual({
        tab: 'workflow',
        target: L4_NODE.equip,
        message: `设备部审批的办理人引用了${name}，该字段已不可用，请重新选择`,
      });
    }
  });

  it('办理人规则「部门负责人取字段」引用停用字段：提示办理人文案', () => {
    const snapshot = formalSnapshot('L4');
    const dept = approvalNode(snapshot, L4_NODE.dept);
    dept.assigneeRules = [
      { kind: 'deptLeader', from: 'formField', fieldId: L4_FIELD.level },
    ];
    disableField(snapshot, L4_FIELD.level);
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.dept,
      message:
        '部门负责人审批的办理人引用了检修等级，该字段已不可用，请重新选择',
    });
  });

  it('抄送节点的办理人规则同样校验字段引用', () => {
    const snapshot = formalSnapshot('L4');
    const cc = snapshot.workflow.nodes.find((node) => node.id === L4_NODE.cc);
    if (!cc || cc.kind !== 'cc') {
      throw new Error('抄送节点不存在');
    }
    cc.recipients = [{ kind: 'formField', fieldId: L4_FIELD.content }];
    disableField(snapshot, L4_FIELD.content);
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.cc,
      message: '通知安环部的办理人引用了检修内容，该字段已不可用，请重新选择',
    });
  });

  it('不涉及审批时不做字段引用校验', () => {
    const snapshot = formalSnapshot('L4');
    snapshot.menu.involveApproval = false;
    disableField(snapshot, L4_FIELD.level);
    expect(
      workflowIssues(validateForPublish(validationInput(snapshot))),
    ).toEqual([]);
  });
});

describe('发布校验与裁剪：待删除字段（P03 第 2 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('非默认出线条件只引用待删除字段：拦截并提示调整条件', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.form.fields[L4_FIELD.level].pendingDelete = true;
    });
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L4',
        baseDraftRev: getLedger('L4').draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'workflow',
      target: L4_EDGE.conditionMajor,
      message: '是否重大检修的分支条件引用了待删除字段，请调整条件',
    });
  });

  it('条件同时含待删除与停用字段：只报字段不可用，不误报条件为空', () => {
    const snapshot = formalSnapshot('L4');
    snapshot.form.fields[L4_FIELD.level].pendingDelete = true;
    disableField(snapshot, L4_FIELD.content);
    const edge = snapshot.workflow.edges.find(
      (item) => item.id === L4_EDGE.conditionMajor,
    );
    if (!edge?.condition) {
      throw new Error('缺少重大检修分支条件');
    }
    edge.condition.rules.push({
      ref: { kind: 'field', fieldId: L4_FIELD.content },
      op: 'eq',
      value: '紧急',
    });
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues).toContainEqual({
      tab: 'workflow',
      target: L4_EDGE.conditionMajor,
      message:
        '是否重大检修的分支条件引用了检修内容，该字段已不可用，请重新选择',
    });
    expect(
      issues.some(
        (issue) =>
          issue.message ===
          '是否重大检修的分支条件引用了待删除字段，请调整条件',
      ),
    ).toBe(false);
  });

  it('办理人规则只剩引用待删除字段的一条：拦截提示未配置办理人', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.form.fields[L4_FIELD.content].pendingDelete = true;
      approvalNode(snapshot, L4_NODE.equip).assigneeRules = [
        { kind: 'formField', fieldId: L4_FIELD.content },
      ];
    });
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L4',
        baseDraftRev: getLedger('L4').draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'workflow',
      target: L4_NODE.equip,
      message: '设备部审批未配置办理人',
    });
  });

  it('字段权限引用待删除字段不拦截：发布成功后 V 快照已移除该权限', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.form.fields[L4_FIELD.remark].pendingDelete = true;
    });
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: getLedger('L4').draftRev,
      note: '删除审批说明',
    });
    expect(published.version).toBe(2);
    expect(published.snapshot.form.fields[L4_FIELD.remark]).toBeUndefined();
    for (const nodeId of [L4_NODE.dept, L4_NODE.equip]) {
      const node = approvalNode(published.snapshot, nodeId);
      expect(
        node.fieldPermissions.some(
          (permission) =>
            permission.ref.kind === 'field' &&
            permission.ref.fieldId === L4_FIELD.remark,
        ),
      ).toBe(false);
    }
  });

  it('办理人规则引用待删除字段但还有其它规则：发布成功且该规则被移除', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.form.fields[L4_FIELD.content].pendingDelete = true;
      approvalNode(snapshot, L4_NODE.equip).assigneeRules = [
        { kind: 'users', userIds: ['u-lisi'] },
        { kind: 'formField', fieldId: L4_FIELD.content },
      ];
    });
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: getLedger('L4').draftRev,
      note: '删除检修内容',
    });
    expect(published.version).toBe(2);
    const equip = approvalNode(published.snapshot, L4_NODE.equip);
    expect(equip.assigneeRules).toEqual([
      { kind: 'users', userIds: ['u-lisi'] },
    ]);
    expect(published.snapshot.form.fields[L4_FIELD.content]).toBeUndefined();
  });

  it('出线条件还有其它有效行：发布成功且待删除字段的条件行被移除', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.form.fields[L4_FIELD.content].pendingDelete = true;
      const edge = snapshot.workflow.edges.find(
        (item) => item.id === L4_EDGE.conditionMajor,
      );
      if (!edge?.condition) {
        throw new Error('缺少重大检修分支条件');
      }
      edge.condition = {
        match: 'all',
        rules: [
          ...edge.condition.rules,
          {
            ref: { kind: 'field', fieldId: L4_FIELD.content },
            op: 'eq',
            value: '紧急',
          },
        ],
      };
    });
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: getLedger('L4').draftRev,
      note: '',
    });
    expect(published.version).toBe(2);
    const edge = published.snapshot.workflow.edges.find(
      (item) => item.id === L4_EDGE.conditionMajor,
    );
    expect(edge?.condition?.rules).toHaveLength(1);
    expect(edge?.condition?.rules[0].ref).toEqual({
      kind: 'field',
      fieldId: L4_FIELD.level,
    });
  });
});

describe('按钮注册（P03 第 4 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  async function saveL1(
    mutate: (snapshot: ConfigSnapshot) => void,
  ): Promise<number> {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(data.snapshot);
    mutate(snapshot);
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    return saved.ledger.draftRev;
  }

  function buttonOf(permKey: string) {
    return getState().platform.menus.find((item) => item.permKey === permKey);
  }

  it('首次启用流程并发布：两端注册三个按钮并自动授权；关闭流程停用；再开启复用 id', async () => {
    // 开启审批并发布。
    let draftRev = await saveL1((snapshot) => {
      snapshot.menu.involveApproval = true;
      snapshot.workflow = simpleWorkflow(snapshot.form);
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '启用审批流程',
    });

    const ids: Record<string, string> = {};
    const rolesWithAuto = getState()
      .platform.roles.filter((role) => role.autoGrantNewLedgers)
      .map((role) => role.id);
    expect(rolesWithAuto.length).toBeGreaterThan(0);
    for (const [terminal, prefix] of [
      ['web', 'ledger:LDG0001'],
      ['app', 'ledger:LDG0001:app'],
    ] as const) {
      for (const [op, label] of [
        ['submit', '提交'],
        ['approve', '审批'],
        ['approvalRecord', '审批记录'],
      ] as const) {
        const permKey = `${prefix}:${op}`;
        const button = buttonOf(permKey);
        expect(button).toMatchObject({
          terminal,
          kind: 'button',
          status: 'normal',
          name: `巡检点台账-${label}`,
          permKey,
        });
        if (!button) {
          throw new Error(`缺少按钮 ${permKey}`);
        }
        ids[permKey] = button.id;
        expect(getLedger('L1').registeredButtons[terminal]?.[op]).toBe(permKey);
        for (const roleId of rolesWithAuto) {
          const role = getState().platform.roles.find(
            (item) => item.id === roleId,
          );
          expect(role?.buttonPermKeys).toContain(permKey);
        }
      }
    }

    // 关闭审批再发布：三个按钮停用，id 与注册记录保留。
    const rolesBeforeDisable = deepClone(getState().platform.roles);
    draftRev = await saveL1((snapshot) => {
      snapshot.menu.involveApproval = false;
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '关闭审批流程',
    });
    for (const permKey of Object.keys(ids)) {
      const button = buttonOf(permKey);
      expect(button?.status).toBe('disabled');
      expect(button?.id).toBe(ids[permKey]);
    }
    expect(getState().platform.roles).toEqual(rolesBeforeDisable);

    // 再次开启：复用原按钮 id，不重复创建，也不重新授权，节点和连线保留。
    draftRev = await saveL1((snapshot) => {
      snapshot.menu.involveApproval = true;
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '重新启用审批流程',
    });
    for (const permKey of Object.keys(ids)) {
      const matches = getState().platform.menus.filter(
        (item) => item.permKey === permKey,
      );
      expect(matches).toHaveLength(1);
      expect(matches[0].id).toBe(ids[permKey]);
      expect(matches[0].status).toBe('normal');
    }
    expect(getState().platform.roles).toEqual(rolesBeforeDisable);
  });

  it('首发不涉及审批：不注册流程三个按钮', async () => {
    const snapshot = formalSnapshot('L1');
    expect(snapshot.menu.involveApproval).toBe(false);
    const ledgers = getLedger('L1');
    expect(ledgers.registeredButtons.web?.submit).toBeUndefined();
    expect(buttonOf('ledger:LDG0001:submit')).toBeUndefined();
  });
});

describe('改版不改运行中的流程数据（P03 第 5 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('有审批中实例时发布新版：实例、任务、审批记录完全不变', async () => {
    const before = {
      instances: deepClone(getState().workflowInstances),
      tasks: deepClone(getState().workflowTasks),
      actions: deepClone(getState().workflowActions),
    };
    expect(before.instances.length).toBeGreaterThan(0);
    expect(before.tasks.some((task) => task.status === 'pending')).toBe(true);

    stageDraft('L4', (snapshot) => {
      const end = snapshot.workflow.nodes.find(
        (node) => node.id === L4_NODE.end,
      );
      if (!end) {
        throw new Error('缺少结束节点');
      }
      end.name = '审批完成';
      const equip = approvalNode(snapshot, L4_NODE.equip);
      equip.mode = 'all';
    });
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: getLedger('L4').draftRev,
      note: '流程改版',
    });
    expect(published.version).toBe(2);
    expect(
      published.snapshot.workflow.nodes.find((node) => node.id === L4_NODE.end)
        ?.name,
    ).toBe('审批完成');

    expect(getState().workflowInstances).toEqual(before.instances);
    expect(getState().workflowTasks).toEqual(before.tasks);
    expect(getState().workflowActions).toEqual(before.actions);
  });
});

describe('发布确认框：流程变更提示与流程影响（P03 第 3 节）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('首发不涉及审批：无变更提示；首发涉及审批：提示变更', async () => {
    const l2Before = await ledgerService.preparePublish('L2');
    expect(l2Before.workflowChanged).toBe(false);

    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L2',
    });
    const snapshot = deepClone(data.snapshot);
    snapshot.menu.involveApproval = true;
    snapshot.workflow = simpleWorkflow(snapshot.form);
    await ledgerService.saveDraft({
      ledgerId: 'L2',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    const l2Enabled = await ledgerService.preparePublish('L2');
    expect(l2Enabled.workflowChanged).toBe(true);
  });

  it('已有正式版：流程未变不提示，流程变化（含关闭）提示', async () => {
    // L1 正式版不涉及审批：草稿保持原样。
    stageDraft('L1', (snapshot) => {
      snapshot.list.pageSize = 20;
    });
    const unchanged = await ledgerService.preparePublish('L1');
    expect(unchanged.workflowChanged).toBe(false);

    // 开启审批：变化。
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const enabledSnapshot = deepClone(data.snapshot);
    enabledSnapshot.menu.involveApproval = true;
    enabledSnapshot.workflow = simpleWorkflow(enabledSnapshot.form);
    await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot: enabledSnapshot,
      baseDraftRev: data.draftRev,
    });
    const enabled = await ledgerService.preparePublish('L1');
    expect(enabled.workflowChanged).toBe(true);

    // L4 正式版涉及审批：仅改节点名称时提示；仅改草稿其它配置时不提示。
    stageDraft('L4', (snapshot) => {
      snapshot.list.pageSize = 20;
    });
    const l4Unchanged = await ledgerService.preparePublish('L4');
    expect(l4Unchanged.workflowChanged).toBe(false);

    stageDraft('L4', (snapshot) => {
      const end = snapshot.workflow.nodes.find(
        (node) => node.id === L4_NODE.end,
      );
      if (end) {
        end.name = '最后一关';
      }
    });
    const l4Changed = await ledgerService.preparePublish('L4');
    expect(l4Changed.workflowChanged).toBe(true);

    // 「是 → 否」改变审批行为，算流程变更；前后都不涉及审批时编辑流程不算变更。
    const published = formalSnapshot('L4');
    const closed = deepClone(published);
    closed.menu.involveApproval = false;
    expect(workflowChanged(published, closed)).toBe(true);
    expect(workflowChanged(published, published)).toBe(false);

    const bothOff = deepClone(published);
    bothOff.menu.involveApproval = false;
    const editedOff = deepClone(bothOff);
    editedOff.workflow.nodes[0].name = '开始改名';
    expect(workflowChanged(bothOff, editedOff)).toBe(false);
  });

  it('buildPublishPreview 直接使用契约上的 workflowChanged', () => {
    const ledger: LedgerFunction = {
      ...deepClone(getLedger('L1')),
      draft: deepClone(formalSnapshot('L1')),
    };
    expect(buildPublishPreview(ledger).workflowChanged).toBe(false);
  });

  it('待删除字段被流程引用时影响列表含「流程」', () => {
    const snapshot = formalSnapshot('L4');
    expect(pendingDeleteImpacts(snapshot, L4_FIELD.level)).toContain('流程');
    expect(pendingDeleteImpacts(snapshot, L4_FIELD.remark)).toContain('流程');
  });
});

describe('流程发布校验：已启用流程的 L4 正式版无问题', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('L4 正式版作为草稿重新校验：workflow 页签无问题', () => {
    const issues = workflowIssues(
      validateForPublish(validationInput(formalSnapshot('L4'))),
    );
    expect(issues).toEqual([]);
  });
});
