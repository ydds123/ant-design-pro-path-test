import { estimateApprovers } from '../../../engine/rules/workflowAssignees';
import { createSeedState } from '../../../engine/seed';
import type {
  ApprovalNode,
  AssigneeSpec,
  ConfigSnapshot,
  NodeFieldPermission,
  OptionSource,
} from '../../../engine/types';
import {
  buildPermissionTree,
  formatApproverEstimate,
  isFieldRequiredLockedByWorkflow,
  switchStatusSource,
  togglePermissionsForFields,
} from '../ops';

const seed = createSeedState();
const l4 = seed.ledgers.find((item) => item.id === 'L4');
const snapshot = l4?.versions[0]?.snapshot as ConfigSnapshot | undefined;
if (!snapshot) {
  throw new Error('种子缺少 L4');
}
const form = snapshot.form;
const workflow = snapshot.workflow;
const formFieldId = 'fld-l4-device';
const categoryFieldId = 'fld-l4-level';

function permissionOf(
  perms: NodeFieldPermission[],
  fieldId: string,
): NodeFieldPermission | undefined {
  return perms.find(
    (perm) => perm.ref.kind === 'field' && perm.ref.fieldId === fieldId,
  );
}

describe('表单内容弹窗联动规则（Q02 验收 8.1.2）', () => {
  it('字段树按分组 / 字段两级展示，分组行汇总下属字段', () => {
    const tree = buildPermissionTree(form, [], null);
    const group = tree.find((node) => node.kind === 'group');
    expect(group).toBeDefined();
    expect(group?.children?.length ?? 0).toBeGreaterThan(0);
    expect(group?.children?.some((row) => row.field?.id === formFieldId)).toBe(
      true,
    );
  });

  it('勾必填同时勾显示和编辑；取消显示同时取消编辑和必填；取消编辑取消必填', () => {
    let perms: NodeFieldPermission[] = [];
    perms = togglePermissionsForFields(
      form,
      perms,
      [formFieldId],
      'required',
      true,
      null,
    );
    let perm = permissionOf(perms, formFieldId);
    expect(perm).toMatchObject({
      visible: true,
      editable: true,
      required: true,
    });

    perms = togglePermissionsForFields(
      form,
      perms,
      [formFieldId],
      'visible',
      false,
      null,
    );
    perm = permissionOf(perms, formFieldId);
    expect(perm).toMatchObject({
      visible: false,
      editable: false,
      required: false,
    });

    perms = togglePermissionsForFields(
      form,
      perms,
      [formFieldId],
      'editable',
      true,
      null,
    );
    perm = permissionOf(perms, formFieldId);
    expect(perm).toMatchObject({
      visible: true,
      editable: true,
      required: false,
    });

    perms = togglePermissionsForFields(
      form,
      perms,
      [formFieldId],
      'required',
      true,
      null,
    );
    perms = togglePermissionsForFields(
      form,
      perms,
      [formFieldId],
      'editable',
      false,
      null,
    );
    perm = permissionOf(perms, formFieldId);
    expect(perm).toMatchObject({
      visible: true,
      editable: false,
      required: false,
    });
  });

  it('分类来源字段的显示、必填锁定为勾选，不能取消', () => {
    const tree = buildPermissionTree(form, [], categoryFieldId);
    const group = tree.find((node) => node.kind === 'group');
    const categoryNode = group?.children?.find(
      (node) => node.field?.id === categoryFieldId,
    );
    expect(categoryNode?.categoryLocked).toBe(true);
    expect(categoryNode?.visible).toBe(true);
    expect(categoryNode?.required).toBe(true);

    let perms: NodeFieldPermission[] = [];
    perms = togglePermissionsForFields(
      form,
      perms,
      [categoryFieldId],
      'visible',
      false,
      categoryFieldId,
    );
    perms = togglePermissionsForFields(
      form,
      perms,
      [categoryFieldId],
      'required',
      false,
      categoryFieldId,
    );
    const perm = permissionOf(perms, categoryFieldId);
    expect(perm).toMatchObject({ visible: true, required: true });

    // 取消分组显示也不能把分类来源字段的显示 / 必填取消
    const childIds =
      group?.children
        ?.map((node) => node.field?.id)
        .filter((id): id is string => Boolean(id)) ?? [];
    const afterGroupVisibleOff = togglePermissionsForFields(
      form,
      perms,
      childIds,
      'visible',
      false,
      categoryFieldId,
    );
    expect(permissionOf(afterGroupVisibleOff, categoryFieldId)).toMatchObject({
      visible: true,
      required: true,
    });
  });
});

describe('更换状态字典（Q02 验收 8.1.3）', () => {
  it('不在新字典里的节点状态与动作状态被清空，新字典里存在的保留', () => {
    const defaultDict = seed.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    ) as OptionSource | undefined;
    if (!defaultDict) {
      throw new Error('缺少默认状态字典');
    }
    const limitedDict: OptionSource = {
      ...defaultDict,
      id: 'os-wf-limited',
      name: '精简状态',
      items: defaultDict.items.filter((item) =>
        ['oi-wf-draft', 'oi-wf-processing', 'oi-wf-withdrawn'].includes(
          item.id,
        ),
      ),
    };
    const result = switchStatusSource(workflow, limitedDict.id, limitedDict);
    expect(result.workflow.statusSourceId).toBe('os-wf-limited');
    const byId = new Map(result.workflow.nodes.map((node) => [node.id, node]));
    const startNode = byId.get('wf-l4-start');
    expect(startNode?.kind).toBe('start');
    if (startNode?.kind === 'start') {
      expect(startNode.statusOptionId).toBe('oi-wf-draft');
    }
    const dept = byId.get('wf-l4-dept');
    expect(dept?.kind).toBe('approval');
    if (dept?.kind === 'approval') {
      expect(dept.statusOptionId).toBeNull();
    }
    const equip = byId.get('wf-l4-equip');
    if (equip?.kind === 'approval') {
      expect(equip.statusOptionId).toBe('oi-wf-processing');
    }
    const endApproved = byId.get('wf-l4-end');
    if (endApproved?.kind === 'end') {
      expect(endApproved.statusOptionId).toBeNull();
    }
    // 已撤回在精简字典里 → 保留；已驳回 / 已终止不在 → 清空
    expect(result.workflow.actionStatus).toEqual({
      back: null,
      withdraw: 'oi-wf-withdrawn',
      terminate: null,
    });
    expect(result.clearedActions).toEqual(['back', 'terminate']);
    expect(result.clearedNodeNames).toContain('部门负责人审批');
    expect(result.clearedCount).toBe(
      result.clearedNodeNames.length + result.clearedActions.length,
    );
  });

  it('换回包含全部状态的字典时不清空任何状态', () => {
    const defaultDict = seed.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    );
    if (!defaultDict) {
      throw new Error('缺少默认状态字典');
    }
    const result = switchStatusSource(workflow, defaultDict.id, defaultDict);
    expect(result.clearedCount).toBe(0);
    expect(result.workflow.nodes).toEqual(workflow.nodes);
    expect(result.workflow.actionStatus).toEqual(workflow.actionStatus);
  });
});

describe('预估通过人数三种显示（Q02 验收 8.1.4）', () => {
  const directory = {
    users: seed.platform.users,
    posts: seed.platform.posts,
    depts: seed.platform.depts,
    roles: seed.platform.roles,
  };
  const emptySpec: AssigneeSpec = {
    users: { source: 'none' },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };

  function approvalNode(overrides: Partial<ApprovalNode>): ApprovalNode {
    return {
      id: 'n1',
      kind: 'approval',
      name: '审批节点',
      position: { x: 0, y: 0 },
      defaultComment: '',
      statusOptionId: null,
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
      mode: 'ratio',
      ratio: 60,
      ...overrides,
    };
  }

  it('只有指定类维度：按 ceil(比例 × 交集人数) 显示「N人」', () => {
    // 种子中 d-equip 部门 ∩ 设备主管岗位的交集人数
    const node = approvalNode({
      assignee: {
        users: { source: 'none' },
        depts: { source: 'fixed', ids: ['d-equip'] },
        posts: { source: 'fixed', ids: ['post-equip-manager'] },
        roles: { source: 'none' },
      },
    });
    const estimate = estimateApprovers(node, directory);
    expect(estimate.kind).toBe('count');
    if (estimate.kind === 'count') {
      expect(formatApproverEstimate(estimate)).toBe(`${estimate.count}人`);
    }
    expect(formatApproverEstimate({ kind: 'count', count: 16 })).toBe('16人');
  });

  it('含引用表单字段：显示「提交后确定」', () => {
    const node = approvalNode({
      assignee: {
        ...emptySpec,
        depts: { source: 'formField', fieldIds: ['fld-l4-create-dept'] },
      },
    });
    const estimate = estimateApprovers(node, directory);
    expect(estimate).toEqual({ kind: 'afterSubmit' });
    expect(formatApproverEstimate(estimate)).toBe('提交后确定');
  });

  it('交集为空或未配置维度：显示「所有人可办理，按任意一人处理」', () => {
    const unconfigured = approvalNode({ assignee: emptySpec });
    const emptyIntersection = approvalNode({
      assignee: {
        ...emptySpec,
        depts: { source: 'fixed', ids: ['d-equip'] },
        posts: { source: 'fixed', ids: ['post-safety-manager'] },
      },
    });
    for (const node of [unconfigured, emptyIntersection]) {
      const estimate = estimateApprovers(node, directory);
      expect(estimate).toEqual({ kind: 'openToAll' });
      expect(formatApproverEstimate(estimate)).toBe(
        '所有人可办理，按任意一人处理',
      );
    }
  });
});

describe('表单设计器必填置灰判定（Q02 验收 8.1.5）', () => {
  it('涉及审批时锁定，不涉及审批时可用', () => {
    expect(
      isFieldRequiredLockedByWorkflow({
        menu: { ...snapshot.menu, involveApproval: true },
      }),
    ).toBe(true);
    const config: Pick<ConfigSnapshot, 'menu'> = {
      menu: { ...snapshot.menu, involveApproval: false },
    };
    expect(isFieldRequiredLockedByWorkflow(config)).toBe(false);
  });

  it('种子不涉及审批台账的判定为 false', () => {
    const l1 = seed.ledgers.find((item) => item.id === 'L1');
    const l1Snapshot = l1?.versions[0]?.snapshot;
    if (!l1Snapshot) {
      throw new Error('种子缺少 L1');
    }
    expect(isFieldRequiredLockedByWorkflow(l1Snapshot)).toBe(false);
  });
});
