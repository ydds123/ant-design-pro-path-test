import {
  currentSnapshotOf,
  pendingDeleteImpacts,
} from '../../../engine/rules/publishPreview';
import { createSeedState } from '../../../engine/seed';
import {
  DELETE_FIELD_CONFIRM_MESSAGE,
  deleteFieldImpactText,
} from '../deleteConfirm';

describe('删除字段确认框影响清单（Q06-4 / UX1 1.5-4）', () => {
  it('有记录值字段的二次确认文案与影响清单格式和发布确认框一致', () => {
    expect(DELETE_FIELD_CONFIRM_MESSAGE).toContain('保存并发布后');
    expect(
      deleteFieldImpactText('检修设备', ['表单', '列表', '筛选', '流程']),
    ).toBe('检修设备：影响 表单、列表、筛选、流程');
  });

  it('待删除字段的影响清单由 pendingDeleteImpacts 计算，包含被流程引用', () => {
    const seed = createSeedState();
    const l4 = seed.ledgers.find((ledger) => ledger.id === 'L4');
    if (!l4) {
      throw new Error('缺少种子台账 L4');
    }
    const snapshot = currentSnapshotOf(l4);
    if (!snapshot) {
      throw new Error('缺少 L4 正式版配置');
    }
    const impacts = pendingDeleteImpacts(snapshot, 'fld-l4-device');
    expect(impacts).toContain('表单');
    expect(deleteFieldImpactText('检修设备', impacts)).toContain(
      '检修设备：影响 表单',
    );
    // 若字段被流程引用，影响清单含「流程」。
    const referenced = pendingDeleteImpacts(snapshot, 'fld-l4-create-dept');
    expect(referenced).toContain('流程');
  });
});
