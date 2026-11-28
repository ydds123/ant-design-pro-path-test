/**
 * 数据导出（Excel）：**当前看板筛选条件下的**作业票 + 报警记录，字段用数据文件的全量业务字段。
 *
 * 行：跟随看板已应用的筛选条件——时间字段 + 统计区间 + 作业票类型 / 区域 / 状态 / 申请单位，
 * 报警侧再叠加报警类型 / 优先级 / 责任部门，与页面上的数字同一口径（作业票只算子票与单票）。
 * 列：数据文件里的业务字段一个不少，但**内部字段不导出**——记录 ID、来源主键、票据形态、
 * 风险等级、人员性质、字段来源（报警侧：记录 ID、关联作业 ID、字段来源）。
 *
 * 所以这里单独维护列定义，不复用 `detail.ts` 的展示列：那边只是看板要用的 9 列 / 8 列。
 *
 * 工作簿结构：`作业票` + `报警记录` + `说明`（统计区间、筛选条件、记录数、字段说明、导出时间）。
 *
 * exceljs 体积不小，和 `xlsx.ts` 一样走**动态 import**：点导出时才加载。
 */
import { filterAlarms, filterWorks } from './model';
import type { AlarmRecord, DashboardFilter, Worker, WorkTicket } from './types';
import {
  kindLabel,
  priorityLabel,
  terminationSubsetOfStatus,
  workDateFieldLabel,
} from './types';
import type { ExcelJsModule } from './xlsx';

type Workbook = InstanceType<ExcelJsModule['Workbook']>;

/** 数据文件列：`key` 与 JSON 字段名一致，方便核对字段有没有漏 */
export interface DataColumn<T> {
  key: string;
  title: string;
  width: number;
  value: (row: T) => string | number;
}

const joinText = (values: string[]) => values.join('、');

const workerText = (worker: Worker) =>
  `${worker.name}（${worker.company}${worker.isContractor ? '·承包商' : '·本厂'}）`;

/** 列表条件写进说明：空数组 = 不限 */
const listText = (values: string[]) =>
  values.length > 0 ? values.join('、') : '全部';

/** 不导出的内部字段（作业票）：与产品确认过的口径 */
export const WORK_EXCLUDED_KEYS = [
  'id',
  'sourceKey',
  'ticketKind',
  'riskLevel',
  'isContractor',
  'fieldSource',
] as const;

/** 不导出的内部字段（报警记录）：记录 ID 与字段来源 */
export const ALARM_EXCLUDED_KEYS = ['id', 'fieldSource'] as const;

/**
 * `work-tickets.json` 的业务字段（顺序与数据文件一致，内部字段已剔除）。
 * 字段契约见 `types.ts` 的 `WorkTicket` 注释；新增字段时这里要一起补。
 */
export const WORK_FILE_COLUMNS: DataColumn<WorkTicket>[] = [
  { key: 'code', title: '作业编号', width: 140, value: (row) => row.code },
  {
    key: 'parentId',
    title: '所属任务票',
    width: 110,
    value: (row) => row.parentId ?? '',
  },
  {
    key: 'jobTypeName',
    title: '作业票类型',
    width: 130,
    value: (row) => row.jobTypeName,
  },
  {
    key: 'workLevel',
    title: '作业级别',
    width: 90,
    value: (row) => row.workLevel,
  },
  {
    key: 'workName',
    title: '作业内容',
    width: 260,
    value: (row) => row.workName,
  },
  {
    key: 'areaName',
    title: '作业区域',
    width: 110,
    value: (row) => row.areaName,
  },
  {
    key: 'workUnitName',
    title: '作业单位',
    width: 130,
    value: (row) => row.workUnitName,
  },
  {
    key: 'applicantDeptName',
    title: '申请部门（申请单位）',
    width: 160,
    value: (row) => row.applicantDeptName,
  },
  {
    key: 'applicant',
    title: '申请人',
    width: 90,
    value: (row) => row.applicant,
  },
  {
    key: 'applicationTime',
    title: '申请时间',
    width: 150,
    value: (row) => row.applicationTime,
  },
  {
    key: 'planStartTime',
    title: '计划开始时间',
    width: 150,
    value: (row) => row.planStartTime,
  },
  {
    key: 'planEndTime',
    title: '计划结束时间',
    width: 150,
    value: (row) => row.planEndTime,
  },
  {
    key: 'actualStartTime',
    title: '实际开始时间',
    width: 150,
    value: (row) => row.actualStartTime,
  },
  {
    key: 'actualEndTime',
    title: '实际结束时间',
    width: 150,
    value: (row) => row.actualEndTime,
  },
  {
    key: 'phase',
    title: '作业阶段',
    width: 110,
    value: (row) => row.phase,
  },
  {
    key: 'workStatus',
    title: '作业状态',
    width: 100,
    value: (row) => row.workStatus,
  },
  {
    key: 'supervisors',
    title: '作业负责人',
    width: 130,
    value: (row) => joinText(row.supervisors),
  },
  {
    key: 'guardian',
    title: '监护人',
    width: 90,
    value: (row) => row.guardian,
  },
  {
    key: 'workers',
    title: '作业人员',
    width: 320,
    value: (row) => row.workers.map(workerText).join('、'),
  },
  {
    key: 'workflowName',
    title: '审批流程',
    width: 160,
    value: (row) => row.workflowName,
  },
  {
    key: 'currentApprover',
    title: '当前审批节点',
    width: 120,
    value: (row) => row.currentApprover,
  },
];

/** `alarm-records.json` 的业务字段（顺序与数据文件一致，内部字段已剔除） */
export const ALARM_FILE_COLUMNS: DataColumn<AlarmRecord>[] = [
  {
    key: 'alarmTime',
    title: '报警时间',
    width: 150,
    value: (row) => row.alarmTime,
  },
  {
    key: 'alarmType',
    title: '报警类型',
    width: 140,
    value: (row) => row.alarmType,
  },
  {
    key: 'businessModule',
    title: '业务模块',
    width: 130,
    value: (row) => row.businessModule,
  },
  {
    key: 'priority',
    title: '报警优先级',
    width: 100,
    value: (row) => row.priority,
  },
  {
    key: 'workId',
    title: '关联作业 ID',
    width: 110,
    value: (row) => row.workId,
  },
  {
    key: 'workCode',
    title: '关联作业编号',
    width: 140,
    value: (row) => row.workCode,
  },
  {
    key: 'workPermitCategory',
    title: '关联作业票类型',
    width: 140,
    value: (row) => row.workPermitCategory,
  },
  {
    key: 'areaName',
    title: '作业区域',
    width: 110,
    value: (row) => row.areaName,
  },
  {
    key: 'content',
    title: '报警内容',
    width: 320,
    value: (row) => row.content,
  },
  {
    key: 'confirmStatus',
    title: '确认状态',
    width: 100,
    value: (row) => row.confirmStatus,
  },
  {
    key: 'confirmer',
    title: '确认人',
    width: 90,
    value: (row) => row.confirmer,
  },
  {
    key: 'confirmTime',
    title: '确认时间',
    width: 150,
    value: (row) => row.confirmTime,
  },
  {
    key: 'handleStatus',
    title: '处理状态',
    width: 100,
    value: (row) => row.handleStatus,
  },
  {
    key: 'handler',
    title: '处理人',
    width: 90,
    value: (row) => row.handler,
  },
  {
    key: 'handleTime',
    title: '处理时间',
    width: 150,
    value: (row) => row.handleTime,
  },
  {
    key: 'handleNote',
    title: '处理说明',
    width: 260,
    value: (row) => row.handleNote,
  },
  {
    key: 'cancelStatus',
    title: '消警状态',
    width: 100,
    value: (row) => row.cancelStatus,
  },
  {
    key: 'cancelTime',
    title: '消警时间',
    width: 150,
    value: (row) => row.cancelTime,
  },
  {
    key: 'responseDept',
    title: '责任部门',
    width: 120,
    value: (row) => row.responseDept,
  },
];

/** 页面列宽是 px，Excel 列宽是「默认字体下的字符数」：11px 字体下约 ÷7，兜底 8 */
const pxToChars = (px: number) => Math.max(8, Math.round(px / 7));

const DATA_ALIGNMENT = {
  horizontal: 'left',
  vertical: 'top',
  wrapText: true,
} as const;
const HEADER_ALIGNMENT = {
  horizontal: 'left',
  vertical: 'middle',
  wrapText: true,
} as const;

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** exceljs 是 CJS：动态 import 后命名空间可能在 default 上，两种形态都兜一下 */
async function loadExcelJs(): Promise<ExcelJsModule> {
  const mod = (await import('exceljs')) as
    | (ExcelJsModule & { default?: ExcelJsModule })
    | undefined;
  return mod?.default ?? (mod as ExcelJsModule);
}

export interface DataExportRows {
  /** 页面当前生效的筛选条件：导出与图上数字同一口径 */
  applied: DashboardFilter;
  /** 覆盖导出行（不给就按 applied 过滤）；只给数据来源，不再二次筛选 */
  workRows?: WorkTicket[];
  alarmRows?: AlarmRecord[];
}

/** 导出的说明表：把能复现这份数据的条件都写出来 */
export function buildExportMeta(
  applied: DashboardFilter,
  workCount: number,
  alarmCount: number,
  stamp: string,
): string[] {
  return [
    '看板：特殊作业数据看板',
    '导出范围：当前看板筛选条件下的作业票与报警记录（与页面数字同一口径）',
    `作业统计时间：${workDateFieldLabel(applied.dateField)}`,
    `统计区间：${applied.dateRange[0]} ~ ${applied.dateRange[1]}`,
    `作业票类型：${
      applied.kinds.length > 0
        ? applied.kinds.map((kind) => kindLabel(kind)).join('、')
        : '全部'
    }`,
    `作业区域：${listText(applied.areas)}`,
    `作业状态：${listText(applied.lifecycleStatuses)}`,
    ...(applied.workStatuses.length > 0
      ? [
          `终止方式：${applied.workStatuses
            .map((status) => terminationSubsetOfStatus(status)?.label ?? status)
            .join('、')}`,
        ]
      : []),
    `申请单位：${listText(applied.applicantUnits)}`,
    `报警类型：${listText(applied.alarmTypes)}`,
    `报警优先级：${
      applied.alarmPriorities.length > 0
        ? applied.alarmPriorities.map((item) => priorityLabel(item)).join('、')
        : '全部'
    }`,
    `责任部门：${listText(applied.responseDepts)}`,
    `记录数：作业票 ${workCount} 张（只算子票与单票，任务票不重复计数）；报警记录 ${alarmCount} 条`,
    '字段说明：按数据文件的全量业务字段导出；作业票不导出内部字段（记录 ID / 来源主键 / 票据形态 / 风险等级 / 人员性质 / 字段来源），报警记录不导出记录 ID / 字段来源',
    '字段边界：只用系统默认字段与系统内部字段；field_source=2 的自定义字段不在这两份数据文件里',
    `导出时间：${stamp}`,
  ];
}

/** 一份数据表：第一行表头、冻结首行、自动筛选，与明细导出的观感一致 */
function addDataSheet<T>(
  workbook: Workbook,
  name: string,
  columns: DataColumn<T>[],
  rows: T[],
) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((column) => ({
    header: column.title,
    key: column.key,
    width: pxToChars(column.width),
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = HEADER_ALIGNMENT;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of rows) {
    const values: Record<string, unknown> = {};
    for (const column of columns) values[column.key] = column.value(row);
    sheet.addRow(values).alignment = DATA_ALIGNMENT;
  }
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: columns.length },
    };
  }
  return sheet;
}

/**
 * 组一份导出工作簿（不落盘，方便单测直接断言表结构）。
 * 行数、内容由 `workRows` / `alarmRows` 决定；不给就按 `applied` 过滤。
 */
export function buildExportWorkbook(
  ExcelJS: ExcelJsModule,
  { applied, workRows, alarmRows }: DataExportRows,
) {
  const works = workRows ?? filterWorks(applied);
  const alarms = alarmRows ?? filterAlarms(applied);
  const workbook = new ExcelJS.Workbook();
  addDataSheet(workbook, '作业票', WORK_FILE_COLUMNS, works);
  addDataSheet(workbook, '报警记录', ALARM_FILE_COLUMNS, alarms);

  const notes = workbook.addWorksheet('说明');
  notes.columns = [
    { header: '项目', key: 'label', width: 20 },
    { header: '内容', key: 'value', width: 90 },
  ];
  const notesHeader = notes.getRow(1);
  notesHeader.font = { bold: true };
  notesHeader.alignment = HEADER_ALIGNMENT;

  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const meta = buildExportMeta(applied, works.length, alarms.length, stamp);
  for (const line of meta) {
    const at = line.indexOf('：');
    const added =
      at > 0
        ? notes.addRow({ label: line.slice(0, at), value: line.slice(at + 1) })
        : notes.addRow({ label: '', value: line });
    added.alignment = DATA_ALIGNMENT;
  }
  return workbook;
}

/** 组表并触发浏览器下载；返回实际导出的条数，给页面提示用 */
export async function downloadDataXlsx(applied: DashboardFilter): Promise<{
  workCount: number;
  alarmCount: number;
}> {
  const workCount = filterWorks(applied).length;
  const alarmCount = filterAlarms(applied).length;
  const workbook = buildExportWorkbook(await loadExcelJs(), { applied });
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `特殊作业数据_${applied.dateRange[1]}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return { workCount, alarmCount };
}
