import ExcelJS from 'exceljs';
import { seedGases } from './seed';
import { buildExportMeta, buildGasWorkbook, parseGasImportRows } from './xlsx';

/** 把导出表读成「表头 → 值」的行数组，模拟导入时的解析输入 */
const toRows = (sheet: ExcelJS.Worksheet) => {
  const headers = (sheet.getRow(1).values as unknown[]).slice(1).map(String);
  const rows: Record<string, string>[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    headers.forEach((title, index) => {
      const value = row.getCell(index + 1).value;
      record[title] =
        value === null || value === undefined ? '' : String(value);
    });
    rows.push(record);
  });
  return rows;
};

describe('气体分析库导入导出', () => {
  it('导出的表头与列表字段一致，并附一张说明表', () => {
    const workbook = buildGasWorkbook(ExcelJS, {
      rows: seedGases,
      meta: buildExportMeta({ keyword: '', types: [] }, seedGases.length),
    });

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      '气体分析库',
      '说明',
    ]);
    const sheet = workbook.worksheets[0];
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual([
      '气体名称',
      'CAS号',
      '气体类型',
      '可燃判断',
      '有毒判断',
      '氧气判断',
      '最近更新时间',
    ]);
    // 首行冻结 + 自动筛选，导出的表能直接筛
    expect(sheet.views?.[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.autoFilter).toBeTruthy();
  });

  it('导出的内容能原样导回：判定依据与类型都被还原', () => {
    const workbook = buildGasWorkbook(ExcelJS, {
      rows: seedGases,
      meta: buildExportMeta({ keyword: '', types: [] }, seedGases.length),
    });

    const { items, errors } = parseGasImportRows(
      toRows(workbook.worksheets[0]),
      () => 'imported-id',
    );

    expect(errors).toEqual([]);
    expect(items).toHaveLength(seedGases.length);

    const hydrogenSulfide = items[0];
    expect(hydrogenSulfide).toMatchObject({
      name: '硫化氢',
      casNo: '7783-06-4',
      types: ['toxic'],
    });
    expect(hydrogenSulfide.toxic?.limits).toEqual({
      mac: 6.57,
      pcTwa: 26,
      pcStel: 53,
    });
    // 单位是全库配置，导入不再往气体记录里写
    expect(hydrogenSulfide.toxic).not.toHaveProperty('unit');

    const oxygen = items.find((item) => item.name === '氧气');
    expect(oxygen).toMatchObject({ types: ['oxygen'] });
    // 富氧并入氧气判断：往返后常规区间与富氧上限都要还原
    expect(oxygen?.oxygen).toEqual({
      min: { value: 19.5, inclusive: true },
      max: { value: 21, inclusive: true },
      enrichedMax: { value: 23.5, inclusive: true },
    });

    const benzene = items.find((item) => item.name === '苯');
    // 苯的下限是不包含边界，往返后要保住 <
    expect(benzene?.combustible?.lel).toEqual({
      value: 1.2,
      inclusive: false,
    });
  });

  it('缺气体名称或 CAS 号的行会被跳过并给出提示', () => {
    const { items, errors } = parseGasImportRows(
      [
        { 气体名称: '氨', CAS号: '7664-41-7', 气体类型: '有毒' },
        { 气体名称: '', 气体类型: '可燃' },
        { 气体名称: '氧气', 气体类型: '氧气' },
        { 气体名称: '氮气', CAS号: 'invalid', 气体类型: '氧气' },
      ],
      () => 'imported-id',
    );

    expect(items).toHaveLength(1);
    expect(items[0].name).toBe('氨');
    expect(errors).toEqual([
      '第 3 行：缺少气体名称',
      '第 4 行：缺少 CAS 号',
      '第 5 行：CAS 号格式形如 7783-06-4',
    ]);
  });

  it('导出里的单位取「检测单位配置」：默认可燃 ppm，改配置就换单位', () => {
    const cellAt = (sheet: ExcelJS.Worksheet, row: number, col: number) =>
      String(sheet.getRow(row).getCell(col).value ?? '');

    // 默认配置（可燃 ppm）
    const defaults = buildGasWorkbook(ExcelJS, {
      rows: seedGases,
      meta: buildExportMeta({ keyword: '', types: [] }, seedGases.length),
    });
    // 甲烷在第 3 行，可燃判断在第 4 列
    expect(cellAt(defaults.worksheets[0], 3, 4)).toBe('5≤数值≤15 ppm');

    // 换一份检测单位配置
    const units = {
      combustible: '%VOL',
      toxic: 'mg/m³',
      oxygen: '%VOL',
    };
    const custom = buildGasWorkbook(ExcelJS, {
      rows: seedGases,
      meta: buildExportMeta(
        { keyword: '', types: [] },
        seedGases.length,
        units,
      ),
      units,
    });
    const sheet = custom.worksheets[0];
    expect(cellAt(sheet, 3, 4)).toBe('5≤数值≤15 %VOL');
    // 硫化氢在第 2 行，有毒判断在第 5 列
    expect(cellAt(sheet, 2, 5)).toBe('MAC 6.57 · PC-TWA 26 · PC-STEL 53 mg/m³');
    // 说明表里写明全库共用的单位（说明表按「标签：值」拆成两列）
    const notes = custom.worksheets[1];
    const noteLabels = notes
      .getColumn(1)
      .values.map((value) => String(value ?? ''))
      .join('\n');
    const noteValues = notes
      .getColumn(2)
      .values.map((value) => String(value ?? ''))
      .join('\n');
    expect(noteLabels).toContain('检测单位配置（全库共用）');
    expect(noteValues).toContain('可燃 %VOL、有毒 mg/m³、氧气 %VOL');
  });
});
