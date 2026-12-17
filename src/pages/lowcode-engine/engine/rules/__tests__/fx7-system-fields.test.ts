import { normalizeSnapshot } from '../../../workbench/normalizeSnapshot';
import { deepClone } from '../../clone';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import type {
  DemoState,
  FormConfig,
  SystemField,
  SystemFieldKey,
} from '../../types';
import { createEmptySnapshot } from '../draftDefaults';
import { createSystemField } from '../fieldFactory';
import {
  ensureSystemFieldRecords,
  RESIDENT_SYSTEM_FIELD_KEYS,
  type ResidentSystemFieldKey,
} from '../workflowSystemFields';

const NOW = '2026-12-10 10:00:00';

function isResidentKey(key: SystemFieldKey): key is ResidentSystemFieldKey {
  return (RESIDENT_SYSTEM_FIELD_KEYS as readonly SystemFieldKey[]).includes(
    key,
  );
}

function hasResidentKey(form: FormConfig, key: SystemFieldKey): boolean {
  return Object.values(form.fields).some(
    (field) => field.type === 'system' && field.systemKey === key,
  );
}

describe('ensureSystemFieldRecords（FX7 验收 4）', () => {
  it('补齐缺失的五个系统字段记录，已有的不动，且幂等、不修改入参', () => {
    const snapshot = createEmptySnapshot(null);
    const existing: SystemField = {
      ...createSystemField('createBy', {
        id: 'fld-custom-create-by',
        now: NOW,
      }),
      name: '登记人',
      removedFromCanvas: false,
      required: true,
    };
    const base: FormConfig = {
      canvas: [],
      fields: { [existing.id]: existing },
    };

    const next = ensureSystemFieldRecords(base);
    const systemFields = Object.values(next.fields).filter(
      (field) => field.type === 'system',
    );
    expect(systemFields.map((field) => field.systemKey).sort()).toEqual(
      [...RESIDENT_SYSTEM_FIELD_KEYS].sort(),
    );
    expect(next.fields['fld-custom-create-by']).toMatchObject({
      name: '登记人',
      removedFromCanvas: false,
      required: true,
    });
    for (const key of [
      'createDept',
      'updateBy',
      'updateDept',
      'businessNo',
    ] as const) {
      const field = Object.values(next.fields).find(
        (item) => item.type === 'system' && item.systemKey === key,
      );
      expect(field).toMatchObject({
        removedFromCanvas: true,
        status: 'enabled',
        pendingDelete: false,
        binding: { kind: 'system', systemKey: key },
      });
    }
    const createDept = Object.values(next.fields).find(
      (item) => item.type === 'system' && item.systemKey === 'createDept',
    );
    const updateBy = Object.values(next.fields).find(
      (item) => item.type === 'system' && item.systemKey === 'updateBy',
    );
    const updateDept = Object.values(next.fields).find(
      (item) => item.type === 'system' && item.systemKey === 'updateDept',
    );
    const businessNo = Object.values(next.fields).find(
      (item) => item.type === 'system' && item.systemKey === 'businessNo',
    );
    expect(createDept?.name).toBe('创建部门');
    expect(updateBy?.name).toBe('最近编辑人');
    expect(updateDept?.name).toBe('最近编辑部门');
    expect(businessNo?.name).toBe('单据编号');

    // 不修改入参；再次调用结果不变。
    expect(base.fields['fld-custom-create-by']).toBe(existing);
    expect(Object.keys(base.fields)).toEqual(['fld-custom-create-by']);
    expect(ensureSystemFieldRecords(next)).toBe(next);
    expect(snapshot.form.fields).toEqual({});
  });

  it('种子全部台账（草稿与正式版本快照）都有五个常驻系统字段记录；状态字典已改名', () => {
    const seed = createSeedState();
    for (const ledger of seed.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      expect(snapshots.length).toBeGreaterThan(0);
      for (const snapshot of snapshots) {
        for (const key of RESIDENT_SYSTEM_FIELD_KEYS) {
          expect(hasResidentKey(snapshot.form, key)).toBe(true);
        }
      }
    }
    const l4 = seed.ledgers.find((item) => item.id === 'L4');
    const l4Fields = l4?.versions[0]?.snapshot.form.fields ?? {};
    expect(l4Fields['fld-l4-create-dept']).toMatchObject({
      type: 'system',
      systemKey: 'createDept',
    });
    expect(l4Fields['fld-l4-business-no']).toMatchObject({
      type: 'system',
      systemKey: 'businessNo',
    });
    const status = seed.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    );
    expect(status?.name).toBe('流程状态（通用）');
  });

  it('v5 数据加载迁移幂等补齐五个系统字段记录并给状态字典改名；同一份数据迁移两次结果不变', () => {
    const seed = createSeedState();
    const raw = deepClone(seed) as DemoState;
    (raw as unknown as { schemaVersion: number }).schemaVersion = 5;
    const l4 = raw.ledgers.find((item) => item.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('缺少 L4 快照');
    }
    for (const [fieldId, field] of Object.entries(snapshot.form.fields)) {
      if (field.type === 'system' && isResidentKey(field.systemKey)) {
        delete snapshot.form.fields[fieldId];
      }
    }
    const status = raw.platform.optionSources.find(
      (item) => item.id === 'os-wf-status',
    );
    if (status) {
      status.name = '流程状态';
    }

    const first = migrateState(raw);
    if (!first) {
      throw new Error('迁移失败');
    }
    expect(first.from).toBe(5);
    const firstState = first.state;
    const migratedSnapshot = firstState.ledgers.find((item) => item.id === 'L4')
      ?.versions[0]?.snapshot;
    if (!migratedSnapshot) {
      throw new Error('迁移后缺少 L4 快照');
    }
    for (const key of RESIDENT_SYSTEM_FIELD_KEYS) {
      expect(hasResidentKey(migratedSnapshot.form, key)).toBe(true);
    }
    expect(
      firstState.platform.optionSources.find(
        (item) => item.id === 'os-wf-status',
      )?.name,
    ).toBe('流程状态（通用）');

    const second = migrateState(firstState);
    if (!second) {
      throw new Error('二次迁移失败');
    }
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(firstState));
  });

  it('草稿规范化（normalizeSnapshot）补齐五个常驻系统字段记录且幂等', () => {
    const base = {
      ...createEmptySnapshot(null),
      form: {
        canvas: [],
        fields: {
          'fld-custom': {
            id: 'fld-custom',
            type: 'text' as const,
            name: '名称',
            status: 'enabled' as const,
            pendingDelete: false,
            removedFromCanvas: false,
            required: false,
            widthRatio: 50 as const,
            tipHtml: '',
            createdAt: NOW,
            binding: {
              kind: 'column' as const,
              column: 'f_123456_1762390800000',
              columnStatus: 'ready' as const,
            },
            maxLength: 32,
            defaultValue: '',
            unique: false,
          },
        },
      },
    };
    const normalized = normalizeSnapshot(base);
    for (const key of RESIDENT_SYSTEM_FIELD_KEYS) {
      expect(hasResidentKey(normalized.form, key)).toBe(true);
    }
    expect(JSON.stringify(normalizeSnapshot(normalized))).toBe(
      JSON.stringify(normalized),
    );
  });
});
