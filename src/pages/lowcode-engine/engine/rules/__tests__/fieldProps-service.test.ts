import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ServiceError } from '../../serviceContract';
import { __resetStoreForTest } from '../../store';

async function capture(promise: Promise<unknown>): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    return error as ServiceError;
  }
  throw new Error('应当抛出 ServiceError');
}

describe('字段属性与保存草稿的集成（PRD 2.3、3.3）', () => {
  beforeEach(() => {
    __resetStoreForTest();
  });

  it('11. 备注字数限制 3000 被拦截，改回 512 后保存成功并能读回', async () => {
    const data = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const snapshot = deepClone(data.snapshot);
    const note = Object.values(snapshot.form.fields).find(
      (field) => field.name === '备注',
    );
    if (!note || note.type !== 'textarea') {
      throw new Error('L1 种子应有「备注」多行文本字段');
    }

    note.maxLength = 3000;
    const error = await capture(
      ledgerService.saveDraft({
        ledgerId: 'L1',
        snapshot,
        baseDraftRev: data.draftRev,
      }),
    );
    expect(error.code).toBe('VALIDATION');
    expect(error.issues).toEqual([
      {
        tab: 'form',
        target: note.id,
        message: '请输入 1–2000 的整数',
      },
    ]);

    note.maxLength = 512;
    note.defaultValue = '已点检';
    const result = await ledgerService.saveDraft({
      ledgerId: 'L1',
      snapshot,
      baseDraftRev: data.draftRev,
    });
    expect(result.ledger.draftRev).toBe(data.draftRev + 1);

    const reopened = await ledgerService.openWorkbench({
      mode: 'edit',
      ledgerId: 'L1',
    });
    const reopenedNote = reopened.snapshot.form.fields[note.id];
    expect(reopenedNote?.type).toBe('textarea');
    if (reopenedNote?.type === 'textarea') {
      expect(reopenedNote.maxLength).toBe(512);
      expect(reopenedNote.defaultValue).toBe('已点检');
    }
  });
});
