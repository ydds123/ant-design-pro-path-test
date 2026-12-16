import { createSeedState } from '../../seed';
import type { ConfigSnapshot, WorkflowConfig } from '../../types';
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

describe('validateWorkflowGraph 节点名称必填（FX7 验收 7）', () => {
  it('开始、审批、条件、抄送、结束节点名称为空时都报问题，target 为节点 id', () => {
    const { snapshot, platform } = seedParts();
    expect(
      validateWorkflowGraph(snapshot.workflow, snapshot.form, platform),
    ).toEqual([]);

    const seenKinds = new Set<string>();
    for (const node of snapshot.workflow.nodes) {
      const config = JSON.parse(
        JSON.stringify(snapshot.workflow),
      ) as WorkflowConfig;
      const target = config.nodes.find((item) => item.id === node.id);
      if (!target) {
        throw new Error(`缺少节点 ${node.id}`);
      }
      target.name = ' ';
      const issues = validateWorkflowGraph(config, snapshot.form, platform);
      expect(
        issues.some(
          (issue) =>
            issue.tab === 'workflow' &&
            issue.target === node.id &&
            issue.message.includes('名称'),
        ),
      ).toBe(true);
      seenKinds.add(node.kind);
    }
    expect(seenKinds).toEqual(
      new Set(['start', 'approval', 'condition', 'cc', 'end']),
    );
  });
});
