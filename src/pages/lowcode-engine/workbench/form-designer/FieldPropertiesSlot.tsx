import type { FieldConfig } from '../../engine/types';

/** 字段属性编辑占位：由 T05 实现并替换本组件。 */
export default function FieldPropertiesSlot(_props: { field: FieldConfig }) {
  return (
    <div style={{ color: 'rgba(0,0,0,0.45)', fontSize: 13 }}>
      字段属性由 T05 实现
    </div>
  );
}
