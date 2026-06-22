import { useEffect, useRef, useState } from 'react';
import type { TextAreaRef } from 'antd';
import { Input, Table, message } from 'antd';
import styles from './index.module.css';

// ── 公共类型 ──

export interface EditableColumn {
  title: string;
  dataIndex: string;
  width?: string;
}

export interface EditableTableData {
  columns: EditableColumn[];
  rows: Record<string, string>[];
  /** 可编辑列（dataIndex 列表），不传则全部列可编辑 */
  editableColumns?: string[];
}

// ── 内部可编辑单元格 ──

interface EditableCellProps {
  editable: boolean;
  dataIndex: string;
  record: Record<string, string>;
  handleSave: (record: Record<string, string>) => void;
  onChange?: (change: { column: string; oldValue: string; newValue: string; _key: string }) => void;
  children: React.ReactNode;
}

const EditableCell: React.FC<EditableCellProps> = ({
  editable,
  dataIndex,
  record,
  handleSave,
  onChange,
  children,
  ...rest
}) => {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const editRef = useRef('');      // 保存最新值，避免 blur 时 state 滞后
  const inputRef = useRef<TextAreaRef>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const startEdit = () => {
    const val = record[dataIndex] ?? '';
    editRef.current = val;
    setEditValue(val);
    setEditing(true);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    editRef.current = e.target.value;
    setEditValue(e.target.value);
  };

  const save = () => {
    setEditing(false);
    const oldVal = record[dataIndex] ?? '';
    if (editRef.current !== oldVal) {
      handleSave({ ...record, [dataIndex]: editRef.current });
      onChange?.({ column: dataIndex, oldValue: oldVal, newValue: editRef.current, _key: record._key });
      message.success('保存成功');
    }
  };

  return (
    <td {...rest}>
      {editable ? (
        editing ? (
          <Input.TextArea
            ref={inputRef}
            value={editValue}
            onChange={handleChange}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                save();
              }
            }}
            autoSize
            style={{ minWidth: 260 }}
          />
        ) : (
          <div className={styles.cell} onDoubleClick={startEdit}>
            {children}
          </div>
        )
      ) : (
        children
      )}
    </td>
  );
};

// ── 公共组件 ──

const EditableTable: React.FC<{ data: EditableTableData; editable?: boolean; onChange?: (change: { column: string; oldValue: string; newValue: string; _key: string }) => void }> = ({ data, editable = true, onChange }) => {
  const [dataSource, setDataSource] = useState<Record<string, string>[]>(
    () => data.rows.map((row, i) => ({ ...row, _key: row._key ?? String(i) })),
  );

  const editableSet = new Set(data.editableColumns ?? data.columns.map((c) => c.dataIndex));

  const handleSave = (row: Record<string, string>) => {
    setDataSource((prev) =>
      prev.map((r) => (r._key === row._key ? row : r)),
    );
  };

  const components = { body: { cell: EditableCell } };

  const columns = data.columns.map((col) => {
    const cellEditable = editable && editableSet.has(col.dataIndex);
    return {
      ...col,
      render: (text: string) => (
        <span dangerouslySetInnerHTML={{ __html: text || '' }} />
      ),
      onCell: (record: Record<string, string>) => ({
        record,
        editable: cellEditable,
        dataIndex: col.dataIndex,
        handleSave,
        onChange,
      }),
    };
  });

  return (
    <Table
      className={styles.table}
      components={components}
      rowKey="_key"
      bordered
      dataSource={dataSource}
      columns={columns}
      pagination={false}
      size="small"
    />
  );
};

export default EditableTable;
