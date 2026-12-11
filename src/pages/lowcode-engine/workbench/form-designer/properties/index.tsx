import { Form } from 'antd';
import type {
  ConfigSnapshot,
  FieldConfig,
  FormConfig,
  ID,
} from '../../../engine/types';
import AttachmentProps from './AttachmentProps';
import CategoryTreeProps from './CategoryTreeProps';
import CommonProps, { type FieldMutator, SectionTitle } from './CommonProps';
import DateTimeProps from './DateTimeProps';
import MapProps from './MapProps';
import NoteProps from './NoteProps';
import NumberProps from './NumberProps';
import SelectProps from './SelectProps';
import SerialNoProps from './SerialNoProps';
import TextProps from './TextProps';

export type { FieldMutator };

export interface FieldPropertiesProps {
  field: FieldConfig;
  form: FormConfig;
  snapshot: ConfigSnapshot;
  onUpdateField: (fieldId: ID, mutator: FieldMutator) => void;
}

/** 按字段类型分发高级属性区（PRD 3.3）。 */
function AdvancedProps({
  field,
  form,
  snapshot,
  onUpdateField,
}: FieldPropertiesProps) {
  switch (field.type) {
    case 'text':
    case 'textarea':
      return <TextProps field={field} onUpdateField={onUpdateField} />;
    case 'number':
      return (
        <NumberProps field={field} form={form} onUpdateField={onUpdateField} />
      );
    case 'datetime':
      return (
        <DateTimeProps
          field={field}
          form={form}
          onUpdateField={onUpdateField}
        />
      );
    case 'serialNo':
      return <SerialNoProps field={field} onUpdateField={onUpdateField} />;
    case 'select':
      return (
        <SelectProps field={field} form={form} onUpdateField={onUpdateField} />
      );
    case 'categoryTree':
      return (
        <CategoryTreeProps
          field={field}
          snapshot={snapshot}
          onUpdateField={onUpdateField}
        />
      );
    case 'attachment':
      return <AttachmentProps field={field} onUpdateField={onUpdateField} />;
    case 'map':
      return (
        <MapProps field={field} form={form} onUpdateField={onUpdateField} />
      );
    case 'richText':
    case 'customTable':
      return <NoteProps field={field} />;
    default:
      return null;
  }
}

/** 选中字段后的属性编辑：基础属性区 + 按类型的高级属性区（PRD 3.3）。 */
export default function FieldProperties(props: FieldPropertiesProps) {
  const { field } = props;
  return (
    <Form layout="vertical" component="div" style={{ marginTop: 4 }}>
      <SectionTitle>基础属性</SectionTitle>
      <CommonProps field={field} onUpdateField={props.onUpdateField} />
      {field.type === 'system' ? null : (
        <>
          <SectionTitle>高级属性</SectionTitle>
          <AdvancedProps {...props} />
        </>
      )}
    </Form>
  );
}
