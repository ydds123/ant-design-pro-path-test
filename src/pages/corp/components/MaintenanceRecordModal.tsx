import {
  ProForm,
  ProFormDatePicker,
  ProFormRadio,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
} from '@ant-design/pro-components';
import { Col, Modal, Row } from 'antd';
import React, { useMemo } from 'react';
import type { ProFormInstance } from '@ant-design/pro-components';
import { mockPersonnel, type EquipmentRecord, type MaintenanceRecord, type SafetyDeviceRecord, type SafetyInspectionRecord, type SpecialInspectionRecord } from '../data';

export interface MaintenanceRecordModalProps {
  open: boolean;
  initialEquipId?: string;
  defaultRecordType?: 'maintenance' | 'inspection' | 'safety';
  equipmentRecords: EquipmentRecord[];
  safetyDeviceRecords: SafetyDeviceRecord[];
  onCancel: () => void;
  onSubmit: (records: Array<MaintenanceRecord | SpecialInspectionRecord | SafetyInspectionRecord>) => void;
}

const MaintenanceRecordModal: React.FC<MaintenanceRecordModalProps> = ({
  open,
  initialEquipId,
  defaultRecordType = 'maintenance',
  equipmentRecords,
  safetyDeviceRecords,
  onCancel,
  onSubmit,
}) => {
  const [form] = ProForm.useForm();

  const personnelOptions = useMemo(
    () => mockPersonnel.map((item) => ({ label: item.name, value: item.id })),
    [],
  );

  const titleMap: Record<string, string> = {
    maintenance: '新增检维修记录',
    inspection: '新增定检记录',
    safety: '新增安全检验记录',
  };

  return (
    <Modal
      open={open}
      title={titleMap[defaultRecordType] ?? '新增记录'}
      onCancel={onCancel}
      footer={null}
      width={760}
      destroyOnClose
    >
      <ProForm
        form={form}
        initialValues={{
          recordType: defaultRecordType,
          equipIds: initialEquipId ? [initialEquipId] : undefined,
          inspectionStatus: '0',
        }}
        submitter={{
          searchConfig: { submitText: '保存' },
          onReset: onCancel,
          resetButtonProps: { children: '取消' },
        }}
        onFinish={async (values) => {
          const equipIds: string[] = Array.isArray(values.equipIds) ? values.equipIds : [values.equipIds].filter(Boolean);
          const currentPersonnel = mockPersonnel.find((item) => item.id === values.operatorId);

          if (values.recordType === 'safety') {
            const linkedDevices = equipIds.map((equipId) => {
              const dev = safetyDeviceRecords.find((item) => item.id === equipId);
              return {
                equipId,
                equipName: dev?.equipName ?? '',
                equipType: dev?.equipType ?? '',
              };
            });

            const record: SafetyInspectionRecord = {
              id: `sa-${Date.now()}`,
              companyCode: 'shangyu',
              inspectionDate: values.inspectionDate,
              inspectorId: values.operatorId,
              personName: currentPersonnel?.name,
              inspectionStatus: values.inspectionStatus,
              remark: values.remark,
              inspectionReport: values.inspectionReport,
              linkedDevices,
            };
            onSubmit([record]);
            return true;
          }

          const records = equipIds.map((equipId, i) => {
            const currentEquipment = equipmentRecords.find((item) => item.id === equipId);
            if (values.recordType === 'inspection') {
              return {
                id: `si-${Date.now()}-${i}`,
                companyCode: 'shangyu',
                equipId,
                equipName: currentEquipment?.equipName,
                inspectionDate: values.inspectionDate,
                inspectorId: values.operatorId,
                personName: currentPersonnel?.name,
                inspectionStatus: values.inspectionStatus,
                remark: values.remark,
                inspectionReport: values.inspectionReport,
                inspectionCertificate: values.inspectionCertificate,
              } as SpecialInspectionRecord;
            }
            return {
              id: `mt-${Date.now()}-${i}`,
              companyCode: 'shangyu',
              equipId,
              equipName: currentEquipment?.equipName,
              inspectMaintenanceTime: values.inspectMaintenanceTime,
              inspectMaintenancePersonId: values.operatorId,
              personName: currentPersonnel?.name,
              remark: values.remark,
              inspectMaintenanceRecord: values.inspectMaintenanceRecord,
            } as MaintenanceRecord;
          });

          onSubmit(records);
          return true;
        }}
      >
        <ProFormRadio.Group
          name="recordType"
          label="记录类型"
          options={[
            { label: '关键设备检维修记录', value: 'maintenance' },
            { label: '特种设备定检记录', value: 'inspection' },
            { label: '安全检验记录', value: 'safety' },
          ]}
        />

        <ProForm.Item shouldUpdate noStyle>
          {({ getFieldValue }: ProFormInstance) => {
            const recordType = getFieldValue('recordType') as 'maintenance' | 'inspection' | 'safety';

            if (recordType === 'safety') {
              const deviceOptions = safetyDeviceRecords.map((item) => ({
                label: `${item.equipName}（${item.equipCode}）${item.belDeviceName ? ` / 挂靠: ${item.belDeviceName}` : ''}`,
                value: item.id,
              }));

              return (
                <Row gutter={16}>
                  <Col span={12}>
                    <ProFormSelect
                      name="equipIds"
                      label="安全装置"
                      options={deviceOptions}
                      fieldProps={{ mode: 'multiple' }}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <Col span={12}>
                    <ProFormDatePicker
                      name="inspectionDate"
                      label="检验日期"
                      rules={[{ required: true }]}
                      fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }}
                    />
                  </Col>
                  <Col span={12}>
                    <ProFormSelect
                      name="operatorId"
                      label="检验人员"
                      options={personnelOptions}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <Col span={12}>
                    <ProFormSelect
                      name="inspectionStatus"
                      label="检验结果"
                      options={[
                        { label: '正常', value: '0' },
                        { label: '异常', value: '1' },
                      ]}
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <Col span={12}>
                    <ProFormText
                      name="inspectionReport"
                      label="检验报告附件"
                      rules={[{ required: true }]}
                    />
                  </Col>
                  <Col span={24}>
                    <ProFormTextArea name="remark" label="备注" />
                  </Col>
                </Row>
              );
            }

            const equipmentOptions = equipmentRecords
              .filter((item) => {
                if (recordType === 'maintenance') {
                  return item.deviceCategory === '关键设备';
                }
                return item.deviceCategory === '特种设备';
              })
              .map((item) => ({ label: `${item.equipName}（${item.equipCode}）`, value: item.id }));

            return (
              <Row gutter={16}>
                <Col span={12}>
                  <ProFormSelect
                    name="equipIds"
                    label="设备"
                    options={equipmentOptions}
                    fieldProps={{ mode: 'multiple' }}
                    rules={[{ required: true }]}
                  />
                </Col>

                {recordType === 'inspection' ? (
                  <>
                    <Col span={12}>
                      <ProFormDatePicker
                        name="inspectionDate"
                        label="检验时间"
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormSelect
                        name="operatorId"
                        label="检验人员"
                        options={personnelOptions}
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormSelect
                        name="inspectionStatus"
                        label="检验状态"
                        options={[
                          { label: '正常', value: '0' },
                          { label: '异常', value: '1' },
                        ]}
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormText
                        name="inspectionReport"
                        label="检验报告附件"
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormText
                        name="inspectionCertificate"
                        label="检验合格证附件"
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={24}>
                      <ProFormTextArea name="remark" label="备注" />
                    </Col>
                  </>
                ) : (
                  <>
                    <Col span={12}>
                      <ProFormDatePicker
                        name="inspectMaintenanceTime"
                        label="检维修时间"
                        rules={[{ required: true }]}
                        fieldProps={{ format: 'YYYY-MM-DD', style: { width: '100%' } }}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormSelect
                        name="operatorId"
                        label="检修人"
                        options={personnelOptions}
                        rules={[{ required: true }]}
                      />
                    </Col>
                    <Col span={12}>
                      <ProFormText name="remark" label="备注" />
                    </Col>
                    <Col span={24}>
                      <ProFormTextArea name="inspectMaintenanceRecord" label="检维修记录附件" />
                    </Col>
                  </>
                )}
              </Row>
            );
          }}
        </ProForm.Item>
      </ProForm>
    </Modal>
  );
};

export default MaintenanceRecordModal;
