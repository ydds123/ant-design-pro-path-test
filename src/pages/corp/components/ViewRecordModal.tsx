import { Modal, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React from 'react';
import type { MaintenanceRecord, SpecialInspectionRecord } from '../data';

export interface ViewRecordModalProps {
  open: boolean;
  records: Array<MaintenanceRecord | SpecialInspectionRecord>;
  recordType: 'maintenance' | 'inspection';
  onCancel: () => void;
}

const ViewRecordModal: React.FC<ViewRecordModalProps> = ({
  open,
  records,
  recordType,
  onCancel,
}) => {
  const maintenanceColumns: ColumnsType<MaintenanceRecord> = [
    { title: '设备名称', dataIndex: 'equipName', key: 'equipName' },
    { title: '检维修时间', dataIndex: 'inspectMaintenanceTime', key: 'inspectMaintenanceTime' },
    { title: '检修人', dataIndex: 'personName', key: 'personName' },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
    { title: '检维修记录附件', dataIndex: 'inspectMaintenanceRecord', key: 'inspectMaintenanceRecord' },
  ];

  const inspectionColumns: ColumnsType<SpecialInspectionRecord> = [
    { title: '设备名称', dataIndex: 'equipName', key: 'equipName' },
    { title: '检验时间', dataIndex: 'inspectionDate', key: 'inspectionDate' },
    { title: '检验人', dataIndex: 'personName', key: 'personName' },
    {
      title: '检验状态',
      dataIndex: 'inspectionStatus',
      key: 'inspectionStatus',
      render: (value: string) => (value === '0' ? '正常' : '异常'),
    },
    { title: '检验报告附件', dataIndex: 'inspectionReport', key: 'inspectionReport' },
    { title: '检验合格证附件', dataIndex: 'inspectionCertificate', key: 'inspectionCertificate' },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
  ];

  return (
    <Modal
      open={open}
      title={recordType === 'maintenance' ? '查看检维修记录' : '查看定检记录'}
      onCancel={onCancel}
      footer={null}
      width={960}
      destroyOnClose
    >
      <Table<MaintenanceRecord | SpecialInspectionRecord>
        rowKey="id"
        size="small"
        pagination={{ pageSize: 10, showSizeChanger: false }}
        dataSource={records}
        columns={
          recordType === 'maintenance'
            ? (maintenanceColumns as ColumnsType<MaintenanceRecord | SpecialInspectionRecord>)
            : (inspectionColumns as ColumnsType<MaintenanceRecord | SpecialInspectionRecord>)
        }
        locale={{
          emptyText: recordType === 'maintenance' ? '暂无检维修记录' : '暂无定检记录',
        }}
      />
    </Modal>
  );
};

export default ViewRecordModal;
