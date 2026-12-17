import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BPMN_TYPE_BY_KIND,
  shapeSizeForType,
} from '../../../shared/workflow/canvas/convert';
import { deepClone } from '../../clone';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import type {
  ApprovalNode,
  DemoState,
  WorkflowConfig,
  WorkflowNode,
} from '../../types';
import {
  allNodesUnpositioned,
  autoLayoutWorkflow,
  EFFECT_TARGET_GAP,
} from '../workflowLayout';

const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

function l4Workflow(): WorkflowConfig {
  const seed = createSeedState();
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return snapshot.workflow;
}

function l4WithEffectTarget(): WorkflowConfig {
  const workflow = deepClone(l4Workflow());
  const source = workflow.nodes.find(
    (node): node is ApprovalNode =>
      node.id === 'wf-l4-dept' && node.kind === 'approval',
  );
  if (!source) {
    throw new Error('L4 缺少部门负责人审批');
  }
  const targetId = 'wf-l4-terminate-approval';
  source.operations = source.operations.map((operation) =>
    operation.key === 'terminate'
      ? { ...operation, label: '申请终止', effectAfterNodeId: targetId }
      : operation,
  );
  const terminateNode: ApprovalNode = {
    ...deepClone(source),
    id: targetId,
    name: '终止审批',
    position: { x: 0, y: 0 },
    operations: source.operations.map((operation) => ({
      ...operation,
      effectAfterNodeId: null,
    })),
  };
  workflow.nodes.push(terminateNode);
  workflow.edges.push({
    id: 'wfe-l4-dept-terminate-approval',
    sourceId: source.id,
    targetId,
    condition: null,
    isDefault: false,
  });
  return workflow;
}

function hazardWorkflow(): WorkflowConfig {
  const fixture = JSON.parse(
    readFileSync(HAZARD_FIXTURE_PATH, 'utf-8'),
  ) as DemoState;
  const migrated = migrateState(deepClone(fixture));
  if (!migrated) {
    throw new Error('hazard-verify.json 迁移失败');
  }
  const snapshot = migrated.state.ledgers.find(
    (ledger) => ledger.id === 'ledger-1',
  )?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('hazard-verify.json 缺少隐患治理流程');
  }
  return snapshot.workflow;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function nodeRect(node: WorkflowNode): Rect {
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  return {
    x: node.position.x,
    y: node.position.y,
    width: size.width,
    height: size.height,
  };
}

function overlapCount(config: WorkflowConfig): number {
  let count = 0;
  for (let first = 0; first < config.nodes.length; first += 1) {
    for (let second = first + 1; second < config.nodes.length; second += 1) {
      const a = nodeRect(config.nodes[first]);
      const b = nodeRect(config.nodes[second]);
      const left = Math.max(a.x, b.x);
      const right = Math.min(a.x + a.width, b.x + b.width);
      const top = Math.max(a.y, b.y);
      const bottom = Math.min(a.y + a.height, b.y + b.height);
      if (right - left > 0 && bottom - top > 0) {
        count += 1;
      }
    }
  }
  return count;
}

function expectOrthogonalWaypoints(config: WorkflowConfig): void {
  for (const edge of config.edges) {
    expect(edge.waypoints?.length ?? 0).toBeGreaterThanOrEqual(2);
    const points = edge.waypoints ?? [];
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      expect(previous.x === current.x || previous.y === current.y).toBe(true);
    }
  }
}

describe('autoLayoutWorkflow（一键整理）', () => {
  it('L4 流程整理后没有节点重叠，拐点都是正交的', async () => {
    const config = l4WithEffectTarget();
    const result = await autoLayoutWorkflow(config);
    expect(result.nodes).toHaveLength(config.nodes.length);
    expect(result.edges).toHaveLength(config.edges.length);
    expect(overlapCount(result)).toBe(0);
    expectOrthogonalWaypoints(result);
  });

  it('隐患治理（hazard-verify.json）整理后没有节点重叠，拐点都是正交的', async () => {
    const config = hazardWorkflow();
    const result = await autoLayoutWorkflow(config);
    expect(result.nodes).toHaveLength(config.nodes.length);
    expect(result.edges).toHaveLength(config.edges.length);
    expect(overlapCount(result)).toBe(0);
    expectOrthogonalWaypoints(result);
  });

  it('审批后生效目标放在发起节点正下方 120px，连线从发起节点底部垂直向下', async () => {
    const result = await autoLayoutWorkflow(l4WithEffectTarget());
    const source = result.nodes.find((node) => node.id === 'wf-l4-dept');
    const target = result.nodes.find(
      (node) => node.id === 'wf-l4-terminate-approval',
    );
    if (!source || !target) {
      throw new Error('缺少部门负责人审批或终止审批');
    }
    const sourceSize = shapeSizeForType(BPMN_TYPE_BY_KIND[source.kind]);
    const targetSize = shapeSizeForType(BPMN_TYPE_BY_KIND[target.kind]);
    expect(target.position.y).toBe(
      source.position.y + sourceSize.height + EFFECT_TARGET_GAP,
    );
    expect(target.position.x + targetSize.width / 2).toBeCloseTo(
      source.position.x + sourceSize.width / 2,
      5,
    );
    const edge = result.edges.find(
      (item) => item.targetId === 'wf-l4-terminate-approval',
    );
    expect(edge?.waypoints).toHaveLength(2);
    const centerX = source.position.x + sourceSize.width / 2;
    expect(edge?.waypoints?.[0]).toEqual({
      x: centerX,
      y: source.position.y + sourceSize.height,
    });
    expect(edge?.waypoints?.[1]).toEqual({
      x: centerX,
      y: target.position.y,
    });
  });

  it('整理两次，结果相同（且不修改入参）', async () => {
    const config = l4WithEffectTarget();
    const original = JSON.stringify(config);
    const first = await autoLayoutWorkflow(config);
    const second = await autoLayoutWorkflow(first);
    const baseline = await autoLayoutWorkflow(config);
    expect(second).toEqual(first);
    expect(first).toEqual(baseline);
    expect(JSON.stringify(config)).toBe(original);
  });
});

describe('allNodesUnpositioned', () => {
  it('所有节点都在 (0, 0) 时为真；任一节点有坐标时为假', () => {
    const workflow = l4Workflow();
    const zeroed: WorkflowConfig = {
      ...workflow,
      nodes: workflow.nodes.map((node) => ({
        ...node,
        position: { x: 0, y: 0 },
      })),
    };
    expect(allNodesUnpositioned(zeroed)).toBe(true);
    expect(allNodesUnpositioned(workflow)).toBe(false);
    expect(allNodesUnpositioned({ ...workflow, nodes: [] })).toBe(false);
  });
});
