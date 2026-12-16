import { deepClone } from '../../clone';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ConfigSnapshot,
  CustomTableField,
  DetailColumn,
  FieldValue,
  LedgerFunction,
  LedgerRecord,
  Role,
  WorkflowConfig,
} from '../../types';
import { allowedOps } from '../dataScope';
import { workflowChanged } from '../publishPreview';
import { defaultWorkflow } from '../workflow';

const L1_FIELDS = {
  name: 'fld-l1-name',
  area: 'fld-l1-area',
  cycle: 'fld-l1-cycle',
  start: 'fld-l1-start',
} as const;

const TABLE = 'fld-l1-detail-table';
const COL_ITEM = 'dc-item';
const COL_STD = 'dc-std';

const L4_RECORD_WAITING = '10027';

function must<T>(value: T | null | undefined, message = '缺少测试数据'): T {
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

function l1Values(overrides: Record<string, FieldValue> = {}) {
  return {
    [L1_FIELDS.name]: '新增巡检点',
    [L1_FIELDS.area]: [
      { sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' },
    ],
    [L1_FIELDS.cycle]: [
      { sourceId: 'src-cycle', id: 'oi-cycle-day', label: '每日' },
    ],
    [L1_FIELDS.start]: '2026-12-10',
    ...overrides,
  };
}

function l1Ledger(): LedgerFunction {
  return must(
    getState().ledgers.find((item) => item.id === 'L1'),
    'L1 不存在',
  );
}

function recordOf(id: string): LedgerRecord {
  return must(
    getState().records.find((item) => item.id === id),
    `记录 ${id} 不存在`,
  );
}

function nextIdGen(): () => string {
  let index = 0;
  return () => {
    index += 1;
    return `wf-fx5-${index}`;
  };
}

function setWorkflow(snapshot: ConfigSnapshot, approveAll = true): void {
  const workflow = defaultWorkflow(snapshot.form, nextIdGen());
  if (approveAll) {
    snapshot.menu.involveApproval = true;
  }
  snapshot.workflow = workflow;
}

async function publishL1With(mutate: (snapshot: ConfigSnapshot) => void) {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  mutate(snapshot);
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L1',
    snapshot,
    baseDraftRev: data.draftRev,
  });
  return ledgerService.publish({
    ledgerId: 'L1',
    baseDraftRev: saved.ledger.draftRev,
    note: '',
  });
}

async function openL1AndSave(
  mutate: (snapshot: ConfigSnapshot) => void,
): Promise<number> {
  const data = await ledgerService.openWorkbench({
    mode: 'edit',
    ledgerId: 'L1',
  });
  const snapshot = deepClone(data.snapshot);
  mutate(snapshot);
  const saved = await ledgerService.saveDraft({
    ledgerId: 'L1',
    snapshot,
    baseDraftRev: data.draftRev,
  });
  return saved.ledger.draftRev;
}

function detailColumn(
  id: string,
  overrides: Partial<DetailColumn> = {},
): DetailColumn {
  return {
    id,
    name: id,
    type: 'text',
    appPosition: 'detail',
    required: false,
    editable: true,
    batchEditable: true,
    removed: false,
    ...overrides,
  };
}

function detailTableField(): CustomTableField {
  return {
    id: TABLE,
    type: 'customTable',
    name: '检查明细',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 100,
    tipHtml: '',
    createdAt: '2026-12-01 10:00:00',
    binding: { kind: 'none' },
    columns: [
      detailColumn(COL_ITEM, { name: '检查项目', required: true }),
      detailColumn(COL_STD, { name: '标准值', type: 'number' }),
    ],
    presetRows: [
      { [COL_ITEM]: '出口压力', [COL_STD]: 0.6 },
      { [COL_ITEM]: '电机温度', [COL_STD]: 75 },
    ],
  };
}

interface LegacyMenu {
  involveApproval?: boolean;
}

interface LegacyWorkflow {
  enabled?: boolean;
}

function downgradeSnapshotToV3(snapshot: ConfigSnapshot): void {
  const legacyMenu = snapshot.menu as unknown as LegacyMenu;
  const involved = legacyMenu.involveApproval === true;
  delete legacyMenu.involveApproval;
  const legacyWorkflow = snapshot.workflow as unknown as LegacyWorkflow;
  legacyWorkflow.enabled = involved;
}

describe('FX5 验收 1：v3 数据迁移到 v4', () => {
  it('L4 involveApproval 为真、其他台账为假，快照不再有旧 enabled 字段', () => {
    const seed = createSeedState();
    const raw = JSON.parse(JSON.stringify(seed)) as {
      schemaVersion: number;
      ledgers: Array<{
        id: string;
        draft: ConfigSnapshot | null;
        versions: Array<{ snapshot: ConfigSnapshot }>;
      }>;
    };
    raw.schemaVersion = 3;
    for (const ledger of raw.ledgers) {
      if (ledger.draft) {
        downgradeSnapshotToV3(ledger.draft);
      }
      for (const version of ledger.versions) {
        downgradeSnapshotToV3(version.snapshot);
      }
    }
    const result = migrateState(raw);
    if (!result) {
      throw new Error('v3 数据应当可以迁移');
    }
    const migrated = result.state;
    expect(result.from).toBe(3);
    expect(migrated.schemaVersion).toBe(4);
    const l4Snapshot = must(
      migrated.ledgers.find((item) => item.id === 'L4')?.versions[0]?.snapshot,
    );
    expect(l4Snapshot.menu.involveApproval).toBe(true);
    expect('enabled' in l4Snapshot.workflow).toBe(false);
    for (const ledger of migrated.ledgers) {
      const snapshots = [
        ...(ledger.draft ? [ledger.draft] : []),
        ...ledger.versions.map((version) => version.snapshot),
      ];
      for (const snapshot of snapshots) {
        expect(typeof snapshot.menu.involveApproval).toBe('boolean');
        expect('enabled' in snapshot.workflow).toBe(false);
        if (ledger.id !== 'L4') {
          expect(snapshot.menu.involveApproval).toBe(false);
        }
      }
    }
    expect(migrated.ledgers.map((item) => item.id)).toEqual(
      seed.ledgers.map((item) => item.id),
    );
    expect(migrated.records).toHaveLength(seed.records.length);
    expect(migrated.ledgers.some((item) => item.id === 'L5')).toBe(true);
  });
});

describe('FX5 验收 2：草稿改成「否」后发布与改回「是」', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('关闭审批发布：三个按钮停用、allowedOps 不含流程三项、新增记录 status 为 null；改回「是」复用按钮 id 且流程保留', async () => {
    let draftRev = await openL1AndSave((snapshot) => {
      setWorkflow(snapshot);
    });
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '启用审批',
    });
    const buttonIds: Record<string, string> = {};
    for (const [terminal, prefix] of [
      ['web', 'ledger:LDG0001'],
      ['app', 'ledger:LDG0001:app'],
    ] as const) {
      for (const op of ['submit', 'approve', 'approvalRecord'] as const) {
        const permKey = `${prefix}:${op}`;
        const button = must(
          getState().platform.menus.find((item) => item.permKey === permKey),
        );
        expect(button.terminal).toBe(terminal);
        expect(button.status).toBe('normal');
        buttonIds[permKey] = button.id;
      }
    }
    const enabledWorkflow = deepClone(
      l1Ledger().versions.at(-1)?.snapshot.workflow,
    );
    expect(enabledWorkflow?.nodes.length).toBeGreaterThan(0);

    // 改成「否」后发布：节点和连线原样保留。
    draftRev = await openL1AndSave((snapshot) => {
      snapshot.menu.involveApproval = false;
    });
    expect(l1Ledger().draft?.menu.involveApproval).toBe(false);
    expect(l1Ledger().draft?.workflow).toEqual(enabledWorkflow);
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '关闭审批',
    });
    for (const [permKey, id] of Object.entries(buttonIds)) {
      const button = must(
        getState().platform.menus.find((item) => item.permKey === permKey),
      );
      expect(button.status).toBe('disabled');
      expect(button.id).toBe(id);
    }
    const meta = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(meta.allowedOps).not.toContain('submit');
    expect(meta.allowedOps).not.toContain('approve');
    expect(meta.allowedOps).not.toContain('approvalRecord');
    expect(meta.version.snapshot.workflow).toEqual(enabledWorkflow);

    const record = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values({ [L1_FIELDS.name]: '关闭审批后新增' }),
      terminal: 'web',
    });
    expect(record.sys.status).toBeNull();

    // 改回「是」：复用原按钮 id，节点和连线仍在。
    draftRev = await openL1AndSave((snapshot) => {
      snapshot.menu.involveApproval = true;
    });
    expect(l1Ledger().draft?.workflow).toEqual(enabledWorkflow);
    await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: draftRev,
      note: '重新开启审批',
    });
    for (const [permKey, id] of Object.entries(buttonIds)) {
      const matches = getState().platform.menus.filter(
        (item) => item.permKey === permKey,
      );
      expect(matches).toHaveLength(1);
      expect(matches[0].id).toBe(id);
      expect(matches[0].status).toBe('normal');
    }
    const reEnabled = must(l1Ledger().versions.at(-1)).snapshot;
    expect(reEnabled.menu.involveApproval).toBe(true);
    expect(reEnabled.workflow).toEqual(enabledWorkflow);
    const metaAgain = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(metaAgain.allowedOps).toContain('submit');
  });
});

describe('FX5 验收 3：仍有审批中/已退回记录时关闭审批被拦截', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('L4 草稿改成「否」，发布返回 VALIDATION，问题定位到菜单配置 involveApproval', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L4',
    });
    const snapshot = deepClone(data.snapshot);
    snapshot.menu.involveApproval = false;
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L4',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    const activeCount = getState().records.filter(
      (record) =>
        record.ledgerId === 'L4' &&
        !record.deleted &&
        (record.sys.status === 'waiting' || record.sys.status === 'back'),
    ).length;
    expect(activeCount).toBeGreaterThan(0);
    const error = await capture(
      ledgerService.publish({
        ledgerId: 'L4',
        baseDraftRev: saved.ledger.draftRev,
        note: '',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'menu',
      target: 'involveApproval',
      message: `还有 ${activeCount} 条记录在审批中或已退回，请处理完成后再关闭审批`,
    });
  });
});

describe('FX5 验收 4：「否 → 是」后原有 status 为 null 的记录可编辑、删除、提交', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('原 status 为 null 的记录可编辑和删除，提交后进入审批中', async () => {
    const recordA = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values({ [L1_FIELDS.name]: '原有记录甲' }),
      terminal: 'web',
    });
    const recordB = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values({ [L1_FIELDS.name]: '原有记录乙' }),
      terminal: 'web',
    });
    expect(recordA.sys.status).toBeNull();
    expect(recordB.sys.status).toBeNull();

    const notInvolved = await capture(
      ledgerService.submitRecord({
        ledgerId: 'L1',
        recordId: recordA.id,
        terminal: 'web',
        selectedAssignees: {},
      }),
    );
    expect(notInvolved.code).toBe('VALIDATION');
    expect(notInvolved.message).toBe('该台账不涉及审批');

    await publishL1With((snapshot) => {
      setWorkflow(snapshot);
    });
    const meta = await ledgerService.getRuntimeMeta('LDG0001', 'web');
    expect(meta.allowedOps).toContain('submit');

    const edited = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: recordA.id,
      baseRev: recordA.rev,
      values: l1Values({ [L1_FIELDS.name]: '原有记录甲-已编辑' }),
      terminal: 'web',
    });
    expect(edited.values[L1_FIELDS.name]).toBe('原有记录甲-已编辑');
    expect(edited.sys.status).toBeNull();

    await ledgerService.deleteRecord('L1', recordB.id);
    expect(recordOf(recordB.id).deleted).toBe(true);

    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L1',
      recordId: recordA.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    expect(submitted.sys.taskAssignee).toEqual(['u-sunqi']);
  });
});

describe('FX5 验收 5：workflowChanged 判定的四种情况', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  function formal(id: string): ConfigSnapshot {
    const ledger = must(getState().ledgers.find((item) => item.id === id));
    return must(
      ledger.versions.find((item) => item.version === ledger.currentVersion),
    ).snapshot;
  }

  it('首发且是 → 真；是→否 → 真；前后都且流程有差异 → 真；前后都否编辑流程 → 假', () => {
    const l4 = formal('L4');
    const l1 = formal('L1');
    expect(workflowChanged(null, l4)).toBe(true);
    expect(workflowChanged(null, l1)).toBe(false);

    const l4Closed = deepClone(l4);
    l4Closed.menu.involveApproval = false;
    expect(workflowChanged(l4, l4Closed)).toBe(true);

    const l4Edited = deepClone(l4);
    l4Edited.workflow.nodes[0].name = '开始（改）';
    expect(workflowChanged(l4, l4Edited)).toBe(true);
    expect(workflowChanged(l4, deepClone(l4))).toBe(false);

    const l1Edited = deepClone(l1);
    l1Edited.menu.involveApproval = false;
    l1Edited.workflow.nodes = [{ id: 'n-start', kind: 'start', name: '开始' }];
    expect(l1Edited.menu.involveApproval).toBe(false);
    expect(workflowChanged(l1, l1Edited)).toBe(false);
  });
});

describe('FX5 验收 6：明细保存与批改对审批中/已办结记录被拦截', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  async function publishWithApprovalAndTable(): Promise<void> {
    await publishL1With((snapshot) => {
      const table = detailTableField();
      snapshot.form.fields[table.id] = table;
      snapshot.form.canvas.push({ kind: 'standalone', fieldId: table.id });
      setWorkflow(snapshot);
    });
  }

  it('草稿状态可保存明细；审批中、已通过、已终止均被拦截且文案正确', async () => {
    await publishWithApprovalAndTable();
    const record = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values(),
      terminal: 'web',
    });
    expect(record.sys.status).toBe('draft');
    const draftRows = await ledgerService.listDetailRows(record.id, TABLE);
    expect(draftRows).toHaveLength(2);

    const draftSaved = await ledgerService.saveDetailRows({
      recordId: record.id,
      fieldId: TABLE,
      rows: [
        {
          ...draftRows[0],
          cells: { ...draftRows[0].cells, [COL_STD]: 0.8 },
        },
      ],
    });
    expect(draftSaved[0].cells[COL_STD]).toBe(0.8);

    const submitted = await ledgerService.submitRecord({
      ledgerId: 'L1',
      recordId: record.id,
      terminal: 'web',
      selectedAssignees: {},
    });
    expect(submitted.sys.status).toBe('waiting');
    const rows = await ledgerService.listDetailRows(record.id, TABLE);
    const waitingSave = await capture(
      ledgerService.saveDetailRows({
        recordId: record.id,
        fieldId: TABLE,
        rows: [{ ...rows[0], cells: { ...rows[0].cells, [COL_STD]: 0.9 } }],
      }),
    );
    expect(waitingSave.code).toBe('FORBIDDEN');
    expect(waitingSave.message).toBe('记录正在审批中，请先撤回');
    const waitingBatch = await ledgerService.batchUpdateDetailRows({
      recordId: record.id,
      fieldId: TABLE,
      rowIds: rows.map((row) => row.id),
      cells: { [COL_STD]: 1 },
      terminal: 'web',
    });
    expect(waitingBatch).toHaveLength(rows.length);
    for (const item of waitingBatch) {
      expect(item).toMatchObject({
        ok: false,
        message: '记录正在审批中，请先撤回',
      });
    }

    for (const status of ['finish', 'termination'] as const) {
      updateState((draft) => {
        const target = must(
          draft.records.find((item) => item.id === record.id),
        );
        target.sys.status = status;
      });
      const saveError = await capture(
        ledgerService.saveDetailRows({
          recordId: record.id,
          fieldId: TABLE,
          rows: [{ ...rows[0], cells: { ...rows[0].cells, [COL_STD]: 2 } }],
        }),
      );
      expect(saveError.code).toBe('FORBIDDEN');
      expect(saveError.message).toBe('记录已办结，不能修改');
      const batch = await ledgerService.batchUpdateDetailRows({
        recordId: record.id,
        fieldId: TABLE,
        rowIds: rows.map((row) => row.id),
        cells: { [COL_STD]: 2 },
        terminal: 'web',
      });
      expect(batch).toEqual(
        rows.map((row) => ({
          targetId: row.id,
          ok: false,
          message: '记录已办结，不能修改',
        })),
      );
    }
  });
});

describe('FX5 验收 7：P04-3 任务已处理 CONFLICT / 非办理人 FORBIDDEN', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('非办理人对 pending 任务 approve/back/terminate 返回 FORBIDDEN', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    const recordBefore = deepClone(recordOf(L4_RECORD_WAITING));
    const approveError = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: recordBefore.rev,
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(approveError.code).toBe('FORBIDDEN');
    expect(approveError.message).toBe('你不是当前办理人，无法处理该任务');

    const backError = await capture(
      ledgerService.backTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetNodeId: 'wf-l4-start',
        comment: '',
        attachments: [],
      }),
    );
    expect(backError.code).toBe('FORBIDDEN');
    expect(backError.message).toBe('你不是当前办理人，无法处理该任务');

    const terminateError = await capture(
      ledgerService.terminateTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        comment: '',
        attachments: [],
      }),
    );
    expect(terminateError.code).toBe('FORBIDDEN');
    expect(terminateError.message).toBe('你不是当前办理人，无法处理该任务');
    expect(recordOf(L4_RECORD_WAITING)).toEqual(recordBefore);
  });

  it('任务已处理：approve/back/terminate 返回 CONFLICT「该任务已处理，请刷新后查看」', async () => {
    await ledgerService.demoSwitchUser('u-sunqi');
    const first = await ledgerService.approveTask({
      taskId: 'wft-l4-01-dept',
      terminal: 'web',
      baseRev: recordOf(L4_RECORD_WAITING).rev,
      values: {},
      comment: '同意',
      attachments: [],
    });
    expect(first.sys.status).toBe('finish');

    const approveAgain = await capture(
      ledgerService.approveTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        baseRev: first.rev,
        values: {},
        comment: '',
        attachments: [],
      }),
    );
    expect(approveAgain.code).toBe('CONFLICT');
    expect(approveAgain.message).toBe('该任务已处理，请刷新后查看');

    const backAgain = await capture(
      ledgerService.backTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        targetNodeId: 'wf-l4-start',
        comment: '',
        attachments: [],
      }),
    );
    expect(backAgain.code).toBe('CONFLICT');
    expect(backAgain.message).toBe('该任务已处理，请刷新后查看');

    const terminateAgain = await capture(
      ledgerService.terminateTask({
        taskId: 'wft-l4-01-dept',
        terminal: 'web',
        comment: '',
        attachments: [],
      }),
    );
    expect(terminateAgain.code).toBe('CONFLICT');
    expect(terminateAgain.message).toBe('该任务已处理，请刷新后查看');
  });
});

describe('FX5 验收 8：getWorkflowDetail 需同时满足数据范围与审批记录按钮权限', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  function l4(): LedgerFunction {
    return must(getState().ledgers.find((item) => item.id === 'L4'));
  }

  it('超出数据范围时即使有 approvalRecord 按钮权限也返回 FORBIDDEN', async () => {
    await ledgerService.demoSwitchUser('u-lisi');
    updateState((draft) => {
      const role = must(
        draft.platform.roles.find((item) => item.id === 'r-biz-all'),
      );
      role.dataScope = 'self';
    });
    expect(allowedOps(getState(), l4(), 'web')).toContain('approvalRecord');
    const error = await capture(
      ledgerService.getWorkflowDetail('L4', L4_RECORD_WAITING, 'web'),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无权查看该记录的审批记录');
  });

  it('在数据范围内但没有 approvalRecord 按钮权限也返回 FORBIDDEN', async () => {
    updateState((draft) => {
      const role = must(
        draft.platform.roles.find((item) => item.id === 'r-config') as
          | Role
          | undefined,
      );
      role.buttonPermKeys = role.buttonPermKeys.filter(
        (key) => !key.endsWith(':approvalRecord'),
      );
    });
    expect(allowedOps(getState(), l4(), 'web')).not.toContain('approvalRecord');
    const error = await capture(
      ledgerService.getWorkflowDetail('L4', L4_RECORD_WAITING, 'web'),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe('当前无权查看该记录的审批记录');
  });
});

describe('FX5 验收 9（补充）：默认流程不写旧开关，isApprovalInvolved 取菜单配置', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('defaultWorkflow 返回仅含 nodes/edges 的流程配置', () => {
    const snapshot = must(getState().ledgers.find((item) => item.id === 'L1'))
      .versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('缺少 L1 快照');
    }
    const workflow: WorkflowConfig = defaultWorkflow(
      snapshot.form,
      nextIdGen(),
    );
    expect(Object.keys(workflow).sort()).toEqual(['edges', 'nodes']);
  });
});
