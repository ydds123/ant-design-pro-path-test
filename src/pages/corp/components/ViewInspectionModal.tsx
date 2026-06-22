import { Modal, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { INSPECTION_STATUS_MAP } from '../constants';
import type { SafetyInspectionRecord } from '../data';

export interface ViewInspectionModalProps {
  open: boolean;
  records: SafetyInspectionRecord[];
  onCancel: () => void;
}

export default function ViewInspectionModal({
  open,
  records,
  onCancel,
}: ViewInspectionModalProps) {
  const columns: ColumnsType<SafetyInspectionRecord> = [
    { title: '检验日期', dataIndex: 'inspectionDate', key: 'inspectionDate', width: 140 },
    { title: '检验人员', dataIndex: 'personName', key: 'personName', width: 120 },
    {
      title: '检验结果',
      dataIndex: 'inspectionStatus',
      key: 'inspectionStatus',
      width: 120,
      render: (value: string) => {
        const status = INSPECTION_STATUS_MAP[value];
        return status ? <Tag color={status.color}>{status.label}</Tag> : '-';
      },
    },
    { title: '检验报告', dataIndex: 'inspectionReport', key: 'inspectionReport' },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
  ];

  return (
    <Modal
      open={open}
      title="查看检验记录"
      width={960}
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
    >
      <Table<SafetyInspectionRecord>
        rowKey="id"
        size="small"
        pagination={{ pageSize: 10, showSizeChanger: false }}
        dataSource={records}
        columns={columns}
        expandable={{
          expandedRowRender: (record) => (
            <Table
              rowKey="equipId"
              size="small"
              pagination={false}
              dataSource={record.linkedDevices || []}
              columns={[
                { title: '装置ID', dataIndex: 'equipId', width: 180 },
                { title: '装置名称', dataIndex: 'equipName' },
                {
                  title: '装置类型',
                  dataIndex: 'equipType',
                  width: 140,
                  render: (value: string) => <Tag>{value}</Tag>,
                },
              ]}
            />
          ),
          rowExpandable: (record) => !!record.linkedDevices?.length,
        }}
        locale={{ emptyText: '暂无检验记录' }}
      />
    </Modal>
  );
}
