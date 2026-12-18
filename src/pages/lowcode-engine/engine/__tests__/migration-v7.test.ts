import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deepClone } from '../clone';
import { migrateState } from '../migrations';
import { createSeedState } from '../seed';
import type {
  ApprovalNode,
  ConfigSnapshot,
  DemoState,
  NodeOperation,
  WorkflowConfig,
} from '../types';

const V2_FIXTURE_PATH = join(__dirname, 'fixtures/state-v2.json');
const HAZARD_FIXTURE_PATH = join(
  process.cwd(),
  'docs/lowcode-engine-demo/fixtures/hazard-verify.json',
);

function readFixture(path: string): DemoState {
  return JSON.parse(readFileSync(path, 'utf-8')) as DemoState;
}

interface LegacyOperations {
  back: boolean;
  terminate: boolean;
  transfer: boolean;
}

interface LegacySign {
  required: boolean;
  sameAsApprover: boolean;
  signers: ApprovalNode['sign']['signers'];
}

function downgradeSnapshot(snapshot: ConfigSnapshot | null): void {
  if (!snapshot?.workflow) {
    return;
  }
  for (const node of snapshot.workflow.nodes) {
    if (node.kind !== 'approval') {
      continue;
    }
    const has = (key: NodeOperation['key']) =>
      node.operations.some((operation) => operation.key === key);
    const legacyOperations: LegacyOperations = {
      back: has('back'),
      terminate: has('terminate'),
      transfer: has('transfer'),
    };
    node.operations = legacyOperations as unknown as NodeOperation[];
    delete (node as Partial<ApprovalNode>).operationsConfigured;
    delete (node as Partial<ApprovalNode>).fieldPermissionsConfigured;
    const legacySign: LegacySign = {
      required: node.sign.required,
      sameAsApprover: node.sign.scope === 'any',
      signers: deepClone(node.sign.signers),
    };
    node.sign = legacySign as unknown as ApprovalNode['sign'];
  }
}

function buildV6State(): DemoState {
  const state = deepClone(createSeedState()) as unknown as DemoState;
  state.schemaVersion = 6 as unknown as 9;
  for (const ledger of state.ledgers) {
    downgradeSnapshot(ledger.draft);
    for (const version of ledger.versions) {
      downgradeSnapshot(version.snapshot);
    }
  }
  for (const instance of state.workflowInstances) {
    delete (instance as Partial<typeof instance>).pendingOperation;
  }
  const l4 = state.ledgers.find((ledger) => ledger.id === 'L4');
  const workflow = l4?.versions[0]?.snapshot.workflow as WorkflowConfig;
  const dept = workflow.nodes.find(
    (node): node is ApprovalNode =>
      node.id === 'wf-l4-dept' && node.kind === 'approval',
  );
  if (!dept) {
    throw new Error('种子缺少 wf-l4-dept');
  }
  dept.operations = {
    back: true,
    terminate: true,
    transfer: true,
  } as unknown as NodeOperation[];
  dept.sign = {
    required: false,
    sameAsApprover: false,
    signers: {
      users: { source: 'fixed', ids: ['u-lisi'] },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
  } as unknown as ApprovalNode['sign'];
  const equip = workflow.nodes.find(
    (node): node is ApprovalNode =>
      node.id === 'wf-l4-equip' && node.kind === 'approval',
  );
  if (!equip) {
    throw new Error('种子缺少 wf-l4-equip');
  }
  equip.operations = {
    back: false,
    terminate: false,
    transfer: false,
  } as unknown as NodeOperation[];
  equip.fieldPermissions = equip.fieldPermissions.map((permission) => ({
    ...permission,
    visible: false,
    editable: false,
    required: false,
  }));
  return state;
}

describe('v6 → v7 迁移（契约 v2.3）', () => {
  it('v2 夹具迁移到 v7，再迁移一次结果相同', () => {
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

  it('v6 快照：操作开关转列表、配置状态标记、签字方式转换、实例补 pendingOperation', () => {
    const v6 = buildV6State();
    const first = migrateState(deepClone(v6));
    if (!first) {
      throw new Error('v6 迁移失败');
    }
    expect(first.from).toBe(6);
    expect(first.state.schemaVersion).toBe(9);
    const l4 = first.state.ledgers.find((ledger) => ledger.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('缺少 L4 快照');
    }
    const nodeById = new Map(
      snapshot.workflow.nodes.map((node) => [node.id, node]),
    );
    const dept = nodeById.get('wf-l4-dept');
    expect(dept?.kind).toBe('approval');
    if (dept?.kind === 'approval') {
      expect(dept.operations).toEqual([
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
        {
          key: 'transfer',
          label: '转办',
          category: 'other',
          effectAfterNodeId: null,
        },
      ]);
      expect(dept.operationsConfigured).toBe(true);
      expect(dept.fieldPermissionsConfigured).toBe(true);
      expect(dept.sign).toEqual({
        required: false,
        scope: 'designated',
        signers: {
          users: { source: 'fixed', ids: ['u-lisi'] },
          depts: { source: 'none' },
          posts: { source: 'none' },
          roles: { source: 'none' },
        },
        multiple: false,
      });
    }
    const equip = nodeById.get('wf-l4-equip');
    expect(equip?.kind).toBe('approval');
    if (equip?.kind === 'approval') {
      expect(equip.operations.map((operation) => operation.key)).toEqual([
        'approve',
        'draft',
      ]);
      expect(equip.operations.map((operation) => operation.category)).toEqual([
        'primary',
        'primary',
      ]);
      expect(equip.operationsConfigured).toBe(false);
      expect(equip.fieldPermissionsConfigured).toBe(false);
      expect(equip.sign).toMatchObject({
        required: true,
        scope: 'any',
        multiple: false,
      });
    }
    for (const instance of first.state.workflowInstances) {
      expect(instance.pendingOperation).toBeNull();
    }
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('v6 快照二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });

  it('H3 导出的 hazard-verify.json（已重新导出为 v9）两次结果一致，且含 FX12 更正配置', () => {
    const fixture = readFixture(HAZARD_FIXTURE_PATH);
    expect(fixture.schemaVersion).toBe(9);
    const first = migrateState(deepClone(fixture));
    if (!first) {
      throw new Error('hazard-verify.json 迁移失败');
    }
    expect(first.from).toBe(9);
    expect(first.state.schemaVersion).toBe(9);
    const l4 = first.state.ledgers.find((ledger) => ledger.id === 'L4');
    const l4Snapshot = l4?.versions[0]?.snapshot;
    if (!l4Snapshot) {
      throw new Error('缺少 L4 快照');
    }
    const nodeById = new Map(
      l4Snapshot.workflow.nodes.map((node) => [node.id, node]),
    );
    const dept = nodeById.get('wf-l4-dept');
    expect(dept?.kind).toBe('approval');
    if (dept?.kind === 'approval') {
      expect(dept.operations.map((operation) => operation.key)).toEqual([
        'approve',
        'draft',
        'back',
        'terminate',
        'transfer',
      ]);
      expect(dept.operationsConfigured).toBe(true);
      expect(dept.fieldPermissionsConfigured).toBe(true);
      expect(dept.sign).toMatchObject({
        required: false,
        scope: 'any',
        multiple: false,
      });
    }
    const equip = nodeById.get('wf-l4-equip');
    expect(equip?.kind).toBe('approval');
    if (equip?.kind === 'approval') {
      expect(equip.operations.map((operation) => operation.key)).toEqual([
        'approve',
        'draft',
        'back',
        'terminate',
      ]);
      expect(equip.operationsConfigured).toBe(true);
      expect(equip.sign).toMatchObject({
        required: true,
        scope: 'any',
        multiple: false,
      });
    }
    const hazardLedger = first.state.ledgers.find(
      (ledger) => ledger.id === 'ledger-1',
    );
    expect(hazardLedger?.currentVersion).toBe(2);
    const currentVersion = hazardLedger?.versions.find(
      (version) => version.version === hazardLedger.currentVersion,
    );
    const hazardSnapshot = currentVersion?.snapshot;
    if (!hazardSnapshot) {
      throw new Error('缺少隐患治理（验证）快照');
    }
    const approvals = hazardSnapshot.workflow.nodes.filter(
      (node): node is ApprovalNode => node.kind === 'approval',
    );
    expect(approvals.length).toBeGreaterThan(0);
    for (const node of approvals) {
      expect(
        node.operations.slice(0, 2).map((operation) => operation.key),
      ).toEqual(['approve', 'draft']);
      expect(node.operationsConfigured).toBe(true);
      expect(Array.isArray(node.operations)).toBe(true);
      expect(node.sign.scope).toBe('any');
      expect(node.sign.multiple).toBe(false);
    }
    for (const instance of first.state.workflowInstances) {
      expect(instance.pendingOperation).toBeNull();
    }
    const second = migrateState(deepClone(first.state));
    if (!second) {
      throw new Error('hazard-verify.json 二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });
});
