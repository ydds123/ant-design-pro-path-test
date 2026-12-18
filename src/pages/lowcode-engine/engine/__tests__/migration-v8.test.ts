import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../clone';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ConfigSnapshot,
  DemoState,
  FieldRef,
  ListColumn,
  ListConfig,
  WorkflowAction,
} from '../types';

const V2_FIXTURE_PATH = join(__dirname, 'fixtures/state-v2.json');
const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

function readFixture(path: string): DemoState {
  return JSON.parse(readFileSync(path, 'utf-8')) as DemoState;
}

type LegacyListConfig = Omit<
  ListConfig,
  'columns' | 'filters' | 'rowOpsWidth'
> & {
  columns: Array<Omit<ListColumn, 'filterable'> & { filterable?: boolean }>;
  filters?: FieldRef[];
  rowOpsWidth?: number;
};

/** 把 v9 种子降级为 v7 形状：列带 filterable、无 rowOpsWidth、无 v8 签字识别字段。 */
function buildV7State(): DemoState {
  const state = deepClone(createSeedState()) as unknown as DemoState;
  state.schemaVersion = 7 as unknown as 9;
  const platform = state.platform as unknown as Record<string, unknown>;
  delete platform.signatureMethod;
  delete platform.userSignatures;

  const downgradeSnapshot = (snapshot: ConfigSnapshot | null): void => {
    if (!snapshot?.list) {
      return;
    }
    const list = snapshot.list as unknown as LegacyListConfig;
    delete list.rowOpsWidth;
    delete list.filters;
  };

  for (const ledger of state.ledgers) {
    downgradeSnapshot(ledger.draft);
    for (const version of ledger.versions) {
      downgradeSnapshot(version.snapshot);
    }
  }

  for (const action of state.workflowActions) {
    const legacy = action as unknown as {
      signatures: Array<{
        userId: string;
        image?: string;
        signerName?: string;
        signedAt?: string;
        method?: string;
      }>;
    };
    legacy.signatures = (legacy.signatures ?? []).map((item) => ({
      userId: item.userId,
      image: item.image ?? '',
    }));
  }
  return state;
}

describe('v7 → v8 → v9 列表筛选与签字迁移（契约 v2.5 / v3.0）', () => {
  it('v2 夹具迁移两次结果一致，最终为 v9：无 filters、列带 filterable、补 rowOpsWidth', () => {
    const fixture = readFixture(V2_FIXTURE_PATH);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('v2 夹具迁移失败');
    }
    expect(first.from).toBe(2);
    expect(first.state.schemaVersion).toBe(9);
    for (const ledger of first.state.ledgers) {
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
      }
    }
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v2 夹具二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('v7 快照：列 filterable 往返保持、补 rowOpsWidth，签字字段回填，二次迁移一致', () => {
    const v7 = buildV7State();
    const l1Before = deepClone(v7.ledgers.find((item) => item.id === 'L1'));
    const beforeSnapshot = l1Before?.versions[1]?.snapshot;
    if (!beforeSnapshot) {
      throw new Error('缺少 L1 V2 快照');
    }
    const expectedFilterable = beforeSnapshot.list.columns
      .filter((column) => column.filterable === true)
      .map((column) => ({ ...column.ref }));

    const first = migrateState(deepClone(v7));
    if (!first) {
      throw new Error('v7 迁移失败');
    }
    expect(first.from).toBe(7);
    expect(first.state.schemaVersion).toBe(9);
    const l1After = first.state.ledgers.find((item) => item.id === 'L1')
      ?.versions[1]?.snapshot;
    if (!l1After) {
      throw new Error('迁移后缺少 L1 V2 快照');
    }
    expect('filters' in l1After.list).toBe(false);
    expect(l1After.list.rowOpsWidth).toBe(160);
    expect(
      l1After.list.columns
        .filter((column) => column.filterable === true)
        .map((column) => ({ ...column.ref })),
    ).toEqual(expectedFilterable);
    expect(first.state.platform.signatureMethod).toBe('face');
    expect(first.state.platform.userSignatures).toEqual({});

    const signed = first.state.workflowActions.find(
      (action) => action.signatures.length > 0,
    );
    if (!signed) {
      throw new Error('种子缺少带签字的流转记录');
    }
    expect(signed.signatures[0]).toMatchObject({
      userId: 'u-lisi',
      signerName: '李四',
      signedAt: signed.createdAt,
      method: 'handwrite',
    });
    const anonymous = first.state.workflowActions.find(
      (action) => action.signatures.length > 0,
    ) as WorkflowAction | undefined;
    expect(anonymous?.signatures[0].image).toBeTruthy();

    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v7 快照二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('fixtures/hazard-verify.json（v9）迁移两次结果一致，责任部门已追加为可筛选列', () => {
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

    const ledger = first.state.ledgers.find((item) => item.code === 'LDG0006');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    const snapshot = version?.snapshot;
    if (!ledger || !snapshot) {
      throw new Error('缺少隐患治理（验证）当前正式版');
    }
    expect(snapshot.list.columns.length).toBe(12);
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
  });
});
