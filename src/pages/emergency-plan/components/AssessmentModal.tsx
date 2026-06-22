import { FormModal } from '@/components';
import {
  ProForm,
  ProFormDatePicker,
  ProFormDependency,
  ProFormSelect,
  ProFormSwitch,
  ProFormText,
} from '@ant-design/pro-components';
import { UploadOutlined } from '@ant-design/icons';
import { Button, Col, Form, Modal, Row, Upload } from 'antd';
import { useStyles } from '@/styles/section.style';
import type { PlanAssessment } from '../data.d';
import {
  assessmentOpinionMap,
  planReviewedStateMap,
  recordDepartNatureOptions,
  reviseStateMap,
} from '../constants';

interface Props {
  open: boolean;
  editData: PlanAssessment | null;
  planId: string;
  readonly?: boolean;
  onClose: () => void;
  onSave: (data: PlanAssessment) => void;
}

let _id = 0;
function nextId() { return `as${String(++_id).padStart(3, '0')}`; }

const AssessmentModal: React.FC<Props> = ({ open, editData, planId, readonly, onClose, onSave }) => {
  const { styles } = useStyles();
  const [form] = ProForm.useForm();

  const toFileNames = (v: unknown): string | undefined => {
    if (!v || !Array.isArray(v) || v.length === 0) return undefined;
    return v.map((f: any) => f.name).join(', ');
  };

  const fileValueProps = (value: unknown) => {
    if (!value) return { fileList: [] };
    if (Array.isArray(value)) return { fileList: value };
    return { fileList: [{ uid: '-1', name: String(value), status: 'done' }] };
  };

  return (
    <FormModal<PlanAssessment>
      title={readonly ? '查看评估记录' : editData ? '编辑评估记录' : '添加评估记录'}
      open={open}
      readonly={readonly}
      editData={editData}
      initialValues={{
        planReviewedState: '1',
        planReviewedComments: '2',
        reviseState: '1',
        isRecord: false,
      }}
      form={form}
      onClose={onClose}
      onFinish={async (values) => {
          onSave({
            id: editData?.id || nextId(),
            emergencyPlanId: planId,
            planReviewedDate: values.planReviewedDate,
            planReviewedState: values.planReviewedState,
            planReviewedComments: values.planReviewedComments,
            reviseState: values.reviseState,
            publishedRecentlyDate: values.planReviewedDate,
            reviewedRecordFiles: toFileNames(values.reviewedRecordFiles),
            planFiles: toFileNames(values.planFiles),
            isRecord: values.isRecord ? '1' : '0',
            recordedRecentlyDate: values.isRecord ? values.recordedRecentlyDate : undefined,
            recordNumber: values.isRecord ? values.recordNumber : undefined,
            recordDepart: values.isRecord ? values.recordDepart : undefined,
            recordDepartNature: values.isRecord ? values.recordDepartNature : undefined,
            recordReceipt: values.isRecord ? toFileNames(values.recordReceipt) : undefined,
          });
          onClose();
          return true;
        }}
    >
      <div className={styles.section}>评估信息</div>
      <Row gutter={16}>
        <Col span={12}>
          <ProFormDatePicker name="planReviewedDate" label="评估日期" rules={[{ required: true }]} />
        </Col>
        <Col span={12}>
          <ProFormSelect
            name="planReviewedState"
            label="评估状态"
            rules={[{ required: true }]}
            options={Object.entries(planReviewedStateMap).map(([k, v]) => ({ value: k, label: v }))}
          />
        </Col>
        <Col span={12}>
          <ProFormSelect
            name="planReviewedComments"
            label="评估意见"
            rules={[{ required: true }]}
            options={Object.entries(assessmentOpinionMap).map(([k, v]) => ({ value: k, label: v }))}
          />
        </Col>
        <Col span={12}>
          <ProFormSelect
            name="reviseState"
            label="修订状态"
            rules={[{ required: true }]}
            options={Object.entries(reviseStateMap).map(([k, v]) => ({ value: k, label: v }))}
          />
        </Col>
      </Row>

      <div className={styles.section}>附件</div>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="reviewedRecordFiles"
            label="评估记录附件"
            valuePropName="fileList"
            getValueFromEvent={(e) => e?.fileList}
            getValueProps={fileValueProps}
          >
            <Upload beforeUpload={() => false} maxCount={1} disabled={readonly}
              onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
            >
              <Button icon={<UploadOutlined />}>上传附件</Button>
            </Upload>
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item
            name="planFiles"
            label="应急预案附件"
            valuePropName="fileList"
            getValueFromEvent={(e) => e?.fileList}
            getValueProps={fileValueProps}
          >
            <Upload beforeUpload={() => false} maxCount={1} disabled={readonly}
              onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
            >
              <Button icon={<UploadOutlined />}>上传附件</Button>
            </Upload>
          </Form.Item>
        </Col>
      </Row>

      <div className={styles.section}>备案信息</div>
      <Row gutter={16}>
        <Col span={12}>
          <ProFormSwitch name="isRecord" label="是否需要备案" />
        </Col>
      </Row>
      <ProFormDependency name={['isRecord']}>
        {({ isRecord }) =>
          isRecord ? (
            <Row gutter={16}>
              <Col span={12}>
                <ProFormDatePicker name="recordedRecentlyDate" label="最近备案日期" rules={[{ required: true }]} />
              </Col>
              <Col span={12}>
                <ProFormText name="recordNumber" label="备案编号" rules={[{ required: true }]} placeholder="输入备案编号" />
              </Col>
              <Col span={12}>
                <ProFormText name="recordDepart" label="备案部门" rules={[{ required: true }]} placeholder="输入备案部门名称" />
              </Col>
              <Col span={12}>
                <ProFormSelect
                  name="recordDepartNature"
                  label="备案部门性质"
                  rules={[{ required: true }]}
                  options={recordDepartNatureOptions}
                />
              </Col>
              <Col span={12}>
                <Form.Item
                  name="recordReceipt"
                  label="备案回执"
                  rules={[{ required: true, message: '请上传备案回执' }]}
                  valuePropName="fileList"
                  getValueFromEvent={(e) => e?.fileList}
                  getValueProps={fileValueProps}
                >
                  <Upload beforeUpload={() => false} maxCount={1} disabled={readonly}
                    onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
                  >
                    <Button icon={<UploadOutlined />}>上传回执</Button>
                  </Upload>
                </Form.Item>
              </Col>
            </Row>
          ) : null
        }
      </ProFormDependency>
    </FormModal>
  );
};

export default AssessmentModal;
