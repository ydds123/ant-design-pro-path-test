import { ledgerService } from '../../service';
import { __resetStoreForTest, updateState } from '../../store';
import type { SelectField } from '../../types';

describe('H01 服务端条件默认（契约 v2.2）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('保存记录时服务端按保存后的值执行条件默认；目标在开始节点不可编辑也照写', async () => {
    updateState((draft) => {
      const ledger = draft.ledgers.find((item) => item.id === 'L4');
      const version = ledger?.versions.find(
        (item) => item.version === ledger.currentVersion,
      );
      if (!version) {
        throw new Error('缺少 L4 正式版本');
      }
      const level = version.snapshot.form.fields['fld-l4-level'];
      if (!level || level.type !== 'select') {
        throw new Error('缺少检修等级字段');
      }
      const select = level as SelectField;
      select.conditionalDefaults = [
        {
          id: 'cdr-h01-server',
          triggerOptionId: 'co-l4-major',
          assignments: [
            {
              targetFieldId: 'fld-l4-remark',
              source: { kind: 'fixed', value: '服务端默认备注' },
            },
          ],
        },
      ];
    });

    const saved = await ledgerService.saveRecord({
      ledgerId: 'L4',
      baseRev: undefined,
      values: {
        'fld-l4-device': '1号空压机',
        'fld-l4-level': [
          {
            sourceId: 'custom:fld-l4-level',
            id: 'co-l4-major',
            label: '重大',
          },
        ],
        'fld-l4-plan-date': '2026-12-31 00:00:00',
      },
      terminal: 'web',
    });
    expect(saved.values['fld-l4-remark']).toBe('服务端默认备注');

    // 已有值不覆盖
    const kept = await ledgerService.saveRecord({
      ledgerId: 'L4',
      recordId: saved.id,
      baseRev: saved.rev,
      values: {
        'fld-l4-device': '1号空压机',
        'fld-l4-level': [
          {
            sourceId: 'custom:fld-l4-level',
            id: 'co-l4-major',
            label: '重大',
          },
        ],
        'fld-l4-plan-date': '2026-12-31 00:00:00',
      },
      terminal: 'web',
    });
    expect(kept.values['fld-l4-remark']).toBe('服务端默认备注');
  });
});
