import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BPMN_TYPE_BY_KIND,
  shapeSizeForType,
} from '../../../shared/workflow/canvas/convert';
import {
  conditionNameRect,
  edgeLabelRectsOf,
  lookupNodeLabelRect,
  nodeExternalLabelRectOf,
  nodeExternalLabelRects,
  nodeRectsOf,
  rectsIntersect,
  segmentIntersectsRect,
  workflowContentBounds,
} from '../../../shared/workflow/canvas/edgeLabels';
import {
  computeWidthFitViewport,
  WIDTH_FIT_PADDING,
} from '../../../shared/workflow/canvas/viewportFit';
import { deepClone } from '../../clone';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import type {
  DemoState,
  FormConfig,
  WorkflowConfig,
  WorkflowNode,
} from '../../types';
import {
  allNodesUnpositioned,
  autoLayoutWorkflow,
  EFFECT_TARGET_GAP,
  layoutWorkflowForNarrowView,
} from '../workflowLayout';
import { lintWorkflowLayout } from '../workflowLayoutLint';

const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

/** UX3（bpmn-auto-layout）在隐患治理 fixture 上的交叉数（见 reports/UX3.md）。 */
const UX3_HAZARD_CROSSINGS = 2;

function l4Snapshot(): { workflow: WorkflowConfig; form: FormConfig } {
  const seed = createSeedState();
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return { workflow: snapshot.workflow, form: snapshot.form };
}

function l4Workflow(): WorkflowConfig {
  return l4Snapshot().workflow;
}

function l4WithEffectTarget(): {
  workflow: WorkflowConfig;
  form: FormConfig;
} {
  // FX14 起 L4 种子本身带有「申请终止 → 终止审批」审批后生效配置。
  return l4Snapshot();
}

function hazardSnapshot(): { workflow: WorkflowConfig; form: FormConfig } {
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
  return { workflow: snapshot.workflow, form: snapshot.form };
}

function hazardWorkflow(): WorkflowConfig {
  return hazardSnapshot().workflow;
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

function nodeCenterY(node: WorkflowNode): number {
  const size = shapeSizeForType(BPMN_TYPE_BY_KIND[node.kind]);
  return node.position.y + size.height / 2;
}

function expectConditionEdgeOrder(
  original: WorkflowConfig,
  laidOut: WorkflowConfig,
): void {
  const conditionNodes = laidOut.nodes.filter(
    (node) => node.kind === 'condition',
  );
  expect(conditionNodes.length).toBeGreaterThan(0);
  for (const conditionNode of conditionNodes) {
    const sourceEdges = original.edges.filter(
      (edge) => edge.sourceId === conditionNode.id,
    );
    const expectedOrder = [
      ...sourceEdges.filter((edge) => !edge.isDefault),
      ...sourceEdges.filter((edge) => edge.isDefault),
    ];
    const ordered = expectedOrder
      .map((expected) => laidOut.edges.find((edge) => edge.id === expected.id))
      .filter((edge): edge is NonNullable<typeof edge> => Boolean(edge));
    const ys = ordered.map((edge) => {
      const target = laidOut.nodes.find((node) => node.id === edge.targetId);
      if (!target) {
        throw new Error(`缺少连线目标 ${edge.targetId}`);
      }
      return nodeCenterY(target);
    });
    for (let index = 1; index < ys.length; index += 1) {
      expect(ys[index]).toBeGreaterThanOrEqual(ys[index - 1]);
    }
  }
}

function expectLabelsAvoidNodes(
  workflow: WorkflowConfig,
  form: FormConfig,
): void {
  const labels = edgeLabelRectsOf(workflow, form);
  expect(labels.length).toBeGreaterThan(0);
  const nodeRects = nodeRectsOf(workflow);
  for (const label of labels) {
    for (const nodeRect of nodeRects) {
      expect({
        edgeId: label.edgeId,
        intersects: rectsIntersect(label.rect, nodeRect),
      }).toEqual({ edgeId: label.edgeId, intersects: false });
    }
  }
  for (const node of workflow.nodes) {
    if (node.kind !== 'condition') {
      continue;
    }
    const nameRect = conditionNameRect(node);
    if (!nameRect) {
      continue;
    }
    // 条件节点名称在菱形上方。
    expect(nameRect.y + nameRect.height).toBeLessThanOrEqual(
      node.position.y + 0.001,
    );
    for (const label of labels) {
      expect({
        edgeId: label.edgeId,
        overlapsConditionName: rectsIntersect(label.rect, nameRect),
      }).toEqual({ edgeId: label.edgeId, overlapsConditionName: false });
    }
  }
}

function expectEndLabelsAvoidLinesAndLabels(
  workflow: WorkflowConfig,
  form: FormConfig,
): void {
  const endNodes = workflow.nodes.filter((node) => node.kind === 'end');
  expect(endNodes.length).toBeGreaterThan(0);
  const edgeLabels = edgeLabelRectsOf(workflow, form);
  for (const node of endNodes) {
    const rect = nodeExternalLabelRectOf(workflow, node.id);
    expect(rect).not.toBeNull();
    if (!rect) {
      continue;
    }
    // 结束节点名称在结束节点上方或下方。
    const above = rect.y + rect.height <= node.position.y + 0.001;
    const below = rect.y >= node.position.y + 36 - 0.001;
    expect({
      nodeId: node.id,
      aboveOrBelow: above || below,
    }).toEqual({ nodeId: node.id, aboveOrBelow: true });
    // 不被任何连线穿过。
    for (const edge of workflow.edges) {
      const points = edge.waypoints ?? [];
      for (let index = 1; index < points.length; index += 1) {
        expect({
          nodeId: node.id,
          edgeId: edge.id,
          crossesLine: segmentIntersectsRect(
            points[index - 1],
            points[index],
            rect,
          ),
        }).toEqual({
          nodeId: node.id,
          edgeId: edge.id,
          crossesLine: false,
        });
      }
    }
    // 不与连线标签重叠。
    for (const label of edgeLabels) {
      expect({
        nodeId: node.id,
        edgeId: label.edgeId,
        overlaps: rectsIntersect(rect, label.rect),
      }).toEqual({ nodeId: node.id, edgeId: label.edgeId, overlaps: false });
    }
  }
}

describe('autoLayoutWorkflow（一键整理，elkjs 分层布局）', () => {
  it('L4 流程整理后没有节点重叠、没有穿线，拐点都是正交的，标签框不压节点', async () => {
    const { workflow, form } = l4WithEffectTarget();
    const result = await autoLayoutWorkflow(workflow, form);
    expect(result.nodes).toHaveLength(workflow.nodes.length);
    expect(result.edges).toHaveLength(workflow.edges.length);
    const lint = lintWorkflowLayout(result);
    expect(lint.overlapCount).toBe(0);
    expect(lint.throughNodeCount).toBe(0);
    expect(lint.crossingCount).toBe(0);
    expect(lint.hasProblem).toBe(false);
    expectOrthogonalWaypoints(result);
    expectLabelsAvoidNodes(result, form);
    expectEndLabelsAvoidLinesAndLabels(result, form);
    expectConditionEdgeOrder(workflow, result);
  });

  it('隐患治理（hazard-verify.json）整理后没有节点重叠与穿线，交叉数比 UX3 少，标签不压节点', async () => {
    const { workflow, form } = hazardSnapshot();
    const result = await autoLayoutWorkflow(workflow, form);
    expect(result.nodes).toHaveLength(workflow.nodes.length);
    expect(result.edges).toHaveLength(workflow.edges.length);
    const lint = lintWorkflowLayout(result);
    expect(lint.overlapCount).toBe(0);
    expect(lint.throughNodeCount).toBe(0);
    expect(lint.crossingCount).toBeLessThan(UX3_HAZARD_CROSSINGS);
    expect(lint.hasProblem).toBe(false);
    expectOrthogonalWaypoints(result);
    expectLabelsAvoidNodes(result, form);
    expectEndLabelsAvoidLinesAndLabels(result, form);
    expectConditionEdgeOrder(workflow, result);
  });

  it('手动布局（整理前）的连线标签也避开节点与条件节点名称', () => {
    const { workflow, form } = hazardSnapshot();
    expectLabelsAvoidNodes(workflow, form);
  });

  it('审批后生效目标放在发起节点正下方 120px，连线从发起节点底部垂直向下', async () => {
    const { workflow, form } = l4WithEffectTarget();
    const result = await autoLayoutWorkflow(workflow, form);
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
    const { workflow, form } = l4WithEffectTarget();
    const original = JSON.stringify(workflow);
    const first = await autoLayoutWorkflow(workflow, form);
    const second = await autoLayoutWorkflow(first, form);
    const baseline = await autoLayoutWorkflow(workflow, form);
    expect(second).toEqual(first);
    expect(first).toEqual(baseline);
    expect(JSON.stringify(workflow)).toBe(original);

    const hazard = hazardSnapshot();
    const hazardOriginal = JSON.stringify(hazard.workflow);
    const hazardFirst = await autoLayoutWorkflow(hazard.workflow, hazard.form);
    const hazardSecond = await autoLayoutWorkflow(hazardFirst, hazard.form);
    expect(hazardSecond).toEqual(hazardFirst);
    expect(JSON.stringify(hazard.workflow)).toBe(hazardOriginal);
  });
});

describe('layoutWorkflowForNarrowView（APP 完整流程窄屏排版）', () => {
  it('隐患治理窄屏排版按 374px 画布宽度完整放下整图，节点与条件名称清晰可读', async () => {
    const { workflow, form } = hazardSnapshot();
    const narrow = await layoutWorkflowForNarrowView(workflow, form);
    expect(narrow.nodes).toHaveLength(workflow.nodes.length);
    expect(narrow.edges).toHaveLength(workflow.edges.length);

    const bounds = workflowContentBounds(narrow, form);
    expect(bounds).not.toBeNull();
    if (!bounds) {
      return;
    }
    const viewport = { width: 374, height: 753 };
    const paddedBounds = {
      minX: bounds.minX - WIDTH_FIT_PADDING,
      minY: bounds.minY - WIDTH_FIT_PADDING,
      maxX: bounds.maxX + WIDTH_FIT_PADDING,
      maxY: bounds.maxY + WIDTH_FIT_PADDING,
    };
    const fit = computeWidthFitViewport(paddedBounds, viewport);
    expect(fit).not.toBeNull();
    if (!fit) {
      return;
    }
    const contentWidth = bounds.maxX - bounds.minX;
    const contentHeight = bounds.maxY - bounds.minY;
    // 按宽度适配时整张图宽度完整放进画布，不裁掉右侧。
    expect(fit.zoom * contentWidth).toBeLessThanOrEqual(viewport.width);
    expect(fit.zoom * contentWidth).toBeGreaterThan(viewport.width - 20);
    // 缩放后 15px 的节点/条件名称至少为 12px，清晰可读。
    expect(fit.zoom * 15).toBeGreaterThanOrEqual(12);
    // 整图高度也能在手机画布内完整显示（不裁切底部结束节点）。
    expect(fit.zoom * contentHeight).toBeLessThanOrEqual(viewport.height);

    const lint = lintWorkflowLayout(narrow);
    expect(lint.overlapCount).toBe(0);
    expect(lint.throughNodeCount).toBe(0);
    expect(lint.hasProblem).toBe(false);
    expectOrthogonalWaypoints(narrow);
    expectLabelsAvoidNodes(narrow, form);

    const nodeRects = nodeRectsOf(narrow);
    const nodeLabels = nodeExternalLabelRects(narrow);
    expect(nodeLabels.length).toBeGreaterThan(0);
    for (const label of nodeLabels) {
      for (const nodeRect of nodeRects) {
        expect(rectsIntersect(label, nodeRect)).toBe(false);
      }
    }
    for (let first = 0; first < nodeLabels.length; first += 1) {
      for (let second = first + 1; second < nodeLabels.length; second += 1) {
        expect(rectsIntersect(nodeLabels[first], nodeLabels[second])).toBe(
          false,
        );
      }
    }
    for (const node of narrow.nodes) {
      if (node.kind !== 'condition') {
        continue;
      }
      const registered = lookupNodeLabelRect(node.id, node);
      expect(registered).not.toBeNull();
      expect(
        (registered?.y ?? 0) + (registered?.height ?? 0),
      ).toBeLessThanOrEqual(node.position.y + 0.001);
    }

    const labels = edgeLabelRectsOf(narrow, form);
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      for (const nodeLabel of nodeLabels) {
        expect(rectsIntersect(label.rect, nodeLabel)).toBe(false);
      }
    }
    for (let first = 0; first < labels.length; first += 1) {
      for (let second = first + 1; second < labels.length; second += 1) {
        expect({
          first: labels[first].edgeId,
          second: labels[second].edgeId,
          overlaps: rectsIntersect(labels[first].rect, labels[second].rect),
        }).toEqual({
          first: labels[first].edgeId,
          second: labels[second].edgeId,
          overlaps: false,
        });
      }
    }

    const again = await layoutWorkflowForNarrowView(workflow, form);
    expect(again).toEqual(narrow);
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
