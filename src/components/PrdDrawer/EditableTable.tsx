import EditableTable from '@/components/EditableTable';
import type { PrdTableData } from '@/prd/types';

const PrdEditableTable: React.FC<{
  data: PrdTableData;
  editable?: boolean;
  onChange?: (change: { column: string; oldValue: string; newValue: string; _key: string }) => void;
}> = ({ data, editable, onChange }) => (
  <EditableTable data={data} editable={editable} onChange={onChange} />
);

export default PrdEditableTable;
