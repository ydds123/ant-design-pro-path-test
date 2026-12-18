import type { ComponentType } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import type { FormMode } from '../../engine/rules/formValues';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  FieldConfig,
  FieldType,
  FieldValue,
  FormConfig,
  LedgerRecord,
  OptionSource,
  Terminal,
} from '../../engine/types';
import AttachmentField, { AttachmentFieldView } from './AttachmentField';
import CategoryTreeField, { CategoryTreeFieldView } from './CategoryTreeField';
import CustomTableField, { CustomTableFieldView } from './CustomTableField';
import DateTimeField, { DateTimeFieldView } from './DateTimeField';
import MapField, { MapFieldView } from './MapField';
import NumberField, { NumberFieldView } from './NumberField';
import RichTextField, { RichTextFieldView } from './RichTextField';
import SelectField, { SelectFieldView } from './SelectField';
import SerialNoField, { SerialNoFieldView } from './SerialNoField';
import SystemField, { SystemFieldView } from './SystemField';
import TextareaField, { TextareaFieldView } from './TextareaField';
import TextField, { TextFieldView } from './TextField';

export interface FieldEditProps<F extends FieldConfig = FieldConfig> {
  field: F;
  value: FieldValue | undefined;
  onChange(value: FieldValue): void;
  error?: string;
  optionSources: OptionSource[];
  /** 选择器候选上下文（v1.2）：自定义选项、字典、人员、部门与 13 种业务来源。 */
  selectCtx?: SelectSourceCtx;
  /** 当前表单值：逻辑选项判断给定表单值下哪些选项可见。 */
  formValues?: Record<string, unknown>;
  /** 当前表单配置：日期范围校验/自动提示需要参照字段的名称。 */
  form?: FormConfig;
  disabled?: boolean;
  /**
   * 当前表单模式与记录上下文：单据编号、系统字段的回显需要
   * （规格第 4 节「录入控件」与第 5 节 FormRenderer 共同决定）。
   */
  mode?: FormMode;
  record?: LedgerRecord | null;
  ctx?: DisplayCtx;
  /** 运行端（T18）：app 时附件强制拍照只允许现场拍照。 */
  terminal?: Terminal;
  /** 表单渲染器传入的控件 id，供 label 的 htmlFor 关联（R2-C）。 */
  controlId?: string;
  /** 错误说明元素的 id，用于 aria-describedby（R2-C）。 */
  describedBy?: string;
  /** 校验失败，控件上标 aria-invalid（R2-C）。 */
  invalid?: boolean;
}

export interface FieldViewProps<F extends FieldConfig = FieldConfig> {
  field: F;
  value: FieldValue | undefined;
  record: LedgerRecord | null;
  ctx: DisplayCtx;
  /** 运行端（T18）：app 时明细等字段按 APP 权限与手机外框呈现。 */
  terminal?: Terminal;
}

export interface FieldEntry {
  Edit: ComponentType<FieldEditProps>;
  View: ComponentType<FieldViewProps>;
}

/** 类型 → { Edit, View } 的注册表（PRD 3.3「字段类型与组件」）。 */
export const FIELD_REGISTRY: Record<FieldType, FieldEntry> = {
  system: { Edit: SystemField, View: SystemFieldView },
  text: { Edit: TextField, View: TextFieldView },
  textarea: { Edit: TextareaField, View: TextareaFieldView },
  number: { Edit: NumberField, View: NumberFieldView },
  datetime: { Edit: DateTimeField, View: DateTimeFieldView },
  serialNo: { Edit: SerialNoField, View: SerialNoFieldView },
  select: { Edit: SelectField, View: SelectFieldView },
  categoryTree: {
    Edit: CategoryTreeField,
    View: CategoryTreeFieldView,
  },
  attachment: { Edit: AttachmentField, View: AttachmentFieldView },
  richText: { Edit: RichTextField, View: RichTextFieldView },
  customTable: { Edit: CustomTableField, View: CustomTableFieldView },
  map: { Edit: MapField, View: MapFieldView },
};
