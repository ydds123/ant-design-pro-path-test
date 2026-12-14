import { Radio } from 'antd';
import {
  validateFieldForPublish,
  validateFieldForSave,
} from '../../../engine/rules/fieldProps';
import { emptySelectSourceCtx } from '../../../engine/rules/selectSource';
import type { FormConfig, MapField } from '../../../engine/types';
import { PropItem, type UpdateField } from './CommonProps';

export interface MapPropsProps {
  field: MapField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

/** 地图标点的高级属性：标点与标范围互斥，用单选器表达（PRD 3.3）。 */
export default function MapProps({
  field,
  form,
  onUpdateField,
}: MapPropsProps) {
  const messages = validateFieldForSave(field);
  const publishMessages = validateFieldForPublish(
    field,
    form,
    emptySelectSourceCtx(),
  );
  const update = (mutator: (target: MapField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'map') {
        mutator(target);
      }
    });
  const mode = field.enablePoint ? 'point' : field.enableArea ? 'area' : null;

  return (
    <PropItem
      label="标点与标范围"
      error={messages.map}
      warning={publishMessages.map}
    >
      <Radio.Group
        value={mode}
        options={[
          { label: '标点', value: 'point' },
          { label: '标范围', value: 'area' },
        ]}
        onChange={(event) => {
          const next = event.target.value as 'point' | 'area';
          update((target) => {
            target.enablePoint = next === 'point';
            target.enableArea = next === 'area';
          });
        }}
      />
    </PropItem>
  );
}
