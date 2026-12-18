import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../clone';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ConfigSnapshot,
  DemoState,
  FormConfig,
  WorkflowNode,
} from '../types';

const FIXTURE_PATH = join(__dirname, 'fixtures/state-v2.json');
const fixtureRaw = readFileSync(FIXTURE_PATH, 'utf-8');
const fixture = JSON.parse(fixtureRaw) as DemoState;

function stripFieldDefaultsAndConvertToV5Snapshot(
  snapshot: ConfigSnapshot,
): void {
  for (const node of snapshot.workflow.nodes) {
    if (node.kind === 'start' || node.kind === 'approval') {
      delete (node as unknown as { fieldDefaults?: unknown }).fieldDefaults;
    }
  }
  for (const field of Object.values(snapshot.form.fields)) {
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }
    for (const rule of field.conditionalDefaults) {
      const legacyAssignments = rule.assignments.map((assignment) => {
        if (assignment.source.kind !== 'field') {
          throw new Error('种子条件默认来源均为字段来源');
        }
        return {
          targetFieldId: assignment.targetFieldId,
          sourceRef: assignment.source.ref,
        };
      });
      (rule as unknown as { assignments: unknown }).assignments =
        legacyAssignments;
    }
  }
}

function buildV5State(options: { keepHazardStatus?: boolean } = {}): DemoState {
  const state = deepClone(createSeedState()) as unknown as {
    schemaVersion: number;
    platform: { optionSources: Array<{ id: string; name: string }> };
    ledgers: Array<{
      draft: ConfigSnapshot | null;
      versions: Array<{ snapshot: ConfigSnapshot }>;
    }>;
  };
  state.schemaVersion = 5;
  if (!options.keepHazardStatus) {
    state.platform.optionSources = state.platform.optionSources.filter(
      (source) => source.id !== 'os-hazard-status',
    );
  } else {
    const hazardStatus = state.platform.optionSources.find(
      (source) => source.id === 'os-hazard-status',
    );
    if (hazardStatus) {
      hazardStatus.name = '自定义隐患状态';
    }
  }
  for (const ledger of state.ledgers) {
    if (ledger.draft) {
      stripFieldDefaultsAndConvertToV5Snapshot(ledger.draft);
    }
    for (const version of ledger.versions) {
      stripFieldDefaultsAndConvertToV5Snapshot(version.snapshot);
    }
  }
  return state as unknown as DemoState;
}

function conditionalDefaultShape(form: FormConfig) {
  const result: Record<
    string,
    Array<{
      id: string;
      triggerOptionId: string;
      assignments: Array<{
        targetFieldId: string;
        sourceRef: unknown;
      }>;
    }>
  > = {};
  for (const field of Object.values(form.fields)) {
    if (field.type !== 'select' && field.type !== 'categoryTree') {
      continue;
    }
    if (field.conditionalDefaults.length === 0) {
      continue;
    }
    result[field.id] = field.conditionalDefaults.map((rule) => ({
      id: rule.id,
      triggerOptionId: rule.triggerOptionId,
      assignments: rule.assignments.map((assignment) => {
        const legacy = assignment as unknown as {
          source?: { kind: string; ref?: unknown };
          sourceRef?: unknown;
        };
        return {
          targetFieldId: assignment.targetFieldId,
          sourceRef:
            legacy.source?.kind === 'field'
              ? legacy.source.ref
              : (legacy.sourceRef ?? null),
        };
      }),
    }));
  }
  return result;
}

function l5SnapshotOf(state: DemoState): ConfigSnapshot {
  const ledger = state.ledgers.find((item) => item.id === 'L5');
  const snapshot = ledger?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('缺少 L5 快照');
  }
  return snapshot;
}

describe('v5 → v6 迁移（契约 v2.2）', () => {
  it('FX4 v2 夹具迁移两次结果相同，旧 sourceRef 全部转为 source', () => {
    let fixtureSourceRefCount = 0;
    for (const ledger of fixture.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        for (const field of Object.values(snapshot.form.fields)) {
          if (field.type !== 'select' && field.type !== 'categoryTree') {
            continue;
          }
          for (const rule of field.conditionalDefaults) {
            for (const assignment of rule.assignments) {
              const legacy = assignment as unknown as {
                sourceRef?: unknown;
                source?: unknown;
              };
              if (legacy.sourceRef) {
                fixtureSourceRefCount += 1;
              }
            }
          }
        }
      }
    }
    expect(fixtureSourceRefCount).toBeGreaterThan(0);

    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('v2 夹具迁移失败');
    }
    expect(first.from).toBe(2);
    expect(first.state.schemaVersion).toBe(9);

    let sourceCountAfter = 0;
    for (const ledger of first.state.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        for (const field of Object.values(snapshot.form.fields)) {
          if (field.type !== 'select' && field.type !== 'categoryTree') {
            continue;
          }
          for (const rule of field.conditionalDefaults) {
            for (const assignment of rule.assignments) {
              const legacy = assignment as unknown as { sourceRef?: unknown };
              expect(legacy.sourceRef).toBeUndefined();
              expect(assignment.source).toBeDefined();
              sourceCountAfter += 1;
            }
          }
        }
      }
    }
    expect(sourceCountAfter).toBeGreaterThanOrEqual(fixtureSourceRefCount);

    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('v5 快照迁移：转换条件默认、补隐患状态字典并升级到 v9，且幂等', () => {
    const v5 = buildV5State();
    const beforeL5 = conditionalDefaultShape(l5SnapshotOf(v5).form);
    expect(Object.keys(beforeL5).length).toBeGreaterThan(0);

    const first = migrateState(deepClone(v5));
    if (!first) {
      throw new Error('v5 迁移失败');
    }
    expect(first.from).toBe(5);
    const state = first.state;
    expect(state.schemaVersion).toBe(9);

    // 1. 条件默认 sourceRef → source，内容与数量不变
    expect(conditionalDefaultShape(l5SnapshotOf(state).form)).toEqual(beforeL5);

    // 2. 节点不再有 fieldDefaults；字段补齐节点取值默认结构
    for (const ledger of state.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        for (const node of snapshot.workflow.nodes as Array<
          WorkflowNode & { fieldDefaults?: unknown }
        >) {
          expect('fieldDefaults' in node).toBe(false);
        }
        for (const field of Object.values(snapshot.form.fields)) {
          if (field.type === 'datetime' || field.type === 'select') {
            expect(field.valueDefault).toEqual({
              mode: 'manual',
              nodeId: null,
            });
          }
        }
      }
    }

    // 3. 补隐患状态字典
    const dictionaries = state.platform.optionSources.filter(
      (source) => source.id === 'os-hazard-status',
    );
    expect(dictionaries).toHaveLength(1);
    expect(dictionaries[0]).toMatchObject({
      name: '隐患状态',
      hierarchical: false,
      enabled: true,
    });
    expect(dictionaries[0].items.map((item) => [item.id, item.label])).toEqual([
      ['hs-pending', '待确认'],
      ['hs-assign', '待分配'],
      ['hs-rectify', '整改中'],
      ['hs-accept', '待验收'],
      ['hs-done', '已验收'],
      ['hs-not', '非隐患'],
      ['hs-terminated', '已终止'],
    ]);

    const second = migrateState(deepClone(state));
    if (!second) {
      throw new Error('二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(state));
  });

  it('平台已有 os-hazard-status 时迁移不修改', () => {
    const v5 = buildV5State({ keepHazardStatus: true });
    const first = migrateState(v5);
    if (!first) {
      throw new Error('v5 迁移失败');
    }
    const dictionaries = first.state.platform.optionSources.filter(
      (source) => source.id === 'os-hazard-status',
    );
    expect(dictionaries).toHaveLength(1);
    expect(dictionaries[0].name).toBe('自定义隐患状态');
  });
});
