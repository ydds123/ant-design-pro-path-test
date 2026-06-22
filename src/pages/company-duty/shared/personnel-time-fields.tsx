import {
  ProFormDateTimePicker,
  ProFormSelect,
} from '@ant-design/pro-components';
import type { PersonnelOption } from './types';
import { workerTypeOptions } from './enums';

interface PersonnelTimeFieldsProps {
  endLabel: string;
  onPersonnelChange?: (personnelId: string) => void;
  personLabel?: string;
  personnelOptions: PersonnelOption[];
  startLabel: string;
}

const PersonnelTimeFields: React.FC<PersonnelTimeFieldsProps> = ({
  endLabel,
  onPersonnelChange,
  personLabel = '值班人员',
  personnelOptions,
  startLabel,
}) => {
  return (
    <>
      <ProFormSelect
        label={personLabel}
        name="parkWorkerId"
        rules={[{ required: true, message: `请选择${personLabel}` }]}
        fieldProps={{
          allowClear: false,
          options: personnelOptions.map((item) => ({ label: item.label, value: item.value })),
          showSearch: true,
          onChange: (value) => {
            onPersonnelChange?.(value as string);
          },
        }}
      />
      <ProFormSelect
        label="人员类型"
        name="workerType"
        rules={[{ required: true, message: '请选择人员类型' }]}
        options={workerTypeOptions}
        fieldProps={{ disabled: true }}
      />
      <ProFormDateTimePicker
        label={startLabel}
        name="parkWorkerWorkTime"
        rules={[{ required: true, message: `请选择${startLabel}` }]}
        fieldProps={{ style: { width: '100%' } }}
      />
      <ProFormDateTimePicker
        label={endLabel}
        name="parkWorkerLeaveTime"
        rules={[{ required: true, message: `请选择${endLabel}` }]}
        fieldProps={{ style: { width: '100%' } }}
      />
    </>
  );
};

export default PersonnelTimeFields;
