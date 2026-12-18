import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { ConfigSnapshot } from '../../types';
import { createField } from '../fieldFactory';

const L1_NAME = 'fld-l1-name';
const L1_AREA = 'fld-l1-area';
const L1_CYCLE = 'fld-l1-cycle';
const L1_START = 'fld-l1-start';

const L3 = {
  desc: 'fld-l3-desc',
  registrar: 'fld-l3-registrar',
  registerDate: 'fld-l3-register-date',
  level: 'fld-l3-hazard-level',
  rectifyMode: 'fld-l3-rectify-mode',
  rectifyDate: 'fld-l3-rectify-date',
} as const;

function l1Values() {
  return {
    [L1_NAME]: '新增巡检点',
    [L1_AREA]: [{ sourceId: 'src-area', id: 'oi-area-lng', label: 'LNG罐区' }],
    [L1_CYCLE]: [{ sourceId: 'src-cycle', id: 'oi-cycle-day', label: '每日' }],
    [L1_START]: '2026-12-10',
  };
}

function capture(promise: Promise<unknown>): Promise<ServiceError> {
  return promise.then(
    () => {
      throw new Error('应当抛出 ServiceError');
    },
    (error: ServiceError) => error,
  );
}

/** 打开工作台、改草稿、保存并发布，返回发布后的台账。 */
async function publishEdited(
  ledgerId: string,
  mutate: (snapshot: ConfigSnapshot) => void,
) {
  const data = await ledgerService.openWorkbench({ mode: 'edit', ledgerId });
  mutate(data.snapshot);
  const saved = await ledgerService.saveDraft({
    ledgerId,
    snapshot: data.snapshot,
    baseDraftRev: data.draftRev,
  });
  return ledgerService.publish({
    ledgerId,
    baseDraftRev: saved.ledger.draftRev,
    note: `T12 测试发布 ${ledgerId}`,
  });
}

beforeEach(() => {
  __resetStoreForTest();
  updateState((draft) => {
    draft.demo.currentUserId = 'u-zhangsan';
  });
});

describe('saveRecord 集成：单据编号（PRD 5.2）', () => {
  it('L1 加单据编号并发布后新增取号，编辑后编号不变', async () => {
    let serialFieldId = '';
    await publishEdited('L1', (snapshot) => {
      const field = createField('serialNo', {
        id: 'fld-l1-serial',
        name: '单据编号',
        now: '2026-12-10 10:00:00',
      });
      if (field.type !== 'serialNo') {
        throw new Error('单据编号字段类型错误');
      }
      field.prefix = 'XJ-';
      serialFieldId = field.id;
      snapshot.form.fields[field.id] = field;
      const group = snapshot.form.canvas.find((node) => node.kind === 'group');
      if (!group || group.kind !== 'group') {
        throw new Error('L1 草稿缺少分组');
      }
      group.fieldIds.push(field.id);
    });

    const first = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values(),
      terminal: 'web',
    });
    const second = await ledgerService.saveRecord({
      ledgerId: 'L1',
      values: l1Values(),
      terminal: 'web',
    });
    expect(first.sys.businessNo).toMatch(/^XJ-\d{8}001$/);
    expect(second.sys.businessNo).toMatch(/^XJ-\d{8}002$/);
    expect(first.sys.businessNo?.slice(3, 11)).toBe(
      second.sys.businessNo?.slice(3, 11),
    );

    const edited = await ledgerService.saveRecord({
      ledgerId: 'L1',
      recordId: first.id,
      baseRev: first.rev,
      values: { ...l1Values(), [L1_NAME]: '改名的巡检点' },
      terminal: 'web',
    });
    expect(edited.sys.businessNo).toBe(first.sys.businessNo);
    expect(serialFieldId).not.toBe('');
  });
});

describe('saveRecord 集成：日期比较（PRD 5.4）', () => {
  it('L3 发布后保存整改日期早于登记日期的记录 → VALIDATION，定位整改日期', async () => {
    await publishEdited('L3', () => {
      // 使用种子草稿原样发布。
    });
    const ledger = getState().ledgers.find((item) => item.id === 'L3');
    expect(ledger?.currentVersion).toBe(1);

    const error = await capture(
      ledgerService.saveRecord({
        ledgerId: 'L3',
        values: {
          [L3.desc]: '罐区围堰破损',
          [L3.registrar]: '张三',
          [L3.registerDate]: '2026-12-10',
          [L3.level]: [
            {
              sourceId: 'custom:fld-l3-hazard-level',
              id: 'co-l3-general',
              label: '一般隐患',
            },
          ],
          [L3.rectifyMode]: [
            { sourceId: 'src-rectify', id: 'oi-rc-due', label: '限期整改' },
          ],
          [L3.rectifyDate]: '2026-12-01',
        },
        terminal: 'web',
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toContainEqual({
      tab: 'form',
      target: L3.rectifyDate,
      message: '整改日期不能早于登记日期',
    });
  });

  it('整改日期晚于登记日期时保存成功', async () => {
    await publishEdited('L3', () => {});
    const saved = await ledgerService.saveRecord({
      ledgerId: 'L3',
      values: {
        [L3.desc]: '罐区围堰破损',
        [L3.registrar]: '张三',
        [L3.registerDate]: '2026-12-10',
        [L3.level]: [
          {
            sourceId: 'custom:fld-l3-hazard-level',
            id: 'co-l3-general',
            label: '一般隐患',
          },
        ],
        [L3.rectifyMode]: [
          { sourceId: 'src-rectify', id: 'oi-rc-due', label: '限期整改' },
        ],
        [L3.rectifyDate]: '2026-12-11',
      },
      terminal: 'web',
    });
    expect(saved.values[L3.rectifyDate]).toBe('2026-12-11');
  });
});
