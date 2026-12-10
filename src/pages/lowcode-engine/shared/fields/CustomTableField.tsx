import { Table } from 'antd';
import type { FieldEditProps, FieldViewProps } from './registry';

const HINT_COLOR = 'rgba(0,0,0,0.45)';

function Hint({ children }: { children: string }) {
  return (
    <div style={{ color: HINT_COLOR, fontSize: 12, marginTop: 8 }}>
      {children}
    </div>
  );
}

/** 自定义表格：新增展示模板与预置行，明细读写归 T15（PRD 3.3、5.6）。 */
export default function CustomTableField({ field, mode }: FieldEditProps) {
  if (field.type !== 'customTable') {
    return null;
  }
  if (mode !== 'create') {
    return <Hint>明细请在详情中查看</Hint>;
  }
  const columns = field.columns
    .filter((column) => !column.removed)
    .map((column) => ({
      title: column.name,
      dataIndex: column.id,
      key: column.id,
    }));
  if (columns.length === 0) {
    return <Hint>暂无表头</Hint>;
  }
  const dataSource = field.presetRows.map((row, index) => ({
    key: `preset-${index}`,
    ...row,
  }));
  return (
    <div>
      <Table
        size="small"
        pagination={false}
        columns={columns}
        dataSource={dataSource}
        scroll={{ x: 'max-content' }}
      />
      <Hint>保存记录后按模板生成明细，可在详情中维护</Hint>
    </div>
  );
}

export function CustomTableFieldView({ field }: FieldViewProps) {
  if (field.type !== 'customTable') {
    return null;
  }
  return <Hint>明细请在详情中查看</Hint>;
}
