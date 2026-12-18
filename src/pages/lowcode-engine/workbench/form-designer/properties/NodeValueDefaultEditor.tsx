import { Radio, Select } from 'antd';
import type {
  ConfigSnapshot,
  DateTimeField,
  SelectField,
} from '../../../engine/types';
import { PropItem, type UpdateField } from './CommonProps';
import {
  canShowNodeValueDefault,
  nodeValueOptions,
  nodeValueWarning,
} from './nodeValueConfig';

export interface NodeValueDefaultEditorProps {
  field: DateTimeField | SelectField;
  snapshot: ConfigSnapshot;
  onUpdateField: UpdateField;
}

/** 字段「默认值」里的取值方式：手动取值 / 节点取值（契约 v3.0）。 */
export default function NodeValueDefaultEditor({
  field,
  snapshot,
  onUpdateField,
}: NodeValueDefaultEditorProps) {
  if (!canShowNodeValueDefault(snapshot, field)) {
    return null;
  }
  const options = nodeValueOptions(snapshot);
  const mode = field.valueDefault.mode;
  const update = (mutator: (target: DateTimeField | SelectField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type !== 'datetime' && target.type !== 'select') {
        return;
      }
      mutator(target);
    });
  const warning = nodeValueWarning(snapshot, field);
  return (
    <>
      <PropItem
        label="取值方式"
        required
        hint="人员取办理人，日期取办理时间；字段在该节点可编辑时预填，否则提交时由系统写入"
      >
        <Radio.Group
          value={mode}
          options={[
            { label: '手动取值', value: 'manual' },
            { label: '节点取值', value: 'node' },
          ]}
          onChange={(event) => {
            const next = event.target.value as 'manual' | 'node';
            update((target) => {
              if (next === 'manual') {
                target.valueDefault = { mode: 'manual', nodeId: null };
                return;
              }
              const current = target.valueDefault.nodeId;
              const keep =
                current !== null &&
                options.some((option) => option.value === current);
              target.valueDefault = {
                mode: 'node',
                nodeId: keep ? current : null,
              };
            });
          }}
        />
      </PropItem>
      {mode === 'node' ? (
        <PropItem
          label="取值节点"
          required
          error={
            field.valueDefault.nodeId === null ? '请选择取值节点' : undefined
          }
          warning={warning}
        >
          <Select
            style={{ width: '100%' }}
            placeholder="请选择节点"
            value={field.valueDefault.nodeId ?? undefined}
            options={options}
            notFoundContent="暂无可选节点"
            onChange={(value) => {
              update((target) => {
                target.valueDefault = { mode: 'node', nodeId: value };
              });
            }}
          />
        </PropItem>
      ) : null}
    </>
  );
}
