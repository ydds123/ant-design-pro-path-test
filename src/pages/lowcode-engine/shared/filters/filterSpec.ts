import { SYSTEM_FIELDS } from '../../engine/constants';
import type {
  FieldRef,
  FormConfig,
  ID,
  SystemFieldKey,
} from '../../engine/types';

export type FilterKind =
  | 'exactText' // 记录 ID：精确匹配
  | 'containsText' // 单行文本、多行文本、业务编号、当前任务节点名称
  | 'numberRange'
  | 'dateRange' // 年月日
  | 'dateTimeRange' // 年月日时分，以及创建时间、最近更新时间
  | 'options' // 选择器、分类树：可搜索的多选（来源有层级时用树）
  | 'enum' // 状态
  | 'user' // 创建人、修改人、当前办理人
  | 'dept' // 创建部门、修改部门
  | 'none'; // 无筛选控件

export interface FilterSpec {
  kind: FilterKind;
  /** 字段名称 */
  label: string;
  placeholder: string | [string, string];
  /** options：选择器或分类树字段 id（节点由字段配置与来源解析） */
  fieldId?: ID;
}

/** 系统字段的筛选规格（PRD 2.7 表：系统字段部分）。 */
function systemSpec(key: SystemFieldKey): FilterSpec {
  const label = SYSTEM_FIELDS.find((item) => item.key === key)?.label ?? key;
  switch (key) {
    case 'id':
      return { kind: 'exactText', label, placeholder: '请输入完整记录 ID' };
    case 'createDept':
    case 'updateDept':
      return { kind: 'dept', label, placeholder: `请选择${label}` };
    case 'createBy':
    case 'updateBy':
    case 'taskAssignee':
      return { kind: 'user', label, placeholder: `请选择${label}` };
    case 'createTime':
    case 'updateTime':
      return {
        kind: 'dateTimeRange',
        label,
        placeholder: ['开始时间', '结束时间'],
      };
    case 'businessNo':
      return {
        kind: 'containsText',
        label,
        placeholder: '请输入全部或部分编号',
      };
    case 'taskNodeName':
      return {
        kind: 'containsText',
        label,
        placeholder: `请输入${label}关键词`,
      };
    case 'status':
      return { kind: 'enum', label, placeholder: `请选择${label}` };
    case 'version':
      return { kind: 'none', label, placeholder: '' };
  }
}

/** 按 PRD 2.7 表把字段映射为筛选控件规格。 */
export function filterSpecOf(ref: FieldRef, form: FormConfig): FilterSpec {
  if (ref.kind === 'system') {
    return systemSpec(ref.key);
  }
  const field = form.fields[ref.fieldId];
  if (!field) {
    return { kind: 'none', label: '—', placeholder: '' };
  }
  switch (field.type) {
    case 'text':
    case 'textarea':
      return {
        kind: 'containsText',
        label: field.name,
        placeholder: `请输入${field.name}关键词`,
      };
    case 'number':
      return {
        kind: 'numberRange',
        label: field.name,
        placeholder: ['请输入最小值', '请输入最大值'],
      };
    case 'datetime':
      return field.format === 'date'
        ? {
            kind: 'dateRange',
            label: field.name,
            placeholder: ['开始日期', '结束日期'],
          }
        : {
            kind: 'dateTimeRange',
            label: field.name,
            placeholder: ['开始时间', '结束时间'],
          };
    case 'select':
      return {
        kind: 'options',
        label: field.name,
        placeholder: `请选择${field.name}`,
        fieldId: field.id,
      };
    case 'categoryTree':
      return {
        kind: 'options',
        label: field.name,
        placeholder: `请选择${field.name}`,
        fieldId: field.id,
      };
    case 'attachment':
      // 用户 12-18：附件可作为筛选项，按文件名包含关键字匹配。
      return {
        kind: 'containsText',
        label: field.name,
        placeholder: `请输入${field.name}关键词`,
      };
    default:
      // 富文本、地图标点、自定义表格、单据编号等无筛选控件。
      return { kind: 'none', label: field.name, placeholder: '' };
  }
}
