import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { DetailRow, FieldValue, LedgerRecord } from '../../types';

const NAME = 'fld-l1-name';
const AREA = 'fld-l1-area';
const FORBIDDEN_MESSAGE = '当前无权清理所选记录，请刷新并核对授权';
const CHANGED_MESSAGE = '所选记录已变更，请刷新重复清单后重新选择';
const STATUS_CHANGED_MESSAGE = '重复状态已变化，请重新检查后选择';

const AREA_LABEL: Record<string, string> = {
  'oi-area-lng': 'LNG罐区',
  'oi-area-gas': '气化区',
};

interface NewRecord {
  id: string;
  name: string;
  area?: string;
  creator: string;
  dept: string;
  updateTime?: string;
}

/** 直接构造未删除的 L1 记录，用于制造历史重复。 */
function addRecords(rows: NewRecord[]): void {
  updateState((draft) => {
    for (const row of rows) {
      const values: Record<string, FieldValue> = {
        [NAME]: row.name,
        [AREA]: row.area
          ? [
              {
                sourceId: 'src-area',
                id: row.area,
                label: AREA_LABEL[row.area] ?? '',
              },
            ]
          : null,
      };
      draft.records.push({
        id: row.id,
        ledgerId: 'L1',
        values,
        sys: {
          createDeptId: row.dept,
          createBy: row.creator,
          updateDeptId: row.dept,
          updateBy: row.creator,
          createTime: row.updateTime ?? '2026-12-01 10:00:00',
          updateTime: row.updateTime ?? '2026-12-01 10:00:00',
          businessNo: null,
          version: 2,
          status: null,
          taskNodeName: null,
          taskAssignee: null,
          workflowInstanceId: null,
        },
        deleted: false,
        rev: 1,
      });
    }
  });
}

function setFormalUnique(unique: boolean): void {
  updateState((draft) => {
    const ledger = draft.ledgers.find((item) => item.id === 'L1');
    const version = ledger?.versions.find(
      (item) => item.version === ledger.currentVersion,
    );
    const field = version?.snapshot.form.fields[NAME];
    if (field && (field.type === 'text' || field.type === 'textarea')) {
      field.unique = unique;
    }
  });
}

function openWangwuDedupe(): void {
  updateState((draft) => {
    draft.demo.currentUserId = 'u-wangwu';
    const role = draft.platform.roles.find((item) => item.id === 'r-biz-dept');
    if (role) {
      role.consolePerms.dedupe = true;
    }
  });
}

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

function recordOf(id: string): LedgerRecord {
  const found = getState().records.find((item) => item.id === id);
  if (!found) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return found;
}

/** 两组历史重复：甲组两条都属动力车间；乙组一条动力车间、一条设备部。 */
function seedTwoGroups(): void {
  // 清掉种子里自带的一对同名记录，保证本用例只有构造出来的两组重复。
  updateState((draft) => {
    for (const item of draft.records) {
      if (item.id === '10013' || item.id === '10014') {
        item.values[NAME] = `历史记录${item.id}`;
      }
    }
  });
  setFormalUnique(true);
  addRecords([
    {
      id: '90001',
      name: '重复组甲',
      area: 'oi-area-lng',
      creator: 'u-wangwu',
      dept: 'd-power',
      updateTime: '2026-12-01 10:00:00',
    },
    {
      id: '90002',
      name: '重复组甲',
      area: 'oi-area-lng',
      creator: 'u-wangwu',
      dept: 'd-power',
      updateTime: '2026-12-01 10:00:00',
    },
    {
      id: '90003',
      name: '重复组乙',
      area: 'oi-area-gas',
      creator: 'u-wangwu',
      dept: 'd-power',
      updateTime: '2026-12-03 10:00:00',
    },
    {
      id: '90004',
      name: '重复组乙',
      area: 'oi-area-gas',
      creator: 'u-lisi',
      dept: 'd-equip',
      updateTime: '2026-12-02 10:00:00',
    },
  ]);
}

beforeEach(() => {
  __resetStoreForTest();
  switchUser('u-zhangsan');
});

describe('listDuplicateGroups（PRD 5.3 查询）', () => {
  it('张三看到两组，组内按最近更新时间、记录 ID 倒序', async () => {
    seedTwoGroups();
    const groups = await ledgerService.listDuplicateGroups('L1', NAME);
    expect(groups).toHaveLength(2);
    const first = groups.find((group) => group.value === '重复组甲');
    const second = groups.find((group) => group.value === '重复组乙');
    expect(first?.hasOutOfScope).toBe(false);
    expect(first?.records.map((item) => item.id)).toEqual(['90002', '90001']);
    expect(second?.records.map((item) => item.id)).toEqual(['90003', '90004']);
    expect(second?.hasOutOfScope).toBe(false);
  });

  it('王五只看到本部门的组，权限外重复只给提示组', async () => {
    seedTwoGroups();
    openWangwuDedupe();
    const groups = await ledgerService.listDuplicateGroups('L1', NAME);
    const visibleGroups = groups.filter((group) => group.records.length > 0);
    expect(visibleGroups).toHaveLength(1);
    expect(visibleGroups[0].value).toBe('重复组甲');
    expect(visibleGroups[0].hasOutOfScope).toBe(false);
    const hint = groups.filter((group) => group.records.length === 0);
    expect(hint).toHaveLength(1);
    expect(hint[0].hasOutOfScope).toBe(true);
  });

  it('关键词只检索展示列，过滤后仍 ≥2 条的组才返回', async () => {
    seedTwoGroups();
    const matched = await ledgerService.listDuplicateGroups(
      'L1',
      NAME,
      'LNG罐区',
    );
    expect(matched).toHaveLength(1);
    expect(matched[0].value).toBe('重复组甲');
    expect(matched[0].records).toHaveLength(2);

    const onlyOne = await ledgerService.listDuplicateGroups(
      'L1',
      NAME,
      '90001',
    );
    expect(onlyOne).toHaveLength(0);
  });

  it('无 dedupe 权限时 FORBIDDEN', async () => {
    seedTwoGroups();
    switchUser('u-wangwu');
    const error = await capture(ledgerService.listDuplicateGroups('L1', NAME));
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe(FORBIDDEN_MESSAGE);
  });
});

describe('purgeDuplicateRecords（PRD 5.3 永久删除）', () => {
  function addPurgePair(): void {
    setFormalUnique(true);
    addRecords([
      {
        id: '91001',
        name: '待清理重复',
        area: 'oi-area-lng',
        creator: 'u-zhangsan',
        dept: 'd-it',
      },
      {
        id: '91002',
        name: '待清理重复',
        area: 'oi-area-lng',
        creator: 'u-zhangsan',
        dept: 'd-it',
      },
    ]);
    updateState((draft) => {
      const rows: DetailRow[] = ['dr-1', 'dr-2'].map((id, index) => ({
        id,
        recordId: '91001',
        fieldId: 'fld-l1-detail',
        cells: {},
        order: index,
        deleted: false,
        updatedAt: '2026-12-01 10:00:00',
      }));
      draft.detailRows.push(...rows);
    });
  }

  it('成功后主记录与明细被物理删除', async () => {
    addPurgePair();
    await ledgerService.purgeDuplicateRecords('L1', ['91001', '91002']);
    expect(
      getState().records.some(
        (item) => item.id === '91001' || item.id === '91002',
      ),
    ).toBe(false);
    expect(getState().detailRows.some((row) => row.recordId === '91001')).toBe(
      false,
    );
  });

  it('所选记录已删除：CONFLICT「所选记录已变更…」，一条都没删', async () => {
    addPurgePair();
    updateState((draft) => {
      const target = draft.records.find((item) => item.id === '91002');
      if (target) {
        target.deleted = true;
      }
    });
    const error = await capture(
      ledgerService.purgeDuplicateRecords('L1', ['91001', '91002']),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe(CHANGED_MESSAGE);
    expect(recordOf('91001').deleted).toBe(false);
  });

  it('所选记录已不再重复：CONFLICT「重复状态已变化…」，一条都没删', async () => {
    addPurgePair();
    updateState((draft) => {
      const target = draft.records.find((item) => item.id === '91002');
      if (target) {
        target.values[NAME] = '已改名的巡检点';
      }
    });
    const error = await capture(
      ledgerService.purgeDuplicateRecords('L1', ['91001', '91002']),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe(STATUS_CHANGED_MESSAGE);
    expect(recordOf('91001').deleted).toBe(false);
    expect(recordOf('91002').deleted).toBe(false);
  });

  it('无 dedupe 权限：FORBIDDEN，一条都没删', async () => {
    addPurgePair();
    switchUser('u-wangwu');
    const error = await capture(
      ledgerService.purgeDuplicateRecords('L1', ['91001', '91002']),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe(FORBIDDEN_MESSAGE);
    expect(recordOf('91001').deleted).toBe(false);
  });

  it('数据权限外的记录：FORBIDDEN，整批不删', async () => {
    addPurgePair();
    openWangwuDedupe();
    const error = await capture(
      ledgerService.purgeDuplicateRecords('L1', ['91001']),
    );
    expect(error.code).toBe('FORBIDDEN');
    expect(error.message).toBe(FORBIDDEN_MESSAGE);
    expect(recordOf('91001').deleted).toBe(false);
  });
});

describe('发布不扫描历史重复（PRD 5.3 改版与历史数据）', () => {
  it('开启唯一性并发布后，历史重复记录保留', async () => {
    addRecords([
      {
        id: '92001',
        name: '发布前重复',
        creator: 'u-zhangsan',
        dept: 'd-it',
      },
      {
        id: '92002',
        name: '发布前重复',
        creator: 'u-zhangsan',
        dept: 'd-it',
      },
    ]);

    const workbench = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(workbench.snapshot);
    const field = snapshot.form.fields[NAME];
    if (field && (field.type === 'text' || field.type === 'textarea')) {
      field.unique = true;
    }
    const saved = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: workbench.draftRev,
    });
    const published = await ledgerService.publish({
      ledgerId: 'L1',
      baseDraftRev: saved.ledger.draftRev,
      note: '开启巡检点名称唯一性',
    });

    expect(published.version).toBe(3);
    const ledger = getState().ledgers.find((item) => item.id === 'L1');
    expect(ledger?.currentVersion).toBe(3);
    expect(recordOf('92001').deleted).toBe(false);
    expect(recordOf('92002').deleted).toBe(false);

    const groups = await ledgerService.listDuplicateGroups('L1', NAME);
    expect(groups.map((group) => group.value)).toContain('发布前重复');
  });
});
