import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../clone';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ConfigSnapshot,
  DemoState,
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

/** 把 v8 种子降级为 v7 形状：列上带 filterable、无 list.filters、无签字识别字段。 */
function buildV7State(): DemoState {
  const state = deepClone(createSeedState()) as DemoState;
  state.schemaVersion = 7 as unknown as 8;
  const platform = state.platform as unknown as Record<string, unknown>;
  delete platform.signatureMethod;
  delete platform.userSignatures;

  const downgradeSnapshot = (snapshot: ConfigSnapshot | null): void => {
    if (!snapshot?.list) {
      return;
    }
    const list = snapshot.list as unknown as {
      columns: Array<ListColumn & { filterable?: boolean }>;
      filters?: ListConfig['filters'];
    };
    const filterKeys = new Set(
      (list.filters ?? []).map((ref) =>
        ref.kind === 'system' ? `sys:${ref.key}` : `f:${ref.fieldId}`,
      ),
    );
    for (const column of list.columns) {
      const key =
        column.ref.kind === 'system'
          ? `sys:${column.ref.key}`
          : `f:${column.ref.fieldId}`;
      column.filterable = filterKeys.has(key);
    }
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

describe('v7 → v8 迁移（契约 v2.5：筛选项独立、逐笔签字字段、平台签字设置）', () => {
  it('v2 夹具迁移两次结果一致，列表筛选项由 filterable 列推导', () => {
    const fixture = readFixture(V2_FIXTURE_PATH);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('v2 夹具迁移失败');
    }
    expect(first.from).toBe(2);
    expect(first.state.schemaVersion).toBe(8);
    for (const ledger of first.state.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        expect(Array.isArray(snapshot.list.filters)).toBe(true);
        for (const column of snapshot.list.columns) {
          expect('filterable' in column).toBe(false);
        }
      }
    }
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v2 夹具二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('v7 快照：按列顺序生成筛选项、删掉 filterable、补齐签字字段与平台设置，二次迁移一致', () => {
    const v7 = buildV7State();
    const l1Before = deepClone(v7.ledgers.find((item) => item.id === 'L1'));
    const beforeSnapshot = l1Before?.versions[1]?.snapshot;
    if (!beforeSnapshot) {
      throw new Error('缺少 L1 V2 快照');
    }
    const expectedFilters = (
      beforeSnapshot.list.columns as Array<
        ListColumn & { filterable?: boolean }
      >
    )
      .filter((column) => column.filterable === true)
      .map((column) => ({ ...column.ref }));

    const first = migrateState(deepClone(v7));
    if (!first) {
      throw new Error('v7 迁移失败');
    }
    expect(first.from).toBe(7);
    expect(first.state.schemaVersion).toBe(8);
    const l1After = first.state.ledgers.find((item) => item.id === 'L1')
      ?.versions[1]?.snapshot;
    if (!l1After) {
      throw new Error('迁移后缺少 L1 V2 快照');
    }
    expect(l1After.list.filters).toEqual(expectedFilters);
    for (const column of l1After.list.columns) {
      expect('filterable' in column).toBe(false);
    }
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

  it('fixtures/hazard-verify.json 迁移两次结果一致，且为 v8 含 3 条补配条件默认、隐患编码列、责任部门筛选和非必填验收组', () => {
    const fixture = readFixture(HAZARD_FIXTURE_PATH);
    expect(fixture.schemaVersion).toBe(8);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('hazard-verify.json 迁移失败');
    }
    expect(first.from).toBe(8);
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
    expect(snapshot.list.columns.length).toBe(11);
    expect(
      snapshot.list.columns.some(
        (column) =>
          column.ref.kind === 'field' &&
          column.ref.fieldId === 'fld-1797483798207-4714',
      ),
    ).toBe(true);
    expect(
      snapshot.list.filters.some(
        (ref) =>
          ref.kind === 'field' && ref.fieldId === 'fld-1797483915138-2884',
      ),
    ).toBe(true);

    const opinion = snapshot.form.fields['fld-1797484262735-8177'];
    if (!opinion || opinion.type !== 'select') {
      throw new Error('缺少属地意见字段');
    }
    const assignments = opinion.conditionalDefaults.flatMap(
      (rule) => rule.assignments,
    );
    expect(assignments).toEqual(
      expect.arrayContaining([
        {
          targetFieldId: 'fld-1797484327887-9596',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'fld-1797484086289-7957' },
          },
        },
        {
          targetFieldId: 'fld-1797484390900-4638',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'fld-1797484293741-3704' },
          },
        },
        {
          targetFieldId: 'fld-1797484327887-9596',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'fld-1797484293741-3704' },
          },
        },
      ]),
    );

    const b2 = snapshot.workflow.nodes.find(
      (node) => node.id === 'Activity_0h6x2vo',
    );
    expect(b2?.kind).toBe('approval');
    if (b2?.kind === 'approval') {
      const acceptanceIds = [
        'fld-1797484385755-4729',
        'fld-1797484390900-4638',
        'fld-1797484402765-7812',
      ];
      const permissions = b2.fieldPermissions.filter(
        (permission) =>
          permission.ref.kind === 'field' &&
          acceptanceIds.includes(permission.ref.fieldId),
      );
      expect(permissions).toHaveLength(3);
      for (const permission of permissions) {
        expect(permission.visible).toBe(true);
        expect(permission.editable).toBe(true);
        expect(permission.required).toBe(false);
      }
    }
  });
});
