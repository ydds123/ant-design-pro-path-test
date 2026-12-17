import { ledgerService } from '../../service';
import { __resetStoreForTest } from '../../store';
import { nowStr } from '../../time';
import type { ConfigSnapshot } from '../../types';
import { insertField } from '../canvasOps';
import { createEmptySnapshot } from '../draftDefaults';
import { createField } from '../fieldFactory';

describe('表单设计器与 service 集成（PRD 3.3）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('13. 新建台账建表后加入单行文本并保存草稿：字段建列成功', async () => {
    const snapshot = createEmptySnapshot('w-equip-mgr');
    snapshot.menu.name = '设备管理台账';
    snapshot.menu.webIcon = 'BuildOutlined';

    const created = await ledgerService.saveDraft({
      ledgerId: null,
      snapshot,
      baseDraftRev: 0,
    });
    expect(created.ledger.tableStatus).toBe('ready');
    expect(created.tableCreated).toBe('created');

    const draft = created.ledger.draft;
    expect(draft).not.toBeNull();
    const field = createField('text', {
      id: 'fld-t04-text',
      name: '单行文本',
      now: nowStr(),
    });
    const base = draft as ConfigSnapshot;
    const withField: ConfigSnapshot = {
      ...base,
      form: insertField(base.form, field, { canvasIndex: 0 }).form,
    };

    const saved = await ledgerService.saveDraft({
      ledgerId: created.ledger.id,
      snapshot: withField,
      baseDraftRev: created.ledger.draftRev,
    });

    const savedField = saved.ledger.draft?.form.fields['fld-t04-text'];
    expect(savedField?.binding).toMatchObject({
      kind: 'column',
      columnStatus: 'ready',
    });
    if (savedField?.binding.kind === 'column') {
      expect(savedField.binding.column).toMatch(/^f_[0-9a-f]{6}_\d{13}$/);
    }
  });
});
