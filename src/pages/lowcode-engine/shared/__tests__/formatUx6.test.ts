import type { AttachmentValue } from '../../engine/types';
import {
  attachmentMatchesKeyword,
  computeTableLayout,
  formatAttachmentNames,
} from '../format';

function attachment(fileName: string): AttachmentValue {
  return {
    id: `att-${fileName}`,
    fileName,
    ext: fileName.split('.').pop() ?? '',
    size: 1024,
  };
}

describe('UX6 列表显示与布局工具', () => {
  it('附件文件名以逗号分隔显示，空值显示「—」', () => {
    expect(
      formatAttachmentNames([
        attachment('整改前照片.jpg'),
        attachment('现场记录.pdf'),
      ]),
    ).toBe('整改前照片.jpg, 现场记录.pdf');
    expect(formatAttachmentNames([])).toBe('—');
    expect(formatAttachmentNames(null)).toBe('—');
    expect(formatAttachmentNames('not-array')).toBe('—');
  });

  it('附件按文件名关键字包含匹配', () => {
    const value = [
      attachment('消防泵检验报告.pdf'),
      attachment('现场照片-01.png'),
    ];
    expect(attachmentMatchesKeyword(value, '消防泵')).toBe(true);
    expect(attachmentMatchesKeyword(value, '01.png')).toBe(true);
    expect(attachmentMatchesKeyword(value, '不存在的文件')).toBe(false);
    expect(attachmentMatchesKeyword(value, '   ')).toBe(true);
    expect(attachmentMatchesKeyword(null, 'a')).toBe(false);
  });

  it('截断：1 列、5 列、20 列分别计算滚动宽度，不足时最后一列填满，超出时精确等于列宽合计', () => {
    const ops = { key: 'ops', width: 160, fixed: true };

    // 1 列：160 + 160 = 320 < 1200，数据列撑满到 1040，滚动宽度 = 容器宽度。
    const one = computeTableLayout([{ key: 'c1', width: 160 }, ops], 1200);
    expect(one.scrollWidth).toBe(1200);
    expect(one.widths.c1).toBe(1040);
    expect(one.widths.ops).toBe(160);

    // 5 列：5 × 160 + 160 = 960 < 1200，最后一列数据列加宽 240。
    const fiveColumns = Array.from({ length: 5 }, (_, index) => ({
      key: `c${index + 1}`,
      width: 160,
    }));
    const five = computeTableLayout([...fiveColumns, ops], 1200);
    expect(five.scrollWidth).toBe(1200);
    expect(five.widths.c1).toBe(160);
    expect(five.widths.c5).toBe(400);
    expect(five.widths.ops).toBe(160);

    // 20 列：20 × 160 + 160 = 3360 > 1200，滚动宽度按列宽合计精确计算。
    const twentyColumns = Array.from({ length: 20 }, (_, index) => ({
      key: `c${index + 1}`,
      width: 160,
    }));
    const twenty = computeTableLayout([...twentyColumns, ops], 1200);
    expect(twenty.scrollWidth).toBe(3360);
    expect(twenty.widths.c1).toBe(160);
    expect(twenty.widths.c20).toBe(160);
    expect(twenty.widths.ops).toBe(160);
  });

  it('固定列不参与最后一列自适应，滚动宽度按含固定列的合计精确计算', () => {
    const layout = computeTableLayout(
      [
        { key: 'b1', width: 160 },
        { key: 'b2', width: 160 },
        { key: 'flow', width: 200, fixed: true },
        { key: 'ops', width: 160, fixed: true },
      ],
      1200,
    );
    expect(layout.scrollWidth).toBe(1200);
    expect(layout.widths.b2).toBe(680);
    expect(layout.widths.flow).toBe(200);
    expect(layout.widths.ops).toBe(160);
  });
});
