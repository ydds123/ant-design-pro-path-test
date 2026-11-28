/**
 * 数据导出单测。
 *
 * 两条正确性标准：
 *   1. **行**：导出 = 当前筛选条件下的数据（作业票只算子票与单票、报警按报警条件），
 *      与页面上的数字同一口径——筛选变了导出跟着变；
 *   2. **列**：用数据文件的全量业务字段，只去掉约定不导出的内部字段。
 */
import ExcelJS from 'exceljs';
import {
  ALARM_EXCLUDED_KEYS,
  ALARM_FILE_COLUMNS,
  buildExportMeta,
  buildExportWorkbook,
  WORK_EXCLUDED_KEYS,
  WORK_FILE_COLUMNS,
} from './data-export';
import {
  alarmRecords,
  DEFAULT_FILTER,
  filterAlarms,
  filterWorks,
  workTickets,
} from './model';
import type { DashboardFilter } from './types';

const FULL_RANGE: DashboardFilter = {
  ...DEFAULT_FILTER,
  dateRange: ['2026-09-16', '2026-10-15'],
};

/** keys 是数据文件字段名；excluded 判断它是否属于「不导出」的内部字段 */
const isExcluded = (keys: readonly string[], value: string) =>
  keys.includes(value);

const columnIndex = (columns: { key: string }[], key: string) =>
  columns.findIndex((column) => column.key === key) + 1;

test('数据导出：行数跟随筛选条件（作业票只算子票与单票，报警按报警条件）', () => {
  const applied: DashboardFilter = {
    ...FULL_RANGE,
    applicantUnits: ['储运部'],
  };
  const works = filterWorks(applied);
  const alarms = filterAlarms(applied);
  // 全区间下可统计的票（子票 + 单票、申请时间落在区间内）；只看申请单位=储运部时会变小
  expect(works.length).toBeGreaterThan(0);
  expect(works.length).toBeLessThan(filterWorks(FULL_RANGE).length);
  expect(works.every((work) => work.ticketKind !== '任务票')).toBe(true);

  const workbook = buildExportWorkbook(ExcelJS, { applied });
  const workSheet = workbook.getWorksheet('作业票');
  const alarmSheet = workbook.getWorksheet('报警记录');
  if (!workSheet || !alarmSheet) throw new Error('缺少数据工作表');
  expect(workSheet.rowCount).toBe(works.length + 1);
  expect(alarmSheet.rowCount).toBe(alarms.length + 1);

  // 再换一个筛选条件，导出行数继续跟着变
  const narrowedApplied: DashboardFilter = {
    ...applied,
    areas: ['聚合装置区'],
  };
  const narrowed = buildExportWorkbook(ExcelJS, { applied: narrowedApplied });
  const narrowedWork = narrowed.getWorksheet('作业票');
  if (!narrowedWork) throw new Error('缺少作业票表');
  expect(narrowedWork.rowCount).toBe(filterWorks(narrowedApplied).length + 1);
  expect(narrowedWork.rowCount).not.toBe(workSheet.rowCount);
});

test('数据导出：全区间下任务票不计入，行数不是 83 条原始文件', () => {
  const workbook = buildExportWorkbook(ExcelJS, { applied: FULL_RANGE });
  const workSheet = workbook.getWorksheet('作业票');
  if (!workSheet) throw new Error('缺少作业票表');

  expect(workTickets).toHaveLength(83);
  expect(
    workTickets.filter((work) => work.ticketKind === '任务票'),
  ).toHaveLength(12);
  const works = filterWorks(FULL_RANGE);
  expect(works.every((work) => work.ticketKind !== '任务票')).toBe(true);
  expect(workSheet.rowCount).toBe(works.length + 1);
  // 不是把数据文件原样倒出来：任务票与区间外的记录都不在
  expect(workSheet.rowCount).not.toBe(workTickets.length + 1);
});

test('数据导出：作业票字段=数据文件全量业务字段（去掉约定的内部字段）', () => {
  const exportedKeys = WORK_FILE_COLUMNS.map((column) => column.key);
  const expectedKeys = Object.keys(workTickets[0]).filter(
    (key) => !isExcluded(WORK_EXCLUDED_KEYS, key),
  );
  expect(exportedKeys).toEqual(expectedKeys);

  const titles = WORK_FILE_COLUMNS.map((column) => column.title);
  // 内部字段不导出
  for (const title of [
    '记录 ID',
    '来源主键',
    '票据形态',
    '风险等级',
    '人员性质',
    '字段来源',
  ]) {
    expect(titles).not.toContain(title);
  }
  // 业务字段都在
  for (const title of [
    '作业编号',
    '作业内容',
    '作业票类型',
    '作业级别',
    '作业区域',
    '作业单位',
    '申请部门（申请单位）',
    '申请人',
    '计划开始时间',
    '作业人员',
    '审批流程',
  ]) {
    expect(titles).toContain(title);
  }
});

test('数据导出：报警字段=数据文件全量业务字段（去掉记录 ID / 字段来源）', () => {
  const exportedKeys = ALARM_FILE_COLUMNS.map((column) => column.key);
  const expectedKeys = Object.keys(alarmRecords[0]).filter(
    (key) => !isExcluded(ALARM_EXCLUDED_KEYS, key),
  );
  expect(exportedKeys).toEqual(expectedKeys);

  const titles = ALARM_FILE_COLUMNS.map((column) => column.title);
  expect(titles).not.toContain('记录 ID');
  expect(titles).not.toContain('字段来源');
  expect(titles).toContain('关联作业 ID');
  expect(titles).toContain('关联作业编号');
  expect(titles).toContain('报警内容');
  expect(titles).toContain('责任部门');
});

test('数据导出：单元格取数据文件的值，数组字段落成可读文本', () => {
  const works = filterWorks(FULL_RANGE);
  const workbook = buildExportWorkbook(ExcelJS, { applied: FULL_RANGE });
  const workSheet = workbook.getWorksheet('作业票');
  const alarmSheet = workbook.getWorksheet('报警记录');
  if (!workSheet || !alarmSheet) throw new Error('缺少数据工作表');

  const first = works[0];
  expect(
    workSheet.getRow(2).getCell(columnIndex(WORK_FILE_COLUMNS, 'code')).value,
  ).toBe(first.code);
  expect(
    workSheet
      .getRow(2)
      .getCell(columnIndex(WORK_FILE_COLUMNS, 'applicantDeptName')).value,
  ).toBe(first.applicantDeptName);
  expect(
    workSheet.getRow(2).getCell(columnIndex(WORK_FILE_COLUMNS, 'workers'))
      .value,
  ).toBe(
    first.workers
      .map(
        (worker) =>
          `${worker.name}（${worker.company}${worker.isContractor ? '·承包商' : '·本厂'}）`,
      )
      .join('、'),
  );

  const firstAlarm = filterAlarms(FULL_RANGE)[0];
  expect(
    alarmSheet.getRow(2).getCell(columnIndex(ALARM_FILE_COLUMNS, 'alarmTime'))
      .value,
  ).toBe(firstAlarm.alarmTime);
});

test('数据导出：说明表写清筛选条件与字段口径', () => {
  const applied: DashboardFilter = {
    ...FULL_RANGE,
    kinds: [{ workType: '动火作业', workLevel: '特级' }],
    lifecycleStatuses: ['已终止'],
    workStatuses: ['已取消'],
    applicantUnits: ['储运部'],
  };
  const meta = buildExportMeta(applied, 3, 5, '2026-10-19 18:00:00');
  const text = meta.join('\n');
  expect(text).toContain(`统计区间：${FULL_RANGE.dateRange[0]}`);
  expect(text).toContain('作业票类型：特级动火作业');
  expect(text).toContain('作业状态：已终止');
  expect(text).toContain('终止方式：手动终止');
  expect(text).toContain('申请单位：储运部');
  expect(text).toContain('记录数：作业票 3 张');
  expect(text).toContain('报警记录 5 条');
  expect(text).toContain('不导出内部字段');
  expect(text).toContain('导出时间：2026-10-19 18:00:00');
});
