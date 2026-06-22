import { ProForm, ProFormDatePicker, ProFormDependency, ProFormDigit, ProFormSelect, ProFormSwitch, ProFormText, ProFormTextArea } from '@ant-design/pro-components';
import { UploadOutlined } from '@ant-design/icons';
import { Button, Col, Form, Modal, Row, Space, Table, Tabs, Upload, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { useStyles } from '@/styles/section.style';
import type {
  PlanAssessment,
  PlanEvacuation,
  PlanFullData,
  PlanMeasure,
  PlanProcess,
  PlanStructure,
  RescueGroup,
  RescueMember,
  ResponseLevel,
} from '../data.d';
import {
  accidentTypeEnvironmentalProtectionOptions,
  accidentTypeSafetyOptions,
  assessmentOpinionMap,
  groupTypeMap,
  hazardSourceOptions,
  personnelTypeByGroup,
  personnelTypeMap,
  planCentralizedOptions,
  planLevelMap,
  planReviewedStateMap,
  planTypeMap,
  recordDepartNatureOptions,
  responseLevelOptions,
  reviseStateMap,
} from '../constants';
import AddMemberModal from './AddMemberModal';
import AssessmentModal from './AssessmentModal';
import EvacuationModal from './EvacuationModal';
import LinkGroupModal from './LinkGroupModal';
import MeasureModal from './MeasureModal';
import ProcessModal from './ProcessModal';
import ResponseLevelModal from './ResponseLevelModal';
import StructureModal from './StructureModal';

interface Props {
  open: boolean;
  planId: string | null;
  readonly: boolean;
  previewMode?: boolean;
  entryTitle?: string;
  plans: PlanFullData[];
  onClose: () => void;
  onSave: (data: PlanFullData) => void;
}

function emptyPlan(): PlanFullData {
  const id = `plan-${String(Date.now()).slice(-6)}`;
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const today = dayjs().format('YYYY-MM-DD');
  return {
    base: {
      id,
      planCode: `YP-${String(Date.now()).slice(-6)}`,
      companyCode: 'COMP001',
      areaCode: '330604',
      planName: '',
      planType: '1',
      planLevel: '3',
      planReviewDate: today,
      planReviewComments: '',
      riskHasToldYesOrNo: '0',
      publishedFirstTimeDate: today,
      isRecord: '0',
      publishedRecentlyDate: today,
      reviewedRecentlyDate: '',
      reviewedRecentlyCycle: 3,
      planReviewedState: '1',
      planReviewedComments: '2',
      planCentralized: '1',
      reviseState: '1',
      deleted: '0',
      createDate: now,
      createBy: 'admin',
      updateDate: now,
      updateBy: 'admin',
    },
    structures: [],
    levels: [],
    groups: [],
    members: [],
    processes: [],
    measures: [],
    evacuations: [],
    assessments: [],
  };
}

const PlanEditModal: React.FC<Props> = ({
  open,
  planId,
  readonly,
  previewMode = false,
  entryTitle,
  plans,
  onClose,
  onSave,
}) => {
  const { styles } = useStyles();
  const [form] = ProForm.useForm();
  const [plan, setPlan] = useState<PlanFullData>(emptyPlan());
  const [activeTab, setActiveTab] = useState('structure');
  const defaultTitle = planId ? (readonly ? '查看应急预案' : '编辑应急预案') : '新增应急预案';
  const previewHeading = entryTitle || '触发入口：点击「新增预案」弹出';

  const toFileNames = (v: unknown): string | undefined => {
    if (!v || !Array.isArray(v) || v.length === 0) return undefined;
    return v.map((f: any) => f.name).join(', ');
  };

  const fileValueProps = (value: unknown) => {
    if (!value) return { fileList: [] };
    if (Array.isArray(value)) return { fileList: value };
    return { fileList: [{ uid: '-1', name: String(value), status: 'done' }] };
  };

  // Sub-modal state
  const [structureOpen, setStructureOpen] = useState(false);
  const [structureEdit, setStructureEdit] = useState<PlanStructure | null>(null);
  const [processOpen, setProcessOpen] = useState(false);
  const [processEdit, setProcessEdit] = useState<PlanProcess | null>(null);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [measureEdit, setMeasureEdit] = useState<PlanMeasure | null>(null);
  const [evacOpen, setEvacOpen] = useState(false);
  const [evacEdit, setEvacEdit] = useState<PlanEvacuation | null>(null);
  const [assessmentOpen, setAssessmentOpen] = useState(false);
  const [assessmentEdit, setAssessmentEdit] = useState<PlanAssessment | null>(null);

  // Emergency org sub-modal state
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [levelEdit, setLevelEdit] = useState<ResponseLevel | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupEdit, setGroupEdit] = useState<{ levelId: string; group?: RescueGroup } | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberEdit, setMemberEdit] = useState<{ groupId: string; groupType: string; member?: RescueMember } | null>(
    null,
  );

  // Load plan data
  useEffect(() => {
    if (!open) return;
    if (planId) {
      const found = plans.find((p) => p.base.id === planId);
      setPlan(found ? JSON.parse(JSON.stringify(found)) : emptyPlan());
    } else {
      setPlan(emptyPlan());
    }
    form.resetFields();
    setActiveTab('base');
  }, [open, planId]);

  // Sync form values when plan changes
  useEffect(() => {
    form.setFieldsValue({
      ...plan.base,
      isRecord: plan.base.isRecord === '1',
      riskHasToldYesOrNo: plan.base.riskHasToldYesOrNo === '1',
      isInvolveHazardSource: plan.base.isInvolveHazardSource === '1',
      hazardSourceId: plan.base.hazardSourceId ? plan.base.hazardSourceId.split(',') : undefined,
    });
  }, [plan.base, form]);

  const handleSave = () => {
    const values = form.getFieldsValue();
    const updatedPlan = {
      ...plan,
      base: {
        ...plan.base,
        ...values,
        isRecord: values.isRecord ? '1' : '0',
        riskHasToldYesOrNo: values.riskHasToldYesOrNo ? '1' : '0',
        isInvolveHazardSource: values.isInvolveHazardSource ? '1' : '0',
        hazardSourceId: Array.isArray(values.hazardSourceId) ? values.hazardSourceId.join(',') : values.hazardSourceId,
        planFiles: toFileNames(values.planFiles) ?? plan.base.planFiles,
        riskHasToldMaterial: toFileNames(values.riskHasToldMaterial) ?? plan.base.riskHasToldMaterial,
        planToRecordMaterial: toFileNames(values.planToRecordMaterial) ?? plan.base.planToRecordMaterial,
      },
    };
    onSave(updatedPlan);
    message.success('保存成功');
    onClose();
  };

  // ─── Structure Tab ───
  const structureColumns: ColumnsType<PlanStructure> = [
    { title: '序号', width: 60, render: (_, __, i) => i + 1 },
    { title: '目录名称', dataIndex: 'directoryName', ellipsis: true },
    { title: '内容', dataIndex: 'content', ellipsis: true, width: 300 },
    { title: '排序', dataIndex: 'sortOrder', width: 70 },
    { title: '最后修改时间', dataIndex: 'updatedAt', width: 160 },
    {
      title: '操作',
      width: 120,
      render: (_, r) =>
        readonly ? null : (
          <Space size="small">
            <a
              onClick={() => {
                setStructureEdit(r);
                setStructureOpen(true);
              }}
            >
              编辑
            </a>
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: `确定删除章节「${r.directoryName}」？`,
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      structures: prev.structures.filter((s) => s.id !== r.id),
                    })),
                });
              }}
            >
              删除
            </a>
          </Space>
        ),
    },
  ];

  // ─── Emergency Org Tab ───
  const levelExpandedRow = (level: ResponseLevel) => {
    const levelGroups = plan.groups.filter((g) => g.responseLevelId === level.id);
    const groupColumns: ColumnsType<RescueGroup> = [
      { title: '小组名称', dataIndex: 'groupName' },
      {
        title: '小组类别',
        dataIndex: 'groupType',
        render: (_, r) => groupTypeMap[r.groupType] || '-',
      },
      { title: '职责', dataIndex: 'responsibility', ellipsis: true },
      {
        title: '成员数',
        width: 70,
        render: (_, r) => plan.members.filter((m) => m.groupId === r.id).length,
      },
      {
        title: '操作',
        width: 180,
        render: (_, r) =>
          readonly ? null : (
            <Space size="small">
              <a onClick={() => { setMemberEdit({ groupId: r.id, groupType: r.groupType }); setMemberModalOpen(true); }}>
                +成员
              </a>
              <a
                onClick={() => {
                  setGroupEdit({ levelId: level.id, group: r });
                  setGroupModalOpen(true);
                }}
              >
                编辑
              </a>
              <a
                style={{ color: '#ff4d4f' }}
                onClick={() => {
                  Modal.confirm({
                    title: '确认移除',
                    content: `移除小组「${r.groupName}」将同时移除其下所有成员，确定继续？`,
                    okText: '确认移除',
                    okType: 'danger',
                    cancelText: '取消',
                    onOk: () =>
                      setPlan((prev) => ({
                        ...prev,
                        groups: prev.groups.filter((g) => g.id !== r.id),
                        members: prev.members.filter((m) => m.groupId !== r.id),
                      })),
                  });
                }}
              >
                移除
              </a>
            </Space>
          ),
      },
    ];

    const groupExpandedRow = (group: RescueGroup) => {
      const groupMembers = plan.members.filter((m) => m.groupId === group.id);
      const memberColumns: ColumnsType<RescueMember> = [
        { title: '人员姓名', dataIndex: 'personnelName' },
        {
          title: '人员类型',
          dataIndex: 'personnelType',
          render: (_, r) => personnelTypeMap[r.personnelType] || '-',
        },
        { title: '联系电话', dataIndex: 'phone' },
        {
          title: '操作',
          width: 120,
          render: (_, r) =>
            readonly ? null : (
              <Space size="small">
                <a
                  onClick={() => {
                    setMemberEdit({ groupId: group.id, groupType: group.groupType, member: r });
                    setMemberModalOpen(true);
                  }}
                >
                  编辑
                </a>
                <a
                  style={{ color: '#ff4d4f' }}
                  onClick={() => {
                    Modal.confirm({
                      title: '确认移除',
                      content: `确定移除成员「${r.personnelName}」？`,
                      okText: '确认移除',
                      okType: 'danger',
                      cancelText: '取消',
                      onOk: () =>
                        setPlan((prev) => ({
                          ...prev,
                          members: prev.members.filter((m) => m.id !== r.id),
                        })),
                    });
                  }}
                >
                  移除
                </a>
              </Space>
            ),
        },
      ];

      return (
        <Table
          rowKey="id"
          columns={memberColumns}
          dataSource={groupMembers}
          pagination={false}
          size="small"
          locale={{ emptyText: '该小组暂无成员，点击添加' }}
        />
      );
    };

    return (
      <div style={{ padding: '0 24px 16px' }}>
        <div style={{ marginBottom: 8 }}>
          {!readonly && (
            <Button
              size="small"
              type="link"
              onClick={() => {
                setGroupEdit({ levelId: level.id });
                setGroupModalOpen(true);
              }}
            >
              + 关联小组
            </Button>
          )}
        </div>
        <Table
          rowKey="id"
          columns={groupColumns}
          dataSource={levelGroups}
          pagination={false}
          size="small"
          expandable={{ expandedRowRender: groupExpandedRow }}
          locale={{ emptyText: '该级别下暂未关联应急小组，点击关联' }}
        />
      </div>
    );
  };

  const levelColumns: ColumnsType<ResponseLevel> = [
    { title: '响应级别', dataIndex: 'responseLevel', width: 100 },
    { title: '响应标准', dataIndex: 'responseStandard', ellipsis: true },
    { title: '响应程序', dataIndex: 'responseProgram', ellipsis: true },
    {
      title: '已关联小组数',
      width: 110,
      render: (_, r) => plan.groups.filter((g) => g.responseLevelId === r.id).length,
    },
    {
      title: '操作',
      width: 120,
      render: (_, r) =>
        readonly ? null : (
          <Space size="small">
            <a
              onClick={() => {
                setLevelEdit(r);
                setLevelModalOpen(true);
              }}
            >
              编辑
            </a>
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                const childGroups = plan.groups.filter((g) => g.responseLevelId === r.id);
                const childMemberCount = childGroups.reduce(
                  (acc, g) => acc + plan.members.filter((m) => m.groupId === g.id).length,
                  0,
                );
                Modal.confirm({
                  title: '确认删除',
                  content: `删除「${r.responseLevel}」将同时删除其下 ${childGroups.length} 个小组和 ${childMemberCount} 名成员，确定继续？`,
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      levels: prev.levels.filter((l) => l.id !== r.id),
                      groups: prev.groups.filter((g) => g.responseLevelId !== r.id),
                      members: prev.members.filter(
                        (m) => !childGroups.some((g) => g.id === m.groupId),
                      ),
                    })),
                });
              }}
            >
              删除
            </a>
          </Space>
        ),
    },
  ];

  // ─── Process Tab ───
  const processColumns: ColumnsType<PlanProcess> = [
    { title: '序号', width: 60, render: (_, __, i) => i + 1 },
    { title: '流程名称', dataIndex: 'processName', ellipsis: true },
    { title: '内容', dataIndex: 'content', ellipsis: true, width: 300 },
    { title: '附件', dataIndex: 'attachment', width: 150, render: (v) => v || '-' },
    { title: '最后修改时间', dataIndex: 'updatedAt', width: 160 },
    {
      title: '操作',
      width: 120,
      render: (_, r) =>
        readonly ? null : (
          <Space size="small">
            <a
              onClick={() => {
                setProcessEdit(r);
                setProcessOpen(true);
              }}
            >
              编辑
            </a>
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: `确定删除流程「${r.processName}」？`,
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      processes: prev.processes.filter((p) => p.id !== r.id),
                    })),
                });
              }}
            >
              删除
            </a>
          </Space>
        ),
    },
  ];

  // ─── Measure Tab ───
  const measureColumns: ColumnsType<PlanMeasure> = [
    { title: '序号', width: 60, render: (_, __, i) => i + 1 },
    {
      title: '处置措施',
      dataIndex: 'disposalMeasures',
      ellipsis: true,
      render: (v) => (v.length > 50 ? v.slice(0, 50) + '…' : v),
    },
    { title: '最后修改时间', dataIndex: 'updatedAt', width: 160 },
    {
      title: '操作',
      width: 120,
      render: (_, r) =>
        readonly ? null : (
          <Space size="small">
            <a
              onClick={() => {
                setMeasureEdit(r);
                setMeasureOpen(true);
              }}
            >
              编辑
            </a>
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: '确定删除该处置措施？',
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      measures: prev.measures.filter((p) => p.id !== r.id),
                    })),
                });
              }}
            >
              删除
            </a>
          </Space>
        ),
    },
  ];

  // ─── Evacuation Tab ───
  const evacColumns: ColumnsType<PlanEvacuation> = [
    { title: '序号', width: 60, render: (_, __, i) => i + 1 },
    {
      title: '经纬度',
      width: 180,
      render: (_, r) => `${r.longitude.toFixed(6)}, ${r.latitude.toFixed(6)}`,
    },
    { title: '路线范围', dataIndex: 'routeScope', ellipsis: true },
    {
      title: '操作',
      width: 120,
      render: (_, r) => (
        <Space size="small">
          <a
            onClick={() => {
              setEvacEdit(r);
              setEvacOpen(true);
            }}
          >
            {readonly ? '查看' : '编辑'}
          </a>
          {!readonly && (
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: '确定删除该疏散路线？',
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      evacuations: prev.evacuations.filter((e) => e.id !== r.id),
                    })),
                });
              }}
            >
              删除
            </a>
          )}
        </Space>
      ),
    },
  ];

  // ─── Assessment Tab ───
  const assessmentColumns: ColumnsType<PlanAssessment> = [
    { title: '评估日期', dataIndex: 'planReviewedDate', width: 110 },
    { title: '最近发布日期', dataIndex: 'publishedRecentlyDate', width: 110 },
    {
      title: '评估状态',
      dataIndex: 'planReviewedState',
      width: 90,
      render: (_, r) => {
        const label = planReviewedStateMap[r.planReviewedState] || '-';
        return r.planReviewedState === '2' ? <span style={{ color: '#ff4d4f' }}>{label}</span> : label;
      },
    },
    {
      title: '评估意见',
      dataIndex: 'planReviewedComments',
      width: 100,
      render: (_, r) => assessmentOpinionMap[r.planReviewedComments] || '-',
    },
    {
      title: '修订状态',
      dataIndex: 'reviseState',
      width: 100,
      render: (_, r) => {
        const label = reviseStateMap[r.reviseState] || '-';
        const needsRev = r.planReviewedComments === '1' && r.reviseState === '2';
        return needsRev ? <span style={{ color: '#faad14' }}>{label}</span> : label;
      },
    },
    {
      title: '是否需要备案',
      dataIndex: 'isRecord',
      width: 80,
      render: (_, r) => (r.isRecord === '1' ? '是' : '否'),
    },
    {
      title: '备案编号',
      dataIndex: 'recordNumber',
      width: 140,
      render: (_, r) => (r.isRecord === '1' ? r.recordNumber || '-' : '-'),
    },
    {
      title: '操作',
      width: 120,
      render: (_, r) => (
        <Space size="small">
          <a
            onClick={() => {
              setAssessmentEdit(r);
              setAssessmentOpen(true);
            }}
          >
            {readonly ? '查看' : '编辑'}
          </a>
          {!readonly && (
            <a
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除',
                  content: '确定删除该评估记录？（不影响主表）',
                  okText: '确认删除',
                  okType: 'danger',
                  cancelText: '取消',
                  onOk: () =>
                    setPlan((prev) => ({
                      ...prev,
                      assessments: prev.assessments.filter((a) => a.id !== r.id),
                    })),
                });
              }}
            >
              删除
            </a>
          )}
        </Space>
      ),
    },
  ];

  // ─── Main Modal ───
  const modalContent = (
    <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          tabBarStyle={{ position: 'sticky', top: 0, zIndex: 10, background: '#fff', marginBottom: 0 }}
          items={[
            {
              key: 'base',
              label: '基础信息',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  <ProForm
                    form={form}
                    layout="vertical"
                    disabled={readonly}
                    submitter={false}
                    initialValues={{
                      ...plan.base,
                      isRecord: plan.base.isRecord === '1',
                      riskHasToldYesOrNo: plan.base.riskHasToldYesOrNo === '1',
                      isInvolveHazardSource: plan.base.isInvolveHazardSource === '1',
                    }}
                  >
                    <div className={styles.section}>基础信息</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormText name="planCode" label="预案编码" rules={[{ required: true, message: '请输入预案编码' }]} fieldProps={{ maxLength: 36 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="planName" label="预案名称" rules={[{ required: true, message: '请输入预案名称' }]} fieldProps={{ maxLength: 200 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="areaCode" label="行政区划" rules={[{ required: true, message: '请输入行政区划' }]} fieldProps={{ maxLength: 6 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormText name="preparationDePartment" label="编制单位" fieldProps={{ maxLength: 50 }} />
                      </Col>
                    </Row>

                    <div className={styles.section}>分类与归口</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormSelect name="planType" label="预案类别" rules={[{ required: true }]} options={Object.entries(planTypeMap).map(([k, v]) => ({ value: k, label: v }))} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="planLevel" label="预案等级" rules={[{ required: true }]} options={Object.entries(planLevelMap).map(([k, v]) => ({ value: k, label: v }))} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="planCentralized" label="预案归口" rules={[{ required: true }]} options={planCentralizedOptions} />
                      </Col>
                    </Row>
                    <ProFormDependency name={['planCentralized']}>
                      {({ planCentralized }) => {
                        if (planCentralized === '1') {
                          return (
                            <Row gutter={16}>
                              <Col span={12}>
                                <ProFormSelect name="accidentTypeSafety" label="事故分类（安全）" rules={[{ required: true, message: '请选择事故分类' }]} options={accidentTypeSafetyOptions} showSearch />
                              </Col>
                              <Col span={12}>
                                <ProFormSwitch name="isInvolveHazardSource" label="是否涉及重大危险源" />
                              </Col>
                              <ProFormDependency name={['isInvolveHazardSource']}>
                                {({ isInvolveHazardSource }) =>
                                  isInvolveHazardSource ? (
                                    <Col span={24}>
                                      <ProFormSelect
                                        name="hazardSourceId"
                                        label="涉及重大危险源"
                                        mode="multiple"
                                        rules={[{ required: true, message: '请选择重大危险源' }]}
                                        options={hazardSourceOptions}
                                        showSearch
                                        placeholder="请选择重大危险源"
                                      />
                                    </Col>
                                  ) : null
                                }
                              </ProFormDependency>
                            </Row>
                          );
                        }
                        if (planCentralized === '2') {
                          return (
                            <Row gutter={16}>
                              <Col span={12}>
                                <ProFormSelect name="accidentTypeEnvironmentalProtection" label="事故分类（环保）" rules={[{ required: true, message: '请选择事故分类' }]} options={accidentTypeEnvironmentalProtectionOptions} />
                              </Col>
                            </Row>
                          );
                        }
                        return null;
                      }}
                    </ProFormDependency>

                    <div className={styles.section}>评审信息</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormDatePicker name="planReviewDate" label="预案评审日期" rules={[{ required: true }]} />
                      </Col>
                      <Col span={12}>
                        <ProFormDigit name="reviewedRecentlyCycle" label="定期评估周期（年）" rules={[{ required: true }]} fieldProps={{ min: 1, max: 99, precision: 0 }} />
                      </Col>
                      <Col span={24}>
                        <ProFormTextArea name="planReviewComments" label="预案评审意见" rules={[{ required: true }]} fieldProps={{ maxLength: 500, rows: 3 }} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="planReviewedState" label="评估状态" rules={[{ required: true }]} options={Object.entries(planReviewedStateMap).map(([k, v]) => ({ value: k, label: v }))} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="planReviewedComments" label="评估意见" rules={[{ required: true }]} options={Object.entries(assessmentOpinionMap).map(([k, v]) => ({ value: k, label: v }))} />
                      </Col>
                      <Col span={12}>
                        <ProFormSelect name="reviseState" label="修订状态" rules={[{ required: true }]} options={Object.entries(reviseStateMap).map(([k, v]) => ({ value: k, label: v }))} />
                      </Col>
                      <Col span={12}>
                        <ProFormDatePicker name="reviewedRecentlyDate" label="最近评估日期" disabled />
                      </Col>
                    </Row>

                    <div className={styles.section}>发布与附件</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormDatePicker name="publishedFirstTimeDate" label="初次发布日期" />
                      </Col>
                      <Col span={12}>
                        <ProFormDatePicker name="publishedRecentlyDate" label="最近发布日期" rules={[{ required: true }]} />
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          name="planFiles"
                          label="应急预案附件"
                          valuePropName="fileList"
                          getValueFromEvent={(e: any) => e?.fileList}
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

                    <div className={styles.section}>风险告知</div>
                    <Row gutter={16}>
                      <Col span={12}>
                        <ProFormSwitch name="riskHasToldYesOrNo" label="风险是否告知周边单位" />
                      </Col>
                    </Row>
                    <ProFormDependency name={['riskHasToldYesOrNo']}>
                      {({ riskHasToldYesOrNo }) =>
                        riskHasToldYesOrNo ? (
                          <Row gutter={16}>
                            <Col span={12}>
                              <Form.Item
                                name="riskHasToldMaterial"
                                label="风险告知文件"
                                rules={[{ required: true, message: '请上传风险告知文件' }]}
                                valuePropName="fileList"
                                getValueFromEvent={(e: any) => e?.fileList}
                                getValueProps={fileValueProps}
                              >
                                <Upload beforeUpload={() => false} maxCount={1} disabled={readonly}
                                  onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
                                >
                                  <Button icon={<UploadOutlined />}>上传文件</Button>
                                </Upload>
                              </Form.Item>
                            </Col>
                          </Row>
                        ) : null
                      }
                    </ProFormDependency>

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
                              <ProFormDatePicker name="recordFirstTimeDate" label="初次备案日期" rules={[{ required: true }]} />
                            </Col>
                            <Col span={12}>
                              <ProFormText name="recordNumber" label="备案编号" rules={[{ required: true }]} fieldProps={{ maxLength: 50 }} />
                            </Col>
                            <Col span={12}>
                              <ProFormText name="recordDepart" label="备案部门" rules={[{ required: true }]} fieldProps={{ maxLength: 100 }} />
                            </Col>
                            <Col span={12}>
                              <ProFormSelect name="recordDepartNature" label="备案部门性质" rules={[{ required: true }]} options={recordDepartNatureOptions} />
                            </Col>
                            <Col span={12}>
                              <ProFormDatePicker name="recordedRecentlyDate" label="最近备案日期" rules={[{ required: true }]} />
                            </Col>
                            <Col span={12}>
                              <Form.Item
                                name="planToRecordMaterial"
                                label="预案备案登记资料"
                                rules={[{ required: true, message: '请上传备案登记资料' }]}
                                valuePropName="fileList"
                                getValueFromEvent={(e: any) => e?.fileList}
                                getValueProps={fileValueProps}
                              >
                                <Upload beforeUpload={() => false} maxCount={1} disabled={readonly}
                                  onPreview={(file) => { Modal.info({ title: '预览', content: file.name }); }}
                                >
                                  <Button icon={<UploadOutlined />}>上传资料</Button>
                                </Upload>
                              </Form.Item>
                            </Col>
                          </Row>
                        ) : null
                      }
                    </ProFormDependency>
                  </ProForm>
                </div>
              ),
            },
            {
              key: 'structure',
              label: '预案结构',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setStructureEdit(null);
                        setStructureOpen(true);
                      }}
                    >
                      + 添加章节
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={structureColumns}
                    dataSource={plan.structures}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '尚未添加预案结构章节' }}
                  />
                </div>
              ),
            },
            {
              key: 'emergency-org',
              label: '应急机构',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setLevelEdit(null);
                        setLevelModalOpen(true);
                      }}
                    >
                      + 添加响应级别
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={levelColumns}
                    dataSource={plan.levels}
                    pagination={false}
                    size="small"
                    scroll={{ y: 550 }}
                    expandable={{ expandedRowRender: levelExpandedRow }}
                    locale={{ emptyText: '尚未配置应急响应级别，点击上方按钮添加' }}
                  />
                </div>
              ),
            },
            {
              key: 'process',
              label: '预案流程',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setProcessEdit(null);
                        setProcessOpen(true);
                      }}
                    >
                      + 添加流程
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={processColumns}
                    dataSource={plan.processes}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '尚未添加预案流程步骤' }}
                  />
                </div>
              ),
            },
            {
              key: 'measure',
              label: '处置措施',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setMeasureEdit(null);
                        setMeasureOpen(true);
                      }}
                    >
                      + 添加处置措施
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={measureColumns}
                    dataSource={plan.measures}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '尚未添加处置措施' }}
                  />
                </div>
              ),
            },
            {
              key: 'evacuation',
              label: '疏散路线',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setEvacEdit(null);
                        setEvacOpen(true);
                      }}
                    >
                      + 添加疏散路线
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={evacColumns}
                    dataSource={plan.evacuations}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '尚未添加疏散路线' }}
                  />
                </div>
              ),
            },
            {
              key: 'assessment',
              label: '评估记录',
              children: (
                <div style={{ paddingTop: 12, minHeight: 'calc(100vh - 290px)' }}>
                  {!readonly && (
                    <Button
                      type="primary"
                      size="small"
                      style={{ marginBottom: 12 }}
                      onClick={() => {
                        setAssessmentEdit(null);
                        setAssessmentOpen(true);
                      }}
                    >
                      + 添加评估记录
                    </Button>
                  )}
                  <Table
                    rowKey="id"
                    columns={assessmentColumns}
                    dataSource={plan.assessments}
                    pagination={false}
                    size="small"
                    scroll={{ y: 450 }}
                    locale={{ emptyText: '暂无评估记录，点击上方按钮添加' }}
                  />
                </div>
              ),
            },
          ]}
    />
  );

  const footerContent = (
    <Space>
      <Button onClick={onClose}>关闭</Button>
      {!readonly && (
        <Button type="primary" onClick={handleSave}>
          保存并关闭
        </Button>
      )}
    </Space>
  );

  return (
    <>
      {previewMode ? (
        open ? (
          <div style={{ marginTop: 16 }}>
            <div
              style={{
                marginBottom: 12,
                padding: '4px 2px',
              }}
            >
              <h1
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 600,
                  lineHeight: 1.4,
                  color: 'rgba(0,0,0,0.88)',
                }}
              >
                {previewHeading}
              </h1>
            </div>
            <div
              style={{
                background: '#fff',
                borderRadius: 6,
                border: '1px solid #f0f0f0',
                boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                overflow: 'hidden',
                padding: '0 20px 20px',
              }}
            >
              <div
                style={{
                  paddingTop: 16,
                  paddingBottom: 8,
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontSize: 18,
                    fontWeight: 600,
                    lineHeight: 1.4,
                    color: 'rgba(0,0,0,0.88)',
                  }}
                >
                  {defaultTitle}
                </h2>
              </div>
              {modalContent}
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16 }}>
                {footerContent}
              </div>
            </div>
          </div>
        ) : null
      ) : (
        <Modal
          title={defaultTitle}
          open={open}
          onCancel={onClose}
          width="95vw"
          centered
          style={{ maxWidth: 1400 }}
          styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden', paddingTop: 0 } }}
          destroyOnClose
          footer={footerContent}
        >
          {modalContent}
        </Modal>
      )}

      {/* Sub-Modals */}
      <StructureModal
        open={structureOpen}
        editData={structureEdit}
        planId={plan.base.id}
        onClose={() => setStructureOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (structureEdit) {
              return { ...prev, structures: prev.structures.map((s) => (s.id === data.id ? data : s)) };
            }
            return { ...prev, structures: [...prev.structures, data] };
          });
          setStructureOpen(false);
        }}
      />

      <ProcessModal
        open={processOpen}
        editData={processEdit}
        planId={plan.base.id}
        onClose={() => setProcessOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (processEdit) {
              return { ...prev, processes: prev.processes.map((p) => (p.id === data.id ? data : p)) };
            }
            return { ...prev, processes: [...prev.processes, data] };
          });
          setProcessOpen(false);
        }}
      />

      <MeasureModal
        open={measureOpen}
        editData={measureEdit}
        planId={plan.base.id}
        onClose={() => setMeasureOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (measureEdit) {
              return { ...prev, measures: prev.measures.map((m) => (m.id === data.id ? data : m)) };
            }
            return { ...prev, measures: [...prev.measures, data] };
          });
          setMeasureOpen(false);
        }}
      />

      <EvacuationModal
        open={evacOpen}
        editData={evacEdit}
        planId={plan.base.id}
        readonly={readonly}
        onClose={() => setEvacOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (evacEdit) {
              return { ...prev, evacuations: prev.evacuations.map((e) => (e.id === data.id ? data : e)) };
            }
            return { ...prev, evacuations: [...prev.evacuations, data] };
          });
          setEvacOpen(false);
        }}
      />

      <AssessmentModal
        open={assessmentOpen}
        editData={assessmentEdit}
        planId={plan.base.id}
        readonly={readonly}
        onClose={() => setAssessmentOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (assessmentEdit) {
              return { ...prev, assessments: prev.assessments.map((a) => (a.id === data.id ? data : a)) };
            }
            return { ...prev, assessments: [...prev.assessments, data] };
          });
          // Unconditional sync to base
          setPlan((prev) => ({
            ...prev,
            base: {
              ...prev.base,
              planReviewedState: data.planReviewedState,
              planReviewedComments: data.planReviewedComments,
              reviseState: data.reviseState,
              reviewedRecentlyDate: data.planReviewedDate,
            },
          }));
          setAssessmentOpen(false);
        }}
      />

      {/* Emergency Org Sub-Modals */}
      <ResponseLevelModal
        open={levelModalOpen}
        editData={levelEdit}
        existingLevels={plan.levels}
        planId={plan.base.id}
        onClose={() => setLevelModalOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (levelEdit) {
              return { ...prev, levels: prev.levels.map((l) => (l.id === data.id ? data : l)) };
            }
            return { ...prev, levels: [...prev.levels, data] };
          });
          setLevelModalOpen(false);
        }}
      />

      <LinkGroupModal
        open={groupModalOpen}
        levelId={groupEdit?.levelId || ''}
        editData={groupEdit?.group || null}
        existingGroupIds={plan.groups
          .filter((g) => g.responseLevelId === groupEdit?.levelId)
          .map((g) => g.baseGroupId)}
        planId={plan.base.id}
        onClose={() => setGroupModalOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (groupEdit?.group) {
              return { ...prev, groups: prev.groups.map((g) => (g.id === data.id ? data : g)) };
            }
            return { ...prev, groups: [...prev.groups, data] };
          });
          setGroupModalOpen(false);
        }}
      />

      <AddMemberModal
        open={memberModalOpen}
        groupId={memberEdit?.groupId || ''}
        groupType={memberEdit?.groupType || '2'}
        editData={memberEdit?.member || null}
        existingMemberIds={plan.members
          .filter((m) => m.groupId === memberEdit?.groupId)
          .map((m) => m.personnelId)}
        planId={plan.base.id}
        onClose={() => setMemberModalOpen(false)}
        onSave={(data) => {
          setPlan((prev) => {
            if (memberEdit?.member) {
              return { ...prev, members: prev.members.map((m) => (m.id === data.id ? data : m)) };
            }
            return { ...prev, members: [...prev.members, data] };
          });
          setMemberModalOpen(false);
        }}
      />
    </>
  );
};

export default PlanEditModal;
