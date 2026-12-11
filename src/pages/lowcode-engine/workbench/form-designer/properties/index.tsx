import { Collapse, Form } from 'antd';
import { useMemo } from 'react';
import { canHaveRules } from '../../../engine/rules/selectSource';
import { ledgerService } from '../../../engine/service';
import type {
  ConfigSnapshot,
  FieldConfig,
  FormConfig,
  ID,
  OptionSource,
} from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import AttachmentProps from './AttachmentProps';
import CategoryTreeProps from './CategoryTreeProps';
import CommonProps, { type FieldMutator, SectionTitle } from './CommonProps';
import ConditionalDefaultsEditor from './ConditionalDefaultsEditor';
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

/** 高级属性默认折叠的字段类型（R2-A 重点第 6 条）。 */
const ADVANCED_COLLAPSED_TYPES = new Set<FieldConfig['type']>([
  'select',
  'customTable',
]);

/** 选中字段后的属性编辑：基础属性常开 + 高级属性 / 条件默认折叠段（PRD 3.3）。 */
export default function FieldProperties(props: FieldPropertiesProps) {
  const { field, form, onUpdateField } = props;
  // 条件默认与逻辑表单只对选择器的「自定义选项」「数据字典」开放；分类树保持原行为。
  const needsConditional =
    field.type === 'categoryTree' ||
    (field.type === 'select' && canHaveRules(field.sourceType));
  const sourcesRequest = useServiceRequest<OptionSource[]>(
    () =>
      needsConditional
        ? ledgerService.listOptionSources()
        : Promise.resolve<OptionSource[]>([]),
    [needsConditional],
  );
  const conditionalCount = useMemo(() => {
    if (field.type === 'select' || field.type === 'categoryTree') {
      return field.conditionalDefaults.length;
    }
    return 0;
  }, [field]);

  return (
    <Form layout="vertical" component="div" style={{ marginTop: 4 }}>
      <SectionTitle>基础属性</SectionTitle>
      <CommonProps field={field} onUpdateField={onUpdateField} />
      {field.type === 'system' ? null : (
        <>
          <Collapse
            ghost
            size="small"
            defaultActiveKey={
              ADVANCED_COLLAPSED_TYPES.has(field.type) ? [] : ['advanced']
            }
            items={[
              {
                key: 'advanced',
                label: '高级属性',
                children: (
                  <div style={{ paddingTop: 4 }}>
                    <AdvancedProps {...props} />
                  </div>
                ),
              },
            ]}
          />
          {needsConditional ? (
            <Collapse
              ghost
              size="small"
              defaultActiveKey={[]}
              items={[
                {
                  key: 'conditional',
                  label: `条件默认（${conditionalCount}）`,
                  children: (
                    <div style={{ paddingTop: 4 }}>
                      {field.type === 'select' ||
                      field.type === 'categoryTree' ? (
                        <ConditionalDefaultsEditor
                          field={field}
                          form={form}
                          optionSources={sourcesRequest.data ?? []}
                          onUpdateField={onUpdateField}
                        />
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />
          ) : null}
        </>
      )}
    </Form>
  );
}
