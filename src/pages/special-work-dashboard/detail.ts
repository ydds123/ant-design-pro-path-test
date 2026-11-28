/**
 * 明细列表的列定义与条件标签。
 *
 * 列定义只写一遍：表格、导出、条件标签都读它，
 * 列宽 / 标签色 / 展示文案改一处即可（模板里最容易出现的漂移就是这两份各写一份）。
 *
 * 列字段与《特殊作业看板-作业与报警详情列表字段方案》v0.2 §3.2 / §4.2 一一对应；
 * 字段来源全部是系统默认字段与系统内部字段，`field_source=2` 的自定义字段不在其中。
 */

import {
  alarmStatusOf,
  alarmTypeText,
  applicationUnitOf,
  workKindOf,
  workTickets,
} from './model';
import type {
  AlarmCriteria,
  AlarmRecord,
  AlarmStatus,
  WorkCriteria,
  WorkTicket,
} from './types';
import { kindLabel, priorityLabel, terminationSubsetOfStatus } from './types';

export interface DetailColumn<T> {
  key: string;
  title: string;
  value: (row: T) => string;
  /** 列宽（px）；限宽 + 换行，不省略内容 */
  width?: number;
  /** 枚举列：返回值是标签色，返回 undefined 走中性灰 */
  tag?: (value: string, row: T) => string | undefined;
}

/** 状态类字段的语义色：要人处理的橙、已完成的绿、跳过或常态的灰 */
const STATUS_COLOR: Record<string, string> = {
  待确认: '#FF7D00',
  待处理: '#FF7D00',
  待审批: '#FF7D00',
  作业中: '#165DFF',
  已预约: '#3491FA',
  待确认未消警: '#FF7D00',
  待处理未消警: '#FF7D00',
  进行中: '#165DFF',
  待签批: '#FF7D00',
  已申请: '#3491FA',
  已验收: '#00B42A',
  已取消: '#86909C',
  已关闭: '#86909C',
  已取消关闭: '#86909C',
  已终止: '#86909C',
  手动终止: '#FF7D00',
  自动终止: '#86909C',
  已处理: '#00B42A',
  已忽略: '#86909C',
  已处理未消警: '#3491FA',
  已忽略未消警: '#86909C',
  未消警: '#FF7D00',
  已消警: '#00B42A',
  紧急: '#F53F3F',
  较高: '#FF7D00',
  一般: '#86909C',
  重大: '#F53F3F',
  较大: '#FF7D00',
};

export const tagColor = (value: string) => STATUS_COLOR[value];

/** 「多人时显示首人和等N人」：列表里一行放不下整份名单，完整名单在详情里 */
const firstWithCount = (names: string[]) =>
  names.length === 0
    ? '—'
    : names.length === 1
      ? names[0]
      : `${names[0]} 等${names.length}人`;

/**
 * 作业票种类：**级别在前、类型在后**（一级动火作业、Ⅳ级高处作业），
 * 与《安全作业票种类》表逐行对得上；不分级的票种就是类型本身（受限空间作业），
 * 任务票不是作业票种类，原样显示「作业任务」。
 */
export const typeLevelText = (work: WorkTicket) =>
  work.jobTypeName === '作业任务'
    ? work.jobTypeName
    : kindLabel(workKindOf(work));

/** 报警 → 关联作业票：报警列表里的「关联作业」要显示票种全名，得回头查这张票 */
const ticketById = new Map(workTickets.map((work) => [work.id, work]));

// ---------------------------------------------------------------- 作业明细列

export const workColumns: DetailColumn<WorkTicket>[] = [
  { key: 'code', title: '作业编号', value: (r) => r.code, width: 140 },
  { key: 'workName', title: '作业内容', value: (r) => r.workName, width: 230 },
  {
    key: 'ticketType',
    title: '票据类型',
    value: typeLevelText,
    width: 140,
    tag: (_value, row) => (row.workLevel ? tagColor(row.workLevel) : undefined),
  },
  { key: 'area', title: '作业区域', value: (r) => r.areaName, width: 110 },
  {
    key: 'applicationUnit',
    title: '申请单位',
    value: applicationUnitOf,
    width: 170,
  },
  {
    key: 'planStart',
    title: '计划开始时间',
    value: (r) => r.planStartTime,
    width: 150,
  },
  {
    key: 'planEnd',
    title: '计划结束时间',
    value: (r) => r.planEndTime,
    width: 150,
  },
  { key: 'phase', title: '作业阶段', value: (r) => r.phase, width: 120 },
  {
    key: 'workStatus',
    title: '作业状态',
    value: (r) => r.workStatus,
    width: 110,
    tag: (value) => tagColor(value),
  },
  {
    key: 'supervisors',
    title: '作业负责人',
    value: (r) => firstWithCount(r.supervisors),
    width: 110,
  },
];

// ---------------------------------------------------------------- 报警明细列

export const alarmColumns: DetailColumn<AlarmRecord>[] = [
  {
    key: 'alarmTime',
    title: '报警时间',
    value: (r) => r.alarmTime,
    width: 150,
  },
  {
    key: 'alarmType',
    title: '报警类型',
    value: alarmTypeText,
    width: 170,
  },
  {
    key: 'work',
    title: '关联作业',
    value: (r) => {
      // 票种用全名（一级动火作业），与作业明细、筛选树、导出说明同一套叫法
      const ticket = ticketById.get(r.workId);
      const kind = ticket
        ? kindLabel(workKindOf(ticket))
        : r.workPermitCategory;
      return `${r.workCode}｜${kind}`;
    },
    width: 190,
  },
  { key: 'area', title: '作业区域', value: (r) => r.areaName, width: 110 },
  { key: 'content', title: '报警内容', value: (r) => r.content, width: 260 },
  {
    key: 'priority',
    title: '报警优先级',
    // 展示名与人员定位看板一致（一级紧急 / 二级重要 / 三级一般），取值仍是原始枚举
    value: (r) => priorityLabel(r.priority),
    width: 110,
    tag: (_value, row) => tagColor(row.priority),
  },
  {
    key: 'status',
    title: '报警状态',
    value: (r) => alarmStatusOf(r) as AlarmStatus,
    width: 130,
    tag: (value) => tagColor(value),
  },
  {
    key: 'responseDept',
    title: '责任部门',
    value: (r) => r.responseDept,
    width: 120,
  },
];

/** 报警展开区：按「确认 — 处理 — 消警」的顺序读，与业务链路一致 */
export const alarmExpandGroups = (record: AlarmRecord) => [
  {
    phase: '确认',
    fields: [
      { label: '确认状态', value: record.confirmStatus },
      { label: '确认人', value: record.confirmer || '—' },
      { label: '确认时间', value: record.confirmTime || '—' },
    ],
  },
  {
    phase: '处理',
    fields: [
      { label: '处理状态', value: record.handleStatus },
      { label: '处理人', value: record.handler || '—' },
      { label: '处理时间', value: record.handleTime || '—' },
      { label: '处理说明', value: record.handleNote || '—' },
    ],
  },
  {
    phase: '消警',
    fields: [
      { label: '消警状态', value: record.cancelStatus },
      { label: '消警时间', value: record.cancelTime || '—' },
      {
        label: '原始报警状态',
        value: `${record.confirmStatus} / ${record.handleStatus}`,
      },
    ],
  },
];

/** 作业展开区（子票已经由树形行承担，这里补任务票与承包商判定依据） */
export const workExpandGroups = (work: WorkTicket) => [
  {
    phase: '票据',
    fields: [
      { label: '作业阶段', value: work.phase },
      { label: '作业状态', value: work.workStatus },
      { label: '审批流程', value: work.workflowName },
      { label: '当前审批节点', value: work.currentApprover || '—' },
    ],
  },
  {
    phase: '人员',
    fields: [
      { label: '申请人', value: work.applicant },
      { label: '监护人', value: work.guardian || '—' },
      {
        label: '作业人员',
        value: work.workers
          .map((worker) =>
            worker.isContractor
              ? `${worker.name}（${worker.company}）`
              : worker.name,
          )
          .join('、'),
      },
      {
        label: '人员性质',
        value: work.isContractor ? '承包商' : '内部人员',
      },
    ],
  },
  {
    phase: '时间',
    fields: [
      { label: '申请时间', value: work.applicationTime || '—' },
      { label: '计划开始时间', value: work.planStartTime || '—' },
      { label: '计划结束时间', value: work.planEndTime || '—' },
      { label: '实际开始时间', value: work.actualStartTime || '—' },
      { label: '实际结束时间', value: work.actualEndTime || '—' },
    ],
  },
];

// ---------------------------------------------------------------- 条件标签

export interface ConditionTag {
  /** 条件所在维度：清掉标签时按它把条件从请求里删掉 */
  key: string;
  label: string;
  value: string;
}

const join = (values?: string[]) => (values ?? []).join('、');

/**
 * 把穿透条件摊成「可取消的条件标签」。
 * 时间范围不在这里出现：它是看板当前的统计区间，属于上下文而不是被点出来的条件。
 */
export function conditionTags(
  criteria: WorkCriteria | AlarmCriteria,
): ConditionTag[] {
  const tags: ConditionTag[] = [];
  const work = criteria as WorkCriteria;
  const alarm = criteria as AlarmCriteria;
  if (work.kinds?.length)
    tags.push({
      key: 'kinds',
      label: '作业票类型',
      value: work.kinds.map((kind) => kindLabel(kind)).join('、'),
    });
  if (work.riskLevels?.length)
    tags.push({
      key: 'riskLevels',
      label: '风险等级',
      value: join(work.riskLevels),
    });
  if (work.workStatuses?.length)
    tags.push({
      key: 'workStatuses',
      label: '终止方式',
      value: work.workStatuses
        .map((status) => terminationSubsetOfStatus(status)?.label ?? status)
        .join('、'),
    });
  if (work.lifecycleStatuses?.length)
    tags.push({
      key: 'lifecycleStatuses',
      label: '作业状态',
      value: join(work.lifecycleStatuses),
    });
  if (work.applicantUnits?.length)
    tags.push({
      key: 'applicantUnits',
      label: '申请单位',
      value: join(work.applicantUnits),
    });
  if (alarm.alarmTypes?.length)
    tags.push({
      key: 'alarmTypes',
      label: '报警类型',
      value: join(alarm.alarmTypes),
    });
  if (alarm.priorities?.length)
    tags.push({
      key: 'priorities',
      label: '报警优先级',
      value: join(alarm.priorities),
    });
  if (alarm.statuses?.length)
    tags.push({
      key: 'statuses',
      label: '报警状态',
      value: join(alarm.statuses),
    });
  if (alarm.responseDepts?.length)
    tags.push({
      key: 'responseDepts',
      label: '责任部门',
      value: join(alarm.responseDepts),
    });
  if (alarm.areas?.length || work.areas?.length)
    tags.push({
      key: 'areas',
      label: '作业区域',
      value: join(alarm.areas ?? work.areas),
    });
  if (alarm.unhandledOnly)
    tags.push({ key: 'unhandledOnly', label: '报警口径', value: '未处置' });
  if (alarm.dateRange)
    tags.push({
      key: 'dateRange',
      label: '统计时段',
      value: `${alarm.dateRange[0]} ~ ${alarm.dateRange[1]}`,
    });
  return tags;
}

/** 去掉某个条件后的新条件（条件标签上的 × 用） */
export function withoutTag<T extends WorkCriteria | AlarmCriteria>(
  criteria: T,
  key: string,
): T {
  const next = { ...criteria } as Record<string, unknown>;
  delete next[key];
  return next as T;
}
