import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../clone';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ConfigSnapshot,
  DateTimeField,
  DemoState,
  FieldRef,
  ListColumn,
  NodeFieldPermission,
  ValueAssignment,
  WorkflowNode,
} from '../types';

const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);
const V2_FIXTURE_PATH = join(__dirname, 'fixtures/state-v2.json');

function readFixture(path: string): DemoState {
  return JSON.parse(readFileSync(path, 'utf-8')) as DemoState;
}

interface LegacyListColumn extends Omit<ListColumn, 'filterable'> {
  filterable?: boolean;
}
interface LegacyListConfig {
  columns: LegacyListColumn[];
  filters?: FieldRef[];
  rowOpsWidth?: number;
}
interface LegacyLedger {
  status?: unknown;
  deletedAt?: unknown;
}
interface LegacyDateTime {
  logic?: 'normal' | 'notBeforeNow' | 'after' | 'before';
  refFieldId?: string | null;
  range?: unknown;
  rangeMessage?: unknown;
  valueDefault?: unknown;
}
interface LegacySelect {
  optionRules?: unknown;
  valueDefault?: unknown;
}
interface LegacyAttachment {
  displayImages?: unknown;
}
interface LegacyNode {
  id: string;
  name?: string;
  kind: string;
  fieldPermissions?: Array<
    NodeFieldPermission & { hiddenOptionIds?: string[] }
  >;
  fieldDefaults?: ValueAssignment[];
}
interface LegacyWorkflow {
  actionStatus?: unknown;
  nodes: WorkflowNode[];
  edges: ConfigSnapshot['workflow']['edges'];
}

function filterRefKey(ref: FieldRef): string {
  return ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`;
}

function downgradeList(snapshot: ConfigSnapshot): void {
  const list = snapshot.list as unknown as LegacyListConfig;
  const filterRefs = list.columns
    .filter((column) => column.filterable === true)
    .map((column) => ({ ...column.ref }));
  for (const column of list.columns) {
    delete column.filterable;
  }
  list.filters = filterRefs;
  delete list.rowOpsWidth;
}

function downgradeField(field: ConfigSnapshot['form']['fields'][string]): void {
  if (field.type === 'select') {
    const legacy = field as unknown as LegacySelect;
    delete legacy.optionRules;
    delete legacy.valueDefault;
  } else if (field.type === 'datetime') {
    const legacy = field as unknown as LegacyDateTime;
    const range = (field as DateTimeField).range;
    if (range?.min?.kind === 'now') {
      legacy.logic = 'notBeforeNow';
      legacy.refFieldId = null;
    } else if (range?.min?.kind === 'field') {
      legacy.logic = 'after';
      legacy.refFieldId = range.min.fieldId;
    } else if (range?.max?.kind === 'field') {
      legacy.logic = 'before';
      legacy.refFieldId = range.max.fieldId;
    } else {
      legacy.logic = 'normal';
      legacy.refFieldId = null;
    }
    delete legacy.range;
    delete legacy.rangeMessage;
    delete legacy.valueDefault;
  } else if (field.type === 'attachment') {
    const legacy = field as unknown as LegacyAttachment;
    delete legacy.displayImages;
  }
}

function downgradeSnapshot(snapshot: ConfigSnapshot): void {
  for (const field of Object.values(snapshot.form.fields)) {
    downgradeField(field);
  }
  downgradeList(snapshot);
  const workflow = snapshot.workflow as unknown as LegacyWorkflow;
  workflow.actionStatus = {
    back: 'oi-wf-rejected',
    withdraw: 'oi-wf-withdrawn',
    terminate: 'oi-wf-terminated',
  };
}

function downgradeLedgers(state: DemoState): void {
  for (const ledger of state.ledgers) {
    const legacy = ledger as unknown as LegacyLedger;
    delete legacy.status;
    delete legacy.deletedAt;
  }
}

/** 把 v9 种子降级为 v8 形状。 */
function buildV8Seed(): DemoState {
  const state = deepClone(createSeedState()) as unknown as DemoState;
  state.schemaVersion = 8 as unknown as 9;
  downgradeLedgers(state);
  for (const ledger of state.ledgers) {
    if (ledger.draft) {
      downgradeSnapshot(ledger.draft);
    }
    for (const version of ledger.versions) {
      downgradeSnapshot(version.snapshot);
    }
  }
  return state;
}

/** 把已重新导出的 hazard-verify.json（v9）降级为 v8 形状，并还原当时的节点默认值与隐藏选项。 */
function buildV8HazardFixture(): DemoState {
  const state = deepClone(readFixture(HAZARD_FIXTURE_PATH));
  state.schemaVersion = 8 as unknown as 9;
  downgradeLedgers(state);
  const deptFieldId = 'fld-1797483915138-2884';
  const opinionFieldId = 'fld-1797484262735-8177';
  const hiddenOptionId = 'co-1797484279739-0884';
  for (const ledger of state.ledgers) {
    const snapshots: ConfigSnapshot[] = [];
    if (ledger.draft) {
      snapshots.push(ledger.draft);
    }
    for (const version of ledger.versions) {
      snapshots.push(version.snapshot);
    }
    for (const snapshot of snapshots) {
      // 列表：还原「责任部门」不是列、但在 filters 里的 v8 状态
      const list = snapshot.list as unknown as LegacyListConfig;
      const deptRef = { kind: 'field' as const, fieldId: deptFieldId };
      const filterRefs = list.columns
        .filter((column) => column.filterable === true)
        .map((column) => ({ ...column.ref }));
      if (
        !filterRefs.some((ref) => filterRefKey(ref) === filterRefKey(deptRef))
      ) {
        filterRefs.push(deptRef);
      }
      list.columns = list.columns.filter(
        (column) => filterRefKey(column.ref) !== filterRefKey(deptRef),
      );
      for (const column of list.columns) {
        delete column.filterable;
      }
      list.filters = filterRefs;
      delete list.rowOpsWidth;

      // 字段：还原 v8 字段结构，并收集节点默认值
      const nodeDefaults = new Map<string, ValueAssignment[]>();
      const addDefault = (nodeId: string, assignment: ValueAssignment) => {
        const list = nodeDefaults.get(nodeId) ?? [];
        list.push(assignment);
        nodeDefaults.set(nodeId, list);
      };
      for (const field of Object.values(snapshot.form.fields)) {
        if (field.type === 'select' || field.type === 'datetime') {
          const valueDefault = field.valueDefault;
          if (valueDefault.mode === 'node' && valueDefault.nodeId) {
            const source =
              field.type === 'datetime'
                ? ({ kind: 'now' } as const)
                : ({ kind: 'currentUser' } as const);
            addDefault(valueDefault.nodeId, {
              targetFieldId: field.id,
              source,
            });
          }
        }
        downgradeField(field);
      }
      const workflow = snapshot.workflow as unknown as LegacyWorkflow;
      workflow.actionStatus = {
        back: 'oi-hs-pending',
        withdraw: 'oi-hs-pending',
        terminate: 'oi-hs-terminated',
      };
      for (const node of workflow.nodes) {
        if (node.kind !== 'start' && node.kind !== 'approval') {
          continue;
        }
        const legacy = node as unknown as LegacyNode;
        legacy.fieldDefaults = deepClone(
          nodeDefaults.get(node.id) ?? [],
        ) as ValueAssignment[];
        // 隐藏选项：还原到待属地确认节点的属地意见字段
        if (node.name === '待属地确认') {
          for (const permission of legacy.fieldPermissions ?? []) {
            if (
              permission.ref.kind === 'field' &&
              permission.ref.fieldId === opinionFieldId
            ) {
              permission.hiddenOptionIds = [hiddenOptionId];
            }
          }
        }
      }
      // 同一字段被多个节点赋值：给另一个同名节点也放一份，验证只保留最靠前节点
      const nodes = workflow.nodes as unknown as LegacyNode[];
      const zoned = nodes.filter(
        (node) => node.kind === 'approval' && node.name === '待属地确认',
      );
      const firstZoned = zoned.find(
        (node) => (node.fieldDefaults?.length ?? 0) > 0,
      );
      const otherZoned = zoned.find((node) => node !== firstZoned);
      if (firstZoned && otherZoned) {
        otherZoned.fieldDefaults = deepClone(
          firstZoned.fieldDefaults ?? [],
        ) as ValueAssignment[];
        otherZoned.fieldPermissions = deepClone(
          firstZoned.fieldPermissions ?? [],
        ) as LegacyNode['fieldPermissions'];
      }
    }
  }
  return state;
}

describe('v8 → v9 迁移（契约 v3.0）', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('v8 种子快照迁移两次结果一致，补齐台账状态、字段新结构与列表筛选并移除旧字段', () => {
    const v8 = buildV8Seed();
    const first = migrateState(deepClone(v8));
    if (!first) {
      throw new Error('v8 种子迁移失败');
    }
    expect(first.from).toBe(8);
    expect(first.state.schemaVersion).toBe(9);
    for (const ledger of first.state.ledgers) {
      expect(ledger.status).toBe('active');
      expect(ledger.deletedAt).toBeNull();
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        expect('filters' in snapshot.list).toBe(false);
        expect(snapshot.list.rowOpsWidth).toBe(160);
        for (const column of snapshot.list.columns) {
          expect(typeof column.filterable).toBe('boolean');
        }
        const workflow = snapshot.workflow as unknown as LegacyWorkflow;
        expect('actionStatus' in workflow).toBe(false);
        for (const field of Object.values(snapshot.form.fields)) {
          if (field.type === 'datetime') {
            const legacy = field as unknown as LegacyDateTime;
            expect('logic' in legacy).toBe(false);
            expect('refFieldId' in legacy).toBe(false);
            expect(field.range).toEqual(
              field.id === 'fld-l3-rectify-date'
                ? {
                    min: {
                      kind: 'field',
                      fieldId: 'fld-l3-register-date',
                      offset: { value: 0, unit: 'day' },
                    },
                    max: null,
                  }
                : { min: null, max: null },
            );
            expect(field.rangeMessage).toBe('');
            expect(field.valueDefault).toEqual({
              mode: 'manual',
              nodeId: null,
            });
          } else if (field.type === 'select') {
            expect(field.optionRules).toEqual([]);
            expect(field.valueDefault).toEqual({
              mode: 'manual',
              nodeId: null,
            });
          } else if (field.type === 'attachment') {
            expect(field.displayImages).toBe(true);
          }
        }
      }
    }
    // 原种子列上的 filterable 往返保持
    const sourceSeed = createSeedState();
    const l1 = first.state.ledgers.find((ledger) => ledger.id === 'L1');
    const l1Before = sourceSeed.ledgers.find((ledger) => ledger.id === 'L1');
    expect(
      l1?.versions[1]?.snapshot.list.columns.map((column) => column.filterable),
    ).toEqual(
      l1Before?.versions[1]?.snapshot.list.columns.map(
        (column) => column.filterable,
      ),
    );
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v8 种子二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('v2 夹具迁移到 v9 两次结果一致', () => {
    const fixture = readFixture(V2_FIXTURE_PATH);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('v2 夹具迁移失败');
    }
    expect(first.from).toBe(2);
    expect(first.state.schemaVersion).toBe(9);
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v2 夹具二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('隐患台账 v8 迁移：6 个字段改为节点取值、隐藏选项丢弃、责任部门追加为可筛选列且幂等', () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => {});
    const v8 = buildV8HazardFixture();
    const first = migrateState(deepClone(v8));
    if (!first) {
      throw new Error('隐患台账 v8 迁移失败');
    }
    expect(first.from).toBe(8);
    expect(first.state.schemaVersion).toBe(9);

    const logs = info.mock.calls.map((call) => String(call[0]));
    expect(logs.some((line) => line.includes('隐藏选项'))).toBe(true);
    expect(logs.some((line) => line.includes('字段已由更靠前的节点赋值'))).toBe(
      true,
    );

    const ledger = first.state.ledgers.find((item) => item.code === 'LDG0006');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    const snapshot = version?.snapshot;
    if (!ledger || !snapshot) {
      throw new Error('缺少隐患治理（验证）当前正式版');
    }
    const expected: Record<string, string> = {
      'fld-1797484086289-7957': 'wf-mxr39lg0-1',
      'fld-1797484097287-2118': 'wf-mxr39lg0-1',
      'fld-1797484293741-3704': 'Activity_0h6x2vo',
      'fld-1797484304747-1502': 'Activity_0h6x2vo',
      'fld-1797484390900-4638': 'Activity_0hrqwqe',
      'fld-1797484402765-7812': 'Activity_0hrqwqe',
    };
    for (const [fieldId, nodeId] of Object.entries(expected)) {
      const field = snapshot.form.fields[fieldId];
      if (!field || (field.type !== 'select' && field.type !== 'datetime')) {
        throw new Error(`缺少字段 ${fieldId}`);
      }
      expect(field.valueDefault).toEqual({ mode: 'node', nodeId });
    }
    // 非人员/日期的默认值（登记人姓名? 均属支持类型；检查遗留 fieldDefaults 已删除）
    for (const node of snapshot.workflow.nodes) {
      const legacy = node as unknown as LegacyNode;
      expect('fieldDefaults' in legacy).toBe(false);
      if (node.kind === 'start' || node.kind === 'approval') {
        for (const permission of legacy.fieldPermissions ?? []) {
          expect('hiddenOptionIds' in permission).toBe(false);
        }
      }
    }
    expect(
      'actionStatus' in (snapshot.workflow as unknown as LegacyWorkflow),
    ).toBe(false);
    // 责任部门追加为列
    expect(snapshot.list.columns).toHaveLength(12);
    const deptColumn = snapshot.list.columns.find(
      (column) =>
        column.ref.kind === 'field' &&
        column.ref.fieldId === 'fld-1797483915138-2884',
    );
    expect(deptColumn).toMatchObject({
      width: 160,
      filterable: true,
      appStyle: 'hidden',
    });
    expect('filters' in snapshot.list).toBe(false);
    expect(snapshot.list.rowOpsWidth).toBe(160);

    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('隐患台账二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('hazard-verify.json（v9）迁移两次结果一致', () => {
    const fixture = readFixture(HAZARD_FIXTURE_PATH);
    expect(fixture.schemaVersion).toBe(9);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('hazard-verify.json 迁移失败');
    }
    expect(first.from).toBe(9);
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('hazard-verify.json 二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });
});
