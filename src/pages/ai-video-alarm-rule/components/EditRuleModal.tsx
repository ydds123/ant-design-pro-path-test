import type { FC } from 'react';
import { useEffect } from 'react';
import { Modal, Row, Col, Tag, Tooltip, Button, message } from 'antd';
import {
  ProForm,
  ProFormSwitch,
  ProFormSelect,
  ProFormDependency,
} from '@ant-design/pro-components';
import { createStyles } from 'antd-style';
import type { ConsequenceSeverity, EventRule, HandleStaff, NoticeRule } from '../data.d';
import { severityMap, responseTimeLimitMap, priorityColorMap, computePriority } from '../constants';
import { hasSelectedTargets } from '../helpers';
import NoticeRulesEditor from './NoticeRulesEditor';
import PushTargetEditor from './PushTargetEditor';

const severityOptions = Object.entries(severityMap).map(([k, v]) => ({ value: k, label: v }));
const responseTimeLimitOptions = Object.entries(responseTimeLimitMap).map(([k, v]) => ({ value: k, label: v }));

const useStyles = createStyles(({ token }) => ({
  section: {
    background: token.colorFillAlter,
    borderLeft: `3px solid ${token.colorPrimary}`,
    padding: '6px 12px',
    marginBottom: 16,
    marginTop: 8,
    fontWeight: 600,
    color: token.colorPrimary,
    gridColumn: '1 / -1',
  },
  note: {
    marginBottom: token.marginMD,
    color: token.colorTextSecondary,
    fontSize: token.fontSize,
  },
}));

interface EditRuleModalProps {
  open: boolean;
  editingRecord: EventRule | null;
  readonly?: boolean;
  previewMode?: boolean;
  entryTitle?: string;
  onFinish: (values: EventRule) => void;
  onCancel: () => void;
}

const EditRuleModal: FC<EditRuleModalProps> = ({ open, editingRecord, readonly = false, previewMode = false, entryTitle, onFinish, onCancel }) => {
  const { styles } = useStyles();
  const [formInstance] = ProForm.useForm<EventRule>();
  const title = readonly ? '查看' : '编辑';

  useEffect(() => {
    if (open && editingRecord) {
      formInstance.resetFields();
      formInstance.setFieldsValue(editingRecord);
    }
  }, [open, editingRecord, formInstance]);

  const handleFinish = async (values: EventRule) => {
    if (!editingRecord) return;
    const priority = computePriority(values.consequenceSeverity, values.responseTimeLimit);
    onFinish({ ...editingRecord, ...values, priority } as EventRule);
    message.success('规则已更新');
    return true;
  };

  const validateHandleStaff = async (_: unknown, value?: HandleStaff) => {
    if (readonly || hasSelectedTargets(value)) return Promise.resolve();
    return Promise.reject(new Error('请选择报警处理人员'));
  };

  const validateNoticeRules = async (_: unknown, value?: NoticeRule[]) => {
    if (readonly || !value?.length) return Promise.resolve();

    for (const item of value) {
      if (!item.time || item.time <= 0) {
        return Promise.reject(new Error('请为每条分级通知填写大于 0 的超时时间'));
      }
      if (!hasSelectedTargets(item)) {
        return Promise.reject(new Error('请为每条分级通知选择至少一种通知对象'));
      }
    }

    return Promise.resolve();
  };

  const formContent = (
    <ProForm<EventRule>
      form={formInstance}
      onFinish={handleFinish}
      layout="vertical"
      submitter={false}
      readonly={readonly}
    >
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSwitch name="isSubscribed" label="订阅状态" />
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={12}>
            <ProFormSelect
              name="consequenceSeverity"
              label="后果严重性"
              options={severityOptions}
              rules={[{ required: true, message: '请选择后果严重性' }]}
            />
          </Col>
          <Col span={12}>
            <ProFormSelect
              name="responseTimeLimit"
              label="允许响应时间"
              options={responseTimeLimitOptions}
              rules={[{ required: true, message: '请选择允许响应时间' }]}
            />
          </Col>
        </Row>
        <ProFormDependency name={['consequenceSeverity', 'responseTimeLimit']}>
          {({ consequenceSeverity, responseTimeLimit }) => {
            const priority = computePriority(consequenceSeverity as ConsequenceSeverity, responseTimeLimit as any);
            const color = priority ? priorityColorMap[priority] : undefined;
            const matrixTooltip = (
              <div style={{ fontFamily: 'monospace', lineHeight: 1.8 }}>
                <div style={{ marginBottom: 4, fontWeight: 600 }}>优先级计算矩阵</div>
                <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '2px 8px', border: '1px solid #434343' }}></th>
                      <th style={{ padding: '2px 8px', border: '1px solid #434343' }}>≤ 5分钟</th>
                      <th style={{ padding: '2px 8px', border: '1px solid #434343' }}>5–15分钟</th>
                      <th style={{ padding: '2px 8px', border: '1px solid #434343' }}>&gt; 15分钟</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', fontWeight: 600 }}>高</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'red' }}>一级紧急</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'red' }}>一级紧急</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'orange' }}>二级重要</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', fontWeight: 600 }}>中</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'red' }}>一级紧急</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'orange' }}>二级重要</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'gold' }}>三级一般</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', fontWeight: 600 }}>低</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'orange' }}>二级重要</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'gold' }}>三级一般</td>
                      <td style={{ padding: '2px 8px', border: '1px solid #434343', color: 'gold' }}>三级一般</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
            return (
              <div style={{ marginBottom: 24, padding: '10px 16px', background: '#fafafa', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ color: 'rgba(0,0,0,0.65)' }}>
                  报警优先级
                  <Tooltip title={matrixTooltip} color="#1f1f1f" overlayInnerStyle={{ maxWidth: 360 }}>
                    <span style={{ marginLeft: 4, cursor: 'help', color: '#999', fontWeight: 'bold' }}>?</span>
                  </Tooltip>
                </span>
                {priority ? (
                  <Tag color={color} style={{ fontSize: 14, padding: '2px 12px' }}>{priority}</Tag>
                ) : (
                  <span style={{ color: '#ccc' }}>请选择后果严重性和允许响应时间</span>
                )}
              </div>
            );
          }}
        </ProFormDependency>
        <div className={styles.section}>报警处理人员</div>
        <div className={styles.note}>报警处理人员（默认所有处理人员都会收到通知）</div>
        <ProForm.Item
          name="handlestaff"
          rules={[{ validator: validateHandleStaff }]}
        >
          <PushTargetEditor
            readonly={readonly}
            modalTitle="选择报警处理人员"
          />
        </ProForm.Item>
        <div className={styles.section}>分级通知规则</div>
        <div className={styles.note}>补充分级通知人员</div>
        <ProForm.Item
          name="noticeRules"
          rules={[{ validator: validateNoticeRules }]}
        >
          <NoticeRulesEditor readonly={readonly} />
        </ProForm.Item>
      </ProForm>
  );

  if (previewMode) {
    if (!open) return null;
    return (
      <div style={{ marginTop: 16 }} data-prd-container="modal-form">
        <h1 style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>
          {entryTitle}
        </h1>
        <div style={{ background: '#fff', borderRadius: 6, border: '1px solid #f0f0f0', boxShadow: '0 6px 16px rgba(0,0,0,0.08)', padding: '0 20px 20px' }}>
          <div style={{ paddingTop: 16, paddingBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'rgba(0,0,0,0.88)' }}>
              {title}报警规则 — {editingRecord?.eventTypeName} ({editingRecord?.brandEventCode})
            </h2>
          </div>
          {formContent}
          {!readonly && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16, gap: 8 }}>
              <Button onClick={onCancel}>取消</Button>
              <Button type="primary" onClick={() => formInstance.submit()}>确定</Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <Modal
      title={`${title}报警规则 — ${editingRecord?.eventTypeName} (${editingRecord?.brandEventCode})`}
      open={open}
      onOk={() => formInstance.submit()}
      onCancel={onCancel}
      destroyOnHidden
      width={960}
      okButtonProps={{ style: { display: readonly ? 'none' : undefined } }}
      cancelText={readonly ? '关闭' : '取消'}
    >
      {formContent}
    </Modal>
  );
};

export default EditRuleModal;
