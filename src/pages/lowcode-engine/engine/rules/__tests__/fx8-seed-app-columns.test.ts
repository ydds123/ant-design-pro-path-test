import { createSeedState } from '../../seed';
import { appCardColumns } from '../appCard';
import { fieldName } from '../listColumns';

describe('种子 L4 的 APP 卡片列（FX8 UX1-5）', () => {
  it('主标题是检修设备，副标题依次为检修等级、计划日期、创建部门、创建人，不含状态', () => {
    const seed = createSeedState();
    const l4 = seed.ledgers.find((item) => item.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('种子缺少 L4');
    }
    const { title, subtitles } = appCardColumns(snapshot.list, snapshot.form);
    if (!title) {
      throw new Error('L4 缺少 APP 主标题');
    }
    expect(fieldName(title.ref, snapshot.form)).toBe('检修设备');
    const labels = subtitles.map((column) =>
      fieldName(column.ref, snapshot.form),
    );
    expect(labels).toEqual(['检修等级', '计划日期', '创建部门', '创建人']);
    expect(subtitles).toHaveLength(4);
    expect(
      subtitles.some(
        (column) => column.ref.kind === 'system' && column.ref.key === 'status',
      ),
    ).toBe(false);
  });
});
