import { ProFormSelect, ProFormTextArea } from '@ant-design/pro-components';
import { abnormalIssuesResultOptions } from './enums';

interface AbnormalIssueFieldsProps {
  required?: boolean;
}

const AbnormalIssueFields: React.FC<AbnormalIssueFieldsProps> = ({ required = false }) => {
  return (
    <>
      <ProFormTextArea
        label="异常问题概述"
        name="abnormalIssues"
        rules={required ? [{ required: true, message: '请输入异常问题概述' }] : []}
      />
      <ProFormSelect
        label="异常问题处置情况"
        name="abnormalIssuesResult"
        rules={required ? [{ required: true, message: '请选择异常问题处置情况' }] : []}
        options={abnormalIssuesResultOptions}
      />
    </>
  );
};

export default AbnormalIssueFields;
