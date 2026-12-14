import { Collapse, type CollapseProps, Form } from 'antd';
import { type ReactNode, useMemo } from 'react';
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
import CommonProps, { type FieldMutator, PropGroup } from './CommonProps';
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
  conditionalSlot,
}: FieldPropertiesProps & { conditionalSlot?: ReactNode }) {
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
        <SelectProps
          field={field}
          form={form}
          onUpdateField={onUpdateField}
          conditionalSlot={conditionalSlot}
        />
      );
    case 'categoryTree':
      return (
        <CategoryTreeProps
          field={field}
          form={form}
          snapshot={snapshot}
          onUpdateField={onUpdateField}
          conditionalSlot={conditionalSlot}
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

/** 统一的分节标题：蓝色竖条 + 文案，供折叠面板使用。 */
function sectionLabel(text: string) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        style={{
          width: 3,
          height: 14,
          borderRadius: 2,
          background: '#1677ff',
          display: 'inline-block',
        }}
      />
      {text}
    </span>
  );
}

/** 选中字段后的属性编辑：基础属性 / 高级属性两个折叠分节；条件默认作为高级属性内的二级分组（PRD 3.3、5.4）。 */
export default function FieldProperties(props: FieldPropertiesProps) {
  const { field, form, onUpdateField } = props;
  // 条件默认与逻辑表单只对选择器的「自定义选项」「数据字典」开放；分类树保持原行为。
  const needsConditional =
    field.type === 'categoryTree' ||
    (field.type === 'select' && canHaveRules(field.sourceType));
  const showConditional =
    field.type === 'categoryTree' ||
    (field.type === 'select' &&
      (field.sourceType === null || canHaveRules(field.sourceType)));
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

  const conditionalSlot =
    showConditional &&
    (field.type === 'select' || field.type === 'categoryTree') ? (
      <div style={{ marginBottom: 16 }}>
        <PropGroup title={`条件默认（${conditionalCount}）`}>
          <ConditionalDefaultsEditor
            field={field}
            form={form}
            optionSources={sourcesRequest.data ?? []}
            onUpdateField={onUpdateField}
          />
        </PropGroup>
      </div>
    ) : null;

  const items: CollapseProps['items'] = [
    {
      key: 'basic',
      label: sectionLabel('基础属性'),
      children: (
        <div style={{ paddingTop: 4 }}>
          <CommonProps field={field} onUpdateField={onUpdateField} />
        </div>
      ),
    },
  ];

  if (field.type !== 'system') {
    items.push({
      key: 'advanced',
      label: sectionLabel('高级属性'),
      children: (
        <div style={{ paddingTop: 4 }}>
          <AdvancedProps {...props} conditionalSlot={conditionalSlot} />
        </div>
      ),
    });
  }

  return (
    <Form
      layout="vertical"
      component="div"
      className="lc-prop-form"
      style={{ marginTop: 4 }}
    >
      <Collapse
        key={field.id}
        ghost
        size="small"
        expandIconPosition="end"
        className="lc-prop-sections"
        defaultActiveKey={items.map((item) => String(item.key))}
        items={items}
      />
    </Form>
  );
}
