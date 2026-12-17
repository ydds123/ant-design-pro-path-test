import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../../clone';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import type {
  CanvasPosition,
  DemoState,
  EndNode,
  WorkflowConfig,
  WorkflowEdge,
} from '../../types';
import { autoLayoutWorkflow } from '../workflowLayout';
import { layoutHintMessage, lintWorkflowLayout } from '../workflowLayoutLint';

function node(id: string, x: number, y: number): EndNode {
  return {
    id,
    kind: 'end',
    name: id,
    position: { x, y },
    result: 'approved',
    statusOptionId: null,
  };
}

function edge(
  id: string,
  sourceId: string,
  targetId: string,
  waypoints?: CanvasPosition[],
): WorkflowEdge {
  return {
    id,
    sourceId,
    targetId,
    condition: null,
    isDefault: false,
    ...(waypoints ? { waypoints } : {}),
  };
}

function workflow(
  nodes: EndNode[],
  edges: WorkflowEdge[] = [],
): WorkflowConfig {
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: { back: null, withdraw: null, terminate: null },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes,
    edges,
  };
}

describe('lintWorkflowLayout（发布前布局提示）', () => {
  it('节点重叠：叠在一起时计数为正并给出提示；分开时为 0', () => {
    const overlapped = lintWorkflowLayout(
      workflow([node('a', 0, 0), node('b', 10, 10)]),
    );
    expect(overlapped.overlapCount).toBe(1);
    expect(overlapped.hasProblem).toBe(true);
    expect(layoutHintMessage(overlapped)).toContain('节点重叠 1 处');

    const separated = lintWorkflowLayout(
      workflow([node('a', 0, 0), node('b', 200, 0)]),
    );
    expect(separated.overlapCount).toBe(0);
    expect(separated.hasProblem).toBe(false);
  });

  it('连线穿过非端点节点：穿过时为 1，绕开时为 0', () => {
    const nodes = [node('a', 0, 0), node('b', 0, 150), node('c', 0, 300)];
    const through = lintWorkflowLayout(
      workflow(nodes, [
        edge('e-ac', 'a', 'c', [
          { x: 18, y: 36 },
          { x: 18, y: 300 },
        ]),
      ]),
    );
    expect(through.throughNodeCount).toBe(1);
    expect(through.hasProblem).toBe(true);
    expect(layoutHintMessage(through)).toContain('连线穿过节点 1 处');

    const around = lintWorkflowLayout(
      workflow(nodes, [
        edge('e-ac', 'a', 'c', [
          { x: 18, y: 36 },
          { x: 120, y: 36 },
          { x: 120, y: 300 },
          { x: 18, y: 300 },
        ]),
      ]),
    );
    expect(around.throughNodeCount).toBe(0);
    expect(around.hasProblem).toBe(false);
  });

  it('连线交叉数超过节点数：交叉超过节点数时提示；不交叉时不提示', () => {
    const crossingNodes = [
      node('l1', 0, 0),
      node('l2', 0, 200),
      node('l3', 0, 400),
      node('r1', 300, 100),
      node('r2', 300, 300),
      node('r3', 300, 500),
    ];
    const leftY = [40, 240, 440];
    const rightY = [140, 340, 540];
    const crossings: WorkflowEdge[] = [];
    for (let left = 0; left < 3; left += 1) {
      for (let right = 0; right < 3; right += 1) {
        crossings.push(
          edge(`e-${left}-${right}`, `l${left + 1}`, `r${right + 1}`, [
            { x: 100, y: leftY[left] },
            { x: 300, y: rightY[right] },
          ]),
        );
      }
    }
    const crowded = lintWorkflowLayout(workflow(crossingNodes, crossings));
    expect(crowded.crossingCount).toBeGreaterThan(crowded.nodeCount);
    expect(crowded.hasProblem).toBe(true);

    const flat = lintWorkflowLayout(
      workflow(
        [node('a', 0, 0), node('b', 200, 0), node('c', 400, 0)],
        [
          edge('e-ab', 'a', 'b', [
            { x: 100, y: 40 },
            { x: 200, y: 40 },
          ]),
          edge('e-bc', 'b', 'c', [
            { x: 300, y: 40 },
            { x: 400, y: 40 },
          ]),
        ],
      ),
    );
    expect(flat.crossingCount).toBe(0);
    expect(flat.hasProblem).toBe(false);
  });

  it('提示文案按规格逐字输出', () => {
    const result = lintWorkflowLayout(
      workflow([node('a', 0, 0), node('b', 10, 10)]),
    );
    expect(layoutHintMessage(result)).toBe(
      '流程图布局较乱（节点重叠 1 处、连线穿过节点 0 处），建议点「一键整理」',
    );
  });

  it('整理后的 L4 与隐患治理流程图都没有布局问题', async () => {
    const seed = createSeedState();
    const l4Snapshot = seed.ledgers.find((item) => item.id === 'L4')
      ?.versions[0]?.snapshot;
    if (!l4Snapshot) {
      throw new Error('种子缺少 L4');
    }
    const l4LaidOut = await autoLayoutWorkflow(
      l4Snapshot.workflow,
      l4Snapshot.form,
    );
    const l4Lint = lintWorkflowLayout(l4LaidOut);
    expect(l4Lint.overlapCount).toBe(0);
    expect(l4Lint.throughNodeCount).toBe(0);
    expect(l4Lint.hasProblem).toBe(false);

    const hazardFixture = JSON.parse(
      readFileSync(
        join(
          process.cwd(),
          'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
        ),
        'utf-8',
      ),
    ) as DemoState;
    const migrated = migrateState(deepClone(hazardFixture));
    if (!migrated) {
      throw new Error('hazard-verify.json 迁移失败');
    }
    const hazardSnapshot = migrated.state.ledgers.find(
      (ledger) => ledger.id === 'ledger-1',
    )?.versions[0]?.snapshot;
    if (!hazardSnapshot) {
      throw new Error('hazard-verify.json 缺少隐患治理流程');
    }
    const hazardLaidOut = await autoLayoutWorkflow(
      hazardSnapshot.workflow,
      hazardSnapshot.form,
    );
    const hazardLint = lintWorkflowLayout(hazardLaidOut);
    expect(hazardLint.overlapCount).toBe(0);
    expect(hazardLint.throughNodeCount).toBe(0);
    expect(hazardLint.crossingCount).toBeLessThan(2);
    expect(hazardLint.hasProblem).toBe(false);
  });
});
