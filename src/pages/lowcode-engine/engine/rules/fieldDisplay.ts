/**
 * 字段值的显示格式化（PRD 2.6、3.3、5.1）：纯函数，T10 列表单元格复用。
 */
import { DASH, fmtDate, fmtDateTime } from '../../shared/format';
import {
  DEFAULT_WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_DICT_ID,
} from '../constants';
import type {
  AttachmentValue,
  Dept,
  FieldConfig,
  FieldValue,
  ID,
  LedgerRecord,
  MapValue,
  OptionRef,
  OptionSource,
  SystemFieldKey,
  User,
} from '../types';

export interface DisplayCtx {
  users: User[];
  depts: Dept[];
  /** 台账当前正式版本号，用于「数据版本」字段 */
  currentVersion: number;
  /** 平台选项来源；用于按状态字典显示流程状态 */
  optionSources?: OptionSource[];
  /** 台账使用的状态字典 id（workflow.statusSourceId） */
  statusSourceId?: ID;
}

function isOptionRefArray(value: FieldValue | undefined): value is OptionRef[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'label' in item &&
        'id' in item,
    )
  );
}

function isAttachmentArray(
  value: FieldValue | undefined,
): value is AttachmentValue[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) => typeof item === 'object' && item !== null && 'fileName' in item,
    )
  );
}

function isMapValue(value: FieldValue | undefined): value is MapValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'points' in value
  );
}

/** 负数用 U+2212（如「−5」），与 PRD 的展示示例一致。 */
export function minusSign(text: string): string {
  return text.replace(/^-/, '\u2212');
}

/** 富文本去掉标签后的纯文本；超过 50 个字符截断并加「…」。 */
export function richTextPlainText(html: string): string {
  const text = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/g, ' ')
    .trim();
  const chars = Array.from(text);
  if (chars.length > 50) {
    return `${chars.slice(0, 50).join('')}…`;
  }
  return text;
}

/** 自定义字段的显示文本；空值返回 DASH（「—」）。 */
export function formatFieldValue(
  field: FieldConfig,
  value: FieldValue | undefined,
  _ctx: DisplayCtx,
): string {
  if (value === null || value === undefined) {
    return DASH;
  }
  switch (field.type) {
    case 'text':
    case 'textarea':
      return typeof value === 'string' && value.trim().length > 0
        ? value
        : DASH;
    case 'number': {
      if (typeof value !== 'number') {
        return DASH;
      }
      const text = minusSign(String(value));
      const unit = field.unit.trim();
      return unit.length > 0 ? `${text} ${unit}` : text;
    }
    case 'datetime':
      if (typeof value !== 'string' || value.length === 0) {
        return DASH;
      }
      return field.format === 'datetime' ? fmtDateTime(value) : fmtDate(value);
    case 'select':
    case 'categoryTree':
      if (!isOptionRefArray(value) || value.length === 0) {
        return DASH;
      }
      return value.map((item) => item.label).join('、');
    case 'attachment':
      if (!isAttachmentArray(value) || value.length === 0) {
        return DASH;
      }
      return `${value.length} 个附件`;
    case 'richText': {
      if (typeof value !== 'string') {
        return DASH;
      }
      const text = richTextPlainText(value);
      return text.length > 0 ? text : DASH;
    }
    case 'map':
      if (!isMapValue(value) || value.points.length === 0) {
        return DASH;
      }
      return value.mode === 'area' ? '已标范围' : '已标点';
    default:
      return DASH;
  }
}

function userName(users: User[], id: string): string {
  const user = users.find((item) => item.id === id);
  return user ? user.name : DASH;
}

function deptName(depts: Dept[], id: string): string {
  const dept = depts.find((item) => item.id === id);
  return dept ? dept.name : DASH;
}

/**
 * 数据版本：记录最后一次保存时对应的配置版本号（V1、V2……），
 * 并标出相对当前正式配置是「当前」还是「历史」。未写入时显示「—」。
 */
export function dataVersionLabel(
  version: number | null | undefined,
  currentVersion: number,
): string {
  if (version === null || version === undefined || version <= 0) {
    return DASH;
  }
  return `V${version} · ${version === currentVersion ? '当前' : '历史'}`;
}

/** 系统字段的显示文本；record 为 null（新增表单）时全部返回「—」。 */
export function formatSystemValue(
  key: SystemFieldKey,
  record: LedgerRecord | null,
  ctx: DisplayCtx,
): string {
  if (!record) {
    return DASH;
  }
  switch (key) {
    case 'id':
      return record.id.length > 0 ? record.id : DASH;
    case 'createDept':
      return deptName(ctx.depts, record.sys.createDeptId);
    case 'updateDept':
      return deptName(ctx.depts, record.sys.updateDeptId);
    case 'createBy':
      return userName(ctx.users, record.sys.createBy);
    case 'updateBy':
      return userName(ctx.users, record.sys.updateBy);
    case 'createTime':
      return fmtDateTime(record.sys.createTime);
    case 'updateTime':
      return fmtDateTime(record.sys.updateTime);
    case 'businessNo':
      return record.sys.businessNo && record.sys.businessNo.length > 0
        ? record.sys.businessNo
        : DASH;
    case 'status': {
      if (!record.sys.status) {
        return DASH;
      }
      const source = ctx.optionSources?.find(
        (item) => item.id === (ctx.statusSourceId ?? WORKFLOW_STATUS_DICT_ID),
      );
      const option = source?.items.find(
        (item) => item.id === record.sys.status,
      );
      return (
        option?.label ??
        DEFAULT_WORKFLOW_STATUS_LABELS[record.sys.status] ??
        record.sys.status
      );
    }
    case 'taskNodeName':
      return record.sys.taskNodeName && record.sys.taskNodeName.length > 0
        ? record.sys.taskNodeName
        : DASH;
    case 'taskAssignee': {
      const assignees = record.sys.taskAssignee;
      if (!assignees) {
        return DASH;
      }
      // v2.0：任务 openToAll 时办理人为空数组，界面显示「所有人」。
      if (assignees.length === 0) {
        return '所有人';
      }
      const names = assignees
        .map((userId) => userName(ctx.users, userId))
        .filter((name) => name !== DASH);
      return names.length > 0 ? names.join('、') : DASH;
    }
    case 'version':
      return dataVersionLabel(record.sys.version, ctx.currentVersion);
    default:
      return DASH;
  }
}
