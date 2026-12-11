import { Switch, Tooltip } from 'antd';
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

interface SwitchRowProps {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

function SwitchRow({ label, checked, disabled, onChange }: SwitchRowProps) {
  const control = (
    <Switch checked={checked} disabled={disabled} onChange={onChange} />
  );
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {disabled ? (
        <Tooltip title="标点与标范围只能启用一项">
          <span style={{ display: 'inline-flex' }}>{control}</span>
        </Tooltip>
      ) : (
        control
      )}
      <span style={{ fontSize: 13 }}>{label}</span>
    </div>
  );
}

/** 地图标点的高级属性：标点与标范围互斥（PRD 3.3）。 */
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
  const bothOn = field.enablePoint && field.enableArea;

  return (
    <PropItem
      label="标点与标范围"
      error={messages.map}
      warning={publishMessages.map}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SwitchRow
          label="标点"
          checked={field.enablePoint}
          disabled={field.enableArea && !bothOn}
          onChange={(checked) => {
            update((target) => {
              target.enablePoint = checked;
            });
          }}
        />
        <SwitchRow
          label="标范围"
          checked={field.enableArea}
          disabled={field.enablePoint && !bothOn}
          onChange={(checked) => {
            update((target) => {
              target.enableArea = checked;
            });
          }}
        />
      </div>
    </PropItem>
  );
}
