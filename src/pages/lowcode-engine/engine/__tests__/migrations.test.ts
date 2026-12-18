import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { message } from 'antd';
import { STORAGE_KEY } from '../constants';
import { ensureDemoBundles, migrateState } from '../migrations';
import { ledgerService } from '../service';
import type { KeyValueStorage } from '../storage';
import {
  __resetStoreForTest,
  exportStateText,
  getState,
  importStateText,
  readBackupText,
} from '../store';
import type {
  ConfigSnapshot,
  DemoState,
  LedgerFunction,
  LedgerRecord,
} from '../types';

const FIXTURE_PATH = join(__dirname, 'fixtures/state-v2.json');
const fixtureRaw = readFileSync(FIXTURE_PATH, 'utf-8');
const fixture = JSON.parse(fixtureRaw) as DemoState;

function memoryStorage(initial: Record<string, string>): KeyValueStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

function ledgerName(ledger: LedgerFunction): string {
  if (ledger.draft?.menu.name) {
    return ledger.draft.menu.name.trim();
  }
  const current = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  );
  return current?.snapshot.menu.name.trim() ?? '';
}

function oldSys(record: LedgerRecord): Record<string, unknown> {
  return {
    createDeptId: record.sys.createDeptId,
    createBy: record.sys.createBy,
    updateDeptId: record.sys.updateDeptId,
    updateBy: record.sys.updateBy,
    createTime: record.sys.createTime,
    updateTime: record.sys.updateTime,
    businessNo: record.sys.businessNo,
    version: record.sys.version,
  };
}

const RESIDENT_SYSTEM_KEYS = [
  'createBy',
  'createDept',
  'updateBy',
  'updateDept',
  'businessNo',
];

/**
 * 去掉 v3/v4 迁移新增的 workflow、menu.involveApproval，以及 v2.1 补齐的
 * 五个常驻系统字段记录，用于比对原有内容未变。
 */
function withoutWorkflow(snapshot: ConfigSnapshot): Record<string, unknown> {
  const copy = JSON.parse(JSON.stringify(snapshot)) as {
    menu?: Record<string, unknown>;
    workflow?: unknown;
    list?: {
      columns?: Array<{ filterable?: boolean; ref?: unknown }>;
      filters?: unknown[];
      rowOpsWidth?: number;
    };
    form?: {
      fields?: Record<
        string,
        {
          type?: string;
          systemKey?: string;
          optionRules?: unknown;
          valueDefault?: unknown;
          range?: unknown;
          rangeMessage?: unknown;
          displayImages?: unknown;
        }
      >;
    };
  };
  delete copy.workflow;
  if (copy.menu) {
    delete copy.menu.involveApproval;
  }
  if (copy.list?.columns) {
    const oldFilters = copy.list.columns
      .filter((column) => column.filterable === true)
      .map((column) => column.ref);
    for (const column of copy.list.columns) {
      delete column.filterable;
    }
    if (!Array.isArray(copy.list.filters)) {
      copy.list.filters = oldFilters;
    }
    delete copy.list.rowOpsWidth;
  }
  if (copy.form?.fields) {
    for (const [fieldId, field] of Object.entries(copy.form.fields)) {
      if (field) {
        delete field.optionRules;
        delete field.valueDefault;
        delete field.range;
        delete field.rangeMessage;
        delete field.displayImages;
      }
      if (
        field?.type === 'system' &&
        field.systemKey !== undefined &&
        RESIDENT_SYSTEM_KEYS.includes(field.systemKey)
      ) {
        delete copy.form.fields[fieldId];
      }
    }
  }
  return copy as Record<string, unknown>;
}

describe('FX4 数据迁移（v2 夹具）', () => {
  beforeEach(() => {
    jest.spyOn(message, 'info').mockReturnValue({} as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('v2 夹具含用户自建隐患治理（LDG0004，3 条记录）与 L1 改动', () => {
    expect(fixture.schemaVersion).toBe(2);
    const userLedger = fixture.ledgers.find((item) => item.id === 'ledger-1');
    expect(userLedger?.code).toBe('LDG0004');
    expect(ledgerName(userLedger as LedgerFunction)).toBe('隐患治理');
    const userRecords = fixture.records.filter(
      (record) => record.ledgerId === 'ledger-1',
    );
    expect(userRecords.map((record) => record.id)).toEqual([
      '10026',
      '10027',
      '10028',
    ]);
    expect(
      fixture.ledgers.some((item) => ledgerName(item) === '设备检修申请'),
    ).toBe(false);
  });

  it('迁移后保留用户台账、3 条记录与 L1 改动，快照只补 workflow 与常驻系统字段、sys 只补流程字段', () => {
    const migratedResult = migrateState(fixture);
    expect(migratedResult).not.toBeNull();
    const migrated = (migratedResult as { state: DemoState }).state;
    const beforeLedger = fixture.ledgers.find((item) => item.id === 'ledger-1');
    const afterLedger = migrated.ledgers.find((item) => item.id === 'ledger-1');
    expect(beforeLedger).toBeDefined();
    expect(afterLedger).toBeDefined();
    const oldLedger = beforeLedger as LedgerFunction;
    const newLedger = afterLedger as LedgerFunction;

    expect(newLedger.code).toBe('LDG0004');
    expect(newLedger.draft).toBeNull();
    expect(newLedger.tableName).toBe(oldLedger.tableName);
    expect(newLedger.currentVersion).toBe(1);
    expect(newLedger.registeredMenuIds).toEqual(oldLedger.registeredMenuIds);
    for (const terminal of ['web', 'app'] as const) {
      const oldButtons = oldLedger.registeredButtons[terminal] ?? {};
      const newButtons = newLedger.registeredButtons[terminal] ?? {};
      for (const [op, permKey] of Object.entries(oldButtons)) {
        expect(newButtons[op as keyof typeof newButtons]).toBe(permKey);
      }
      // 平台按钮操作按 op 补入流程三项（见迁移规则）
      for (const op of ['submit', 'approve', 'approvalRecord'] as const) {
        expect(newButtons[op]).toBe(
          terminal === 'web'
            ? `ledger:LDG0004:${op}`
            : `ledger:LDG0004:app:${op}`,
        );
      }
    }
    const oldSnapshot = oldLedger.versions[0].snapshot;
    const newSnapshot = newLedger.versions[0].snapshot;
    expect(newSnapshot.workflow).toEqual({
      statusSourceId: 'os-wf-status',
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    });
    expect('enabled' in newSnapshot.workflow).toBe(false);
    expect(newSnapshot.menu.involveApproval).toBe(false);
    expect(withoutWorkflow(newSnapshot)).toEqual(withoutWorkflow(oldSnapshot));

    const userRecords = migrated.records.filter(
      (record) => record.ledgerId === 'ledger-1',
    );
    expect(userRecords).toHaveLength(3);
    for (const oldRecord of fixture.records.filter(
      (record) => record.ledgerId === 'ledger-1',
    )) {
      const next = migrated.records.find(
        (record) => record.id === oldRecord.id,
      );
      expect(next).toBeDefined();
      const nextRecord = next as LedgerRecord;
      expect(nextRecord.values).toEqual(oldRecord.values);
      expect(oldSys(nextRecord)).toEqual(oldSys(oldRecord));
      expect(nextRecord.deleted).toBe(oldRecord.deleted);
      expect(nextRecord.rev).toBe(oldRecord.rev);
      expect(nextRecord.sys.status).toBeNull();
      expect(nextRecord.sys.taskNodeName).toBeNull();
      expect(nextRecord.sys.taskAssignee).toBeNull();
      expect(nextRecord.sys.workflowInstanceId).toBeNull();
    }

    const oldL1 = fixture.records.find((record) => record.id === '10001');
    const newL1 = migrated.records.find((record) => record.id === '10001');
    expect(oldL1).toBeDefined();
    expect(newL1).toBeDefined();
    const beforeL1 = oldL1 as LedgerRecord;
    const afterL1 = newL1 as LedgerRecord;
    expect(afterL1.values).toEqual(beforeL1.values);
    expect(afterL1.values['fld-l1-name']).toBe('1号罐区东侧巡检点（用户修改）');
    expect(afterL1.values['fld-l1-note']).toBe('用户补充的备注');
    expect(afterL1.rev).toBe(2);
    expect(afterL1.sys.updateTime).toBe('2026-12-12 11:22:00');

    expect(migrated.workflowInstances).toHaveLength(12);
    expect(
      migrated.platform.depts.find((dept) => dept.id === 'd-it')?.leaderId,
    ).toBe('u-sunqi');
    expect(
      migrated.platform.depts.find((dept) => dept.id === 'd-root')?.leaderId,
    ).toBeNull();
  });

  it('L4 已补入且重新编号：编码非 LDG0004，按钮标识、角色授权、记录与实例引用一致', () => {
    const migrated = (migrateState(fixture) as { state: DemoState }).state;
    const l4 = migrated.ledgers.find(
      (item) => ledgerName(item) === '设备检修申请',
    );
    expect(l4).toBeDefined();
    const l4Ledger = l4 as LedgerFunction;
    expect(l4Ledger.code).not.toBe('LDG0004');
    expect(l4Ledger.code).toBe('LDG0005');
    expect(l4Ledger.tableName).toBe('ldg_ldg0005');

    const buttonPermKeys = Object.values(l4Ledger.registeredButtons).flatMap(
      (perTerminal) =>
        Object.values(perTerminal ?? {}).filter((value): value is string =>
          Boolean(value),
        ),
    );
    expect(buttonPermKeys).toHaveLength(16);
    for (const permKey of buttonPermKeys) {
      expect(permKey.startsWith('ledger:LDG0005:')).toBe(true);
      const button = migrated.platform.menus.find(
        (menu) => menu.kind === 'button' && menu.permKey === permKey,
      );
      expect(button?.status).toBe('normal');
    }
    expect(l4Ledger.versions[0]?.snapshot.menu.involveApproval).toBe(true);
    expect(
      l4Ledger.versions[0]?.snapshot.workflow.nodes.length,
    ).toBeGreaterThan(0);
    expect('enabled' in (l4Ledger.versions[0]?.snapshot.workflow ?? {})).toBe(
      false,
    );
    const l4MenuIds = Object.values(l4Ledger.registeredMenuIds).filter(
      (value): value is string => Boolean(value),
    );
    expect(l4MenuIds).toHaveLength(2);
    for (const menuId of l4MenuIds) {
      const menu = migrated.platform.menus.find((item) => item.id === menuId);
      expect(menu?.ledgerId).toBe(l4Ledger.id);
      expect(menu?.name).toBe('设备检修申请');
    }
    for (const roleId of ['r-config', 'r-biz-all']) {
      const role = migrated.platform.roles.find((item) => item.id === roleId);
      expect(role).toBeDefined();
      for (const menuId of l4MenuIds) {
        expect(role?.menuIds).toContain(menuId);
      }
      for (const permKey of buttonPermKeys) {
        expect(role?.buttonPermKeys).toContain(permKey);
      }
    }

    const l4Records = migrated.records.filter(
      (record) => record.ledgerId === l4Ledger.id,
    );
    expect(l4Records).toHaveLength(14);
    const l4RecordIds = new Set(l4Records.map((record) => record.id));
    const allRecordIds = migrated.records.map((record) => record.id);
    expect(new Set(allRecordIds).size).toBe(allRecordIds.length);
    for (const id of ['10026', '10027', '10028']) {
      expect(l4RecordIds.has(id)).toBe(false);
      expect(
        migrated.records.some(
          (record) => record.id === id && record.ledgerId === 'ledger-1',
        ),
      ).toBe(true);
    }

    const userRecordIds = new Set(
      migrated.records
        .filter((record) => record.ledgerId === 'ledger-1')
        .map((record) => record.id),
    );
    for (const id of l4RecordIds) {
      expect(userRecordIds.has(id)).toBe(false);
    }

    const l4Instances = migrated.workflowInstances.filter(
      (instance) => instance.ledgerId === l4Ledger.id,
    );
    expect(l4Instances).toHaveLength(12);
    for (const instance of l4Instances) {
      expect(l4RecordIds.has(instance.recordId)).toBe(true);
    }
    const instanceIds = new Set(l4Instances.map((instance) => instance.id));
    const l4Tasks = migrated.workflowTasks.filter((task) =>
      instanceIds.has(task.instanceId),
    );
    const taskIds = new Set(l4Tasks.map((task) => task.id));
    const l4Actions = migrated.workflowActions.filter((action) =>
      instanceIds.has(action.instanceId),
    );
    expect(l4Tasks.length).toBeGreaterThan(0);
    expect(l4Actions.length).toBeGreaterThan(0);
    for (const action of l4Actions) {
      expect(l4RecordIds.has(action.recordId)).toBe(true);
      expect(instanceIds.has(action.instanceId)).toBe(true);
      if (action.taskId !== null) {
        expect(taskIds.has(action.taskId)).toBe(true);
      }
    }
    expect(migrated.sequences.ledgerCode).toBe(5);
    expect(migrated.sequences.recordId).toBe(
      Math.max(...allRecordIds.map((id) => Number(id))),
    );
  });

  it('种子的隐患治理包没有补入（用户已有同名台账），记录总数为 42', () => {
    const migrated = (migrateState(fixture) as { state: DemoState }).state;
    expect(
      migrated.ledgers.filter((item) => ledgerName(item) === '隐患治理'),
    ).toHaveLength(1);
    expect(migrated.ledgers.some((item) => item.id === 'L5')).toBe(false);
    expect(migrated.records).toHaveLength(42);
    expect(migrated.records.some((record) => record.id === '10231')).toBe(
      false,
    );
    expect(migrated.platform.posts).toHaveLength(5);
    expect(
      migrated.platform.optionSources.some(
        (source) => source.id === 'os-wf-status',
      ),
    ).toBe(true);
    const readonly = migrated.platform.roles.find(
      (role) => role.id === 'r-biz-dept',
    );
    expect(readonly?.menuIds).toEqual(
      expect.arrayContaining(['w-hazard-plan', 'a-hazard-plan']),
    );
    expect(readonly?.buttonPermKeys).toEqual(
      expect.arrayContaining([
        'ledger:LDG0004:view',
        'ledger:LDG0004:app:view',
      ]),
    );
  });

  it('v2→v3 为已有台账补流程按钮三项（按 op 判断，缺哪项补哪项）', () => {
    const migrated = (migrateState(fixture) as { state: DemoState }).state;
    const l1 = migrated.ledgers.find((item) => item.id === 'L1');
    expect(l1).toBeDefined();
    for (const terminal of ['web', 'app'] as const) {
      for (const op of ['submit', 'approve', 'approvalRecord'] as const) {
        const permKey =
          terminal === 'web'
            ? `ledger:LDG0001:${op}`
            : `ledger:LDG0001:app:${op}`;
        expect(l1?.registeredButtons[terminal]?.[op]).toBe(permKey);
        const button = migrated.platform.menus.find(
          (menu) => menu.kind === 'button' && menu.permKey === permKey,
        );
        expect(button).toBeDefined();
        expect(button?.status).toBe('disabled');
      }
    }
    const configRole = migrated.platform.roles.find(
      (role) => role.id === 'r-config',
    );
    expect(configRole?.buttonPermKeys).toContain('ledger:LDG0001:submit');
  });

  it('对迁移结果再执行 ensureDemoBundles，结果不变', () => {
    const migrated = (migrateState(fixture) as { state: DemoState }).state;
    const before = JSON.stringify(migrated);
    ensureDemoBundles(migrated);
    expect(JSON.stringify(migrated)).toBe(before);
  });

  it('loadState 迁移 v2 夹具：备份原始数据，张三能打开 L4 的 Web 列表', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: fixtureRaw });
    __resetStoreForTest(storage);
    expect(getState().schemaVersion).toBe(9);
    expect(readBackupText()).toBe(fixtureRaw);
    const meta = await ledgerService.getRuntimeMeta('LDG0005', 'web');
    expect(meta.ledger.id).toBe('L4');
    expect(meta.version.snapshot.menu.name).toBe('设备检修申请');
    expect(meta.allowedOps).toContain('view');
    const page = await ledgerService.queryRecords({
      ledgerId: meta.ledger.id,
      terminal: 'web',
      category: 'all',
      filters: {},
      sort: { refKey: 'sys:updateTime', order: 'desc' },
      page: 1,
      pageSize: 50,
    });
    expect(page.total).toBe(14);
  });

  it('exportStateText、readBackupText 与 importStateText', () => {
    const storage = memoryStorage({});
    __resetStoreForTest(storage);
    expect(readBackupText()).toBeNull();
    const exported = JSON.parse(exportStateText()) as DemoState;
    expect(exported.schemaVersion).toBe(9);
    expect(exported.ledgers).toHaveLength(5);

    const imported = importStateText(fixtureRaw);
    expect(imported.schemaVersion).toBe(9);
    expect(
      imported.ledgers.some((item) => ledgerName(item) === '设备检修申请'),
    ).toBe(true);
    expect(
      imported.ledgers.some((item) => ledgerName(item) === '隐患治理'),
    ).toBe(true);
    expect(imported.records).toHaveLength(42);
    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(getState()));

    expect(() => importStateText('{"foo":1}')).toThrow(
      '文件不是可识别的演示数据',
    );
    expect(() => importStateText('not json')).toThrow(
      '文件不是可识别的演示数据',
    );
  });
});
