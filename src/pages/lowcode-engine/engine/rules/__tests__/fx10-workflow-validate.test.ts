import { createSeedState } from '../../seed';
import type {
  ApprovalNode,
  ConfigSnapshot,
  FormConfig,
  NodeOperation,
  WorkflowConfig,
  WorkflowEdge,
} from '../../types';
import {
  validateWorkflowGraph,
  type WorkflowPlatform,
} from '../workflowValidate';

function seedParts(): {
  snapshot: ConfigSnapshot;
  platform: WorkflowPlatform;
} {
  const seed = createSeedState();
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return {
    snapshot,
    platform: {
      depts: seed.platform.depts,
      users: seed.platform.users,
      posts: seed.platform.posts,
      roles: seed.platform.roles,
      optionSources: seed.platform.optionSources,
    },
  };
}

const { snapshot, platform } = seedParts();

function approvalOf(config: WorkflowConfig, id: string): ApprovalNode {
  const node = config.nodes.find((item) => item.id === id);
  if (!node || node.kind !== 'approval') {
    throw new Error(`缺少审批节点 ${id}`);
  }
  return node;
}

function validate(mutate: (config: WorkflowConfig, form: FormConfig) => void) {
  const config = JSON.parse(
    JSON.stringify(snapshot.workflow),
  ) as WorkflowConfig;
  const form = JSON.parse(JSON.stringify(snapshot.form)) as FormConfig;
  mutate(config, form);
  return validateWorkflowGraph(config, form, platform);
}

function operation(
  key: NodeOperation['key'],
  effectAfterNodeId: string | null = null,
): NodeOperation {
  return {
    key,
    label: key === 'approve' ? '审批' : key === 'draft' ? '暂存' : '操作',
    category: key === 'approve' || key === 'draft' ? 'primary' : 'other',
    effectAfterNodeId,
  };
}

function newApprovalNode(id: string, name: string): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [operation('approve'), operation('draft')],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: ['u-lisi'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: false,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
    },
    mode: 'any',
    ratio: null,
  };
}

function edge(sourceId: string, targetId: string): WorkflowEdge {
  return {
    id: `edge-${sourceId}-${targetId}`,
    sourceId,
    targetId,
    condition: null,
    isDefault: false,
  };
}

const EMPTY_SPEC = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

/** FX14 种子默认带「终止审批」生效目标；覆盖生效目标的校验用例先移除它恢复基线。 */
function clearSeedTerminateEffect(config: WorkflowConfig): void {
  config.nodes = config.nodes.filter(
    (node) => node.id !== 'wf-l4-terminate-approval',
  );
  config.edges = config.edges.filter(
    (edge) =>
      edge.sourceId !== 'wf-l4-terminate-approval' &&
      edge.targetId !== 'wf-l4-terminate-approval',
  );
  const dept = approvalOf(config, 'wf-l4-dept');
  dept.operations = dept.operations.map((item) =>
    item.key === 'terminate'
      ? { ...item, label: '终止', effectAfterNodeId: null }
      : item,
  );
}

describe('发布校验：节点操作与签字（契约 v2.3）', () => {
  it('种子 L4 零问题', () => {
    expect(
      validateWorkflowGraph(snapshot.workflow, snapshot.form, platform),
    ).toEqual([]);
  });

  it('没有「审批」操作', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.filter(
        (item) => item.key !== 'approve',
      );
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」没有「审批」操作，流程无法继续',
    );
  });

  it('主要操作超过 2 个', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'back' ? { ...item, category: 'primary' } : item,
      );
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」最多只能有 2 个主要操作',
    );
  });

  it('按钮文案为空或超过 6 个字', () => {
    const empty = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'approve' ? { ...item, label: ' ' } : item,
      );
    });
    expect(empty.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」的「审批」按钮文案需为 1–6 个字',
    );
    const tooLong = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate' ? { ...item, label: '一二三四五六七' } : item,
      );
    });
    expect(tooLong.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」的「终止」按钮文案需为 1–6 个字',
    );
  });

  it('审批后生效只能设在转办/终止且目标必须是下一级节点', () => {
    const unsupported = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'approve'
          ? { ...item, effectAfterNodeId: 'wf-l4-cond' }
          : item,
      );
    });
    expect(unsupported.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」的「审批」审批后生效只能选择当前节点的下一级节点',
    );

    const notNextLevel = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate'
          ? { ...item, effectAfterNodeId: 'wf-l4-equip' }
          : item,
      );
    });
    expect(notNextLevel.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」的「终止」审批后生效只能选择当前节点的下一级节点',
    );
  });

  it('生效目标是条件节点时，其出线必须都指向审批节点', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate'
          ? { ...item, effectAfterNodeId: 'wf-l4-cond' }
          : item,
      );
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '节点「部门负责人审批」的「终止」审批后生效目标「是否重大检修」的分支必须都指向审批节点',
    );
  });

  it('条件节点作为生效目标且分支都指向审批节点时不报分支问题', () => {
    const issues = validate((config) => {
      clearSeedTerminateEffect(config);
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate'
          ? { ...item, effectAfterNodeId: 'wf-l4-cond' }
          : item,
      );
      // 默认出线从结束节点改到审批节点，两条分支均指向审批节点
      const defaultEdge = config.edges.find(
        (item) => item.id === 'wfe-l4-condition-default',
      );
      if (!defaultEdge) {
        throw new Error('缺少条件默认出线');
      }
      defaultEdge.targetId = 'wf-l4-equip';
    });
    expect(
      issues.some((issue) => issue.message.includes('分支必须都指向审批节点')),
    ).toBe(false);
    // 去掉指向条件节点的唯一出线后仍报需求原文异常
    expect(issues.map((issue) => issue.message)).toContain(
      '流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点',
    );
  });

  it('去掉生效目标后没有正常出线时报需求原文异常', () => {
    const issues = validate((config) => {
      clearSeedTerminateEffect(config);
      config.nodes.push(newApprovalNode('wf-l4-term', '终止审批'));
      config.edges = config.edges.filter(
        (item) =>
          !(item.sourceId === 'wf-l4-dept' && item.targetId === 'wf-l4-cond'),
      );
      config.edges.push(edge('wf-l4-dept', 'wf-l4-term'));
      config.edges.push(edge('wf-l4-term', 'wf-l4-cond'));
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate'
          ? { ...item, effectAfterNodeId: 'wf-l4-term' }
          : item,
      );
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '流程配置异常，当前节点的下一级节点中至少有一个不能被配置成审批后生效节点',
    );
  });

  it('只作为生效目标的审批节点可以没有出线', () => {
    const issues = validate((config) => {
      clearSeedTerminateEffect(config);
      config.nodes.push(newApprovalNode('wf-l4-term', '终止审批'));
      config.edges.push(edge('wf-l4-dept', 'wf-l4-term'));
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'terminate'
          ? { ...item, effectAfterNodeId: 'wf-l4-term' }
          : item,
      );
    });
    expect(issues).toEqual([]);
  });

  it('审批人员四个维度都没有数据', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-equip');
      node.assignee = {
        users: { ...EMPTY_SPEC.users },
        depts: { ...EMPTY_SPEC.depts },
        posts: { ...EMPTY_SPEC.posts },
        roles: { ...EMPTY_SPEC.roles },
      };
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '节点「设备部审批」请配置审批人员',
    );
  });

  it('需要签字、指定签字但四个维度都没有数据', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-equip');
      node.sign = {
        required: true,
        scope: 'designated',
        signers: {
          users: { ...EMPTY_SPEC.users },
          depts: { ...EMPTY_SPEC.depts },
          posts: { ...EMPTY_SPEC.posts },
          roles: { ...EMPTY_SPEC.roles },
        },
        multiple: false,
      };
    });
    expect(issues.map((issue) => issue.message)).toContain(
      '节点「设备部审批」为需要签字的节点，请指定签字人员',
    );
  });

  it('节点操作问题定位到对应审批节点', () => {
    const issues = validate((config) => {
      const node = approvalOf(config, 'wf-l4-dept');
      node.operations = node.operations.map((item) =>
        item.key === 'approve' ? { ...item, label: '' } : item,
      );
    });
    const issue = issues.find((item) => item.message.includes('按钮文案'));
    expect(issue?.tab).toBe('workflow');
    expect(issue?.target).toBe('wf-l4-dept');
  });
});
