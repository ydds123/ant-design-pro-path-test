import type { AuditSpec } from '../engine/types';

const spec: AuditSpec = {
  module: 'emergency-plan',
  description: '应急预案字段一致性审查（对照页面设计 spec）',
  targets: {
    table: ['src/pages/emergency-plan/index.tsx'],
    form: [
      'src/pages/emergency-plan/components/PlanEditModal.tsx',
      'src/pages/emergency-plan/components/StructureModal.tsx',
      'src/pages/emergency-plan/components/ResponseLevelModal.tsx',
      'src/pages/emergency-plan/components/LinkGroupModal.tsx',
      'src/pages/emergency-plan/components/AddMemberModal.tsx',
      'src/pages/emergency-plan/components/ProcessModal.tsx',
      'src/pages/emergency-plan/components/MeasureModal.tsx',
      'src/pages/emergency-plan/components/EvacuationModal.tsx',
      'src/pages/emergency-plan/components/AssessmentModal.tsx',
    ],
    record: ['src/pages/emergency-plan/components/PlanEditModal.tsx'],
    types: ['src/pages/emergency-plan/data.ts'],
  },
  sections: [
    // ── Spec 0: 列表页 ProTable ──
    {
      key: 'listColumns',
      view: 'table',
      fields: [
        { name: 'planName', label: '预案名称' },
        { name: 'planType', label: '预案类别' },
        { name: 'planLevel', label: '预案等级' },
        { name: 'planReviewedState', label: '评估状态' },
        { name: 'reviseState', label: '修订状态' },
        { name: 'reviewedRecentlyDate', label: '最近评估日期' },
      ],
    },

    // ── Spec 1: 基本信息 ProForm ──
    {
      key: 'baseForm',
      view: 'form',
      fields: [
        // 基础信息
        { name: 'planCode', label: '预案编码', required: true },
        { name: 'planName', label: '预案名称', required: true },
        { name: 'areaCode', label: '行政区划', required: true },
        { name: 'preparationDePartment', label: '编制单位' },
        // 分类与归口
        { name: 'planType', label: '预案类别', required: true },
        { name: 'planLevel', label: '预案等级', required: true },
        { name: 'planCentralized', label: '预案归口', required: true },
        { name: 'accidentTypeSafety', label: '事故分类（安全）' },
        { name: 'isInvolveHazardSource', label: '是否涉及重大危险源' },
        { name: 'hazardSourceId', label: '涉及重大危险源ID' },
        {
          name: 'accidentTypeEnvironmentalProtection',
          label: '事故分类（环保）',
        },
        // 评审信息
        { name: 'planReviewDate', label: '预案评审日期', required: true },
        {
          name: 'reviewedRecentlyCycle',
          label: '定期评估周期（年）',
          required: true,
        },
        { name: 'planReviewComments', label: '预案评审意见', required: true },
        { name: 'planReviewedState', label: '评估状态', required: true },
        { name: 'planReviewedComments', label: '评估意见', required: true },
        { name: 'reviseState', label: '修订状态', required: true },
        { name: 'reviewedRecentlyDate', label: '最近评估日期' },
        // 发布与附件
        { name: 'publishedFirstTimeDate', label: '初次发布日期' },
        {
          name: 'publishedRecentlyDate',
          label: '最近发布日期',
          required: true,
        },
        // 风险告知
        { name: 'riskHasToldYesOrNo', label: '风险是否告知周边单位' },
        // 备案信息
        { name: 'isRecord', label: '是否需要备案' },
        { name: 'recordFirstTimeDate', label: '初次备案日期' },
        { name: 'recordNumber', label: '备案编号' },
        { name: 'recordDepart', label: '备案部门' },
        { name: 'recordDepartNature', label: '备案部门性质' },
        { name: 'recordedRecentlyDate', label: '最近备案日期' },
      ],
    },

    // ── Spec 8: 预案结构 Tab ──
    {
      key: 'structureTable',
      view: 'record',
      fields: [{ name: 'directoryName', label: '目录名称' }],
    },
    {
      key: 'structureForm',
      view: 'form',
      fields: [
        { name: 'directoryName', label: '目录名称', required: true },
        { name: 'content', label: '内容', required: true },
      ],
    },

    // ── Spec 2-3: 应急机构 → 响应级别 ──
    {
      key: 'responseLevelTable',
      view: 'record',
      fields: [
        { name: 'responseLevel', label: '响应级别' },
        { name: 'responseStandard', label: '响应标准' },
        { name: 'responseProgram', label: '响应程序' },
      ],
    },
    {
      key: 'responseLevelForm',
      view: 'form',
      fields: [
        { name: 'responseLevel', label: '响应级别', required: true },
        { name: 'responseStandard', label: '响应标准' },
        { name: 'responseProgram', label: '响应程序' },
      ],
    },

    // ── Spec 2-4: 应急机构 → 关联小组 ──
    {
      key: 'rescueGroupTable',
      view: 'record',
      fields: [
        { name: 'groupName', label: '小组名称' },
        { name: 'groupType', label: '小组类别' },
        { name: 'responsibility', label: '职责' },
      ],
    },
    {
      key: 'rescueGroupForm',
      view: 'form',
      fields: [
        { name: 'baseGroupId', label: '小组选择', required: true },
        { name: 'responsibility', label: '职责' },
      ],
    },

    // ── Spec 2-5: 应急机构 → 成员 ──
    {
      key: 'rescueMemberTable',
      view: 'record',
      fields: [
        { name: 'personnelName', label: '人员姓名' },
        { name: 'personnelType', label: '人员类型' },
        { name: 'phone', label: '联系电话' },
      ],
    },
    {
      key: 'rescueMemberForm',
      view: 'form',
      fields: [
        { name: 'personnelType', label: '人员类型', required: true },
        { name: 'personnelId', label: '人员选择', required: true },
      ],
    },

    // ── Spec 9: 预案流程 Tab ──
    {
      key: 'processTable',
      view: 'record',
      fields: [{ name: 'processName', label: '流程名称' }],
    },
    {
      key: 'processForm',
      view: 'form',
      fields: [
        { name: 'processName', label: '流程名称', required: true },
        { name: 'content', label: '内容', required: true },
        { name: 'attachment', label: '附件' },
      ],
    },

    // ── Spec 10: 处置措施 Tab ──
    {
      key: 'measureTable',
      view: 'record',
      fields: [{ name: 'disposalMeasures', label: '处置措施' }],
    },
    {
      key: 'measureForm',
      view: 'form',
      fields: [{ name: 'disposalMeasures', label: '处置措施', required: true }],
    },

    // ── Spec 11: 疏散路线 Tab ──
    {
      key: 'evacuationTable',
      view: 'record',
      fields: [{ name: 'routeScope', label: '路线范围' }],
    },
    {
      key: 'evacuationForm',
      view: 'form',
      fields: [
        { name: 'evacuationRouteMap', label: '疏散路线图', required: true },
        { name: 'longitude', label: '经度', required: true },
        { name: 'latitude', label: '纬度', required: true },
        { name: 'routeScope', label: '路线范围', required: true },
      ],
    },

    // ── Spec 6-7: 评估记录 Tab ──
    {
      key: 'assessmentTable',
      view: 'record',
      fields: [
        { name: 'planReviewedDate', label: '评估日期' },
        { name: 'publishedRecentlyDate', label: '最近发布日期' },
        { name: 'planReviewedState', label: '评估状态' },
        { name: 'planReviewedComments', label: '评估意见' },
        { name: 'reviseState', label: '修订状态' },
        { name: 'isRecord', label: '是否需要备案' },
        { name: 'recordNumber', label: '备案编号' },
      ],
    },
    {
      key: 'assessmentForm',
      view: 'form',
      fields: [
        // Group 1: 评估信息
        { name: 'planReviewedDate', label: '评估日期', required: true },
        { name: 'planReviewedState', label: '评估状态', required: true },
        { name: 'planReviewedComments', label: '评估意见', required: true },
        { name: 'reviseState', label: '修订状态', required: true },
        // Group 2: 附件
        { name: 'reviewedRecordFiles', label: '评估记录附件' },
        { name: 'planFiles', label: '应急预案附件' },
        // Group 3: 备案信息
        { name: 'isRecord', label: '是否需要备案' },
        { name: 'recordedRecentlyDate', label: '最近备案日期' },
        { name: 'recordNumber', label: '备案编号' },
        { name: 'recordDepart', label: '备案部门' },
        { name: 'recordDepartNature', label: '备案部门性质' },
        { name: 'recordReceipt', label: '备案回执' },
      ],
    },
  ],
  ignore: [
    'id',
    'emergencyPlanId',
    'planId',
    'groupId',
    'levelId',
    'responseLevelId',
    'baseGroupId',
    'personnelId',
    'sortOrder',
    'updatedAt',
    'companyCode',
    'createDate',
    'createBy',
    'updateDate',
    'updateBy',
    'deleted',
    // Engine limitation: Form.Item (Upload fields) not recognized by the JSX extractor.
    // These fields exist in code but use Form.Item + Upload instead of ProFormXxx.
    'attachment',
    'evacuationRouteMap',
    'reviewedRecordFiles',
    'planFiles',
    'recordReceipt',
    'riskHasToldMaterial',
    'planToRecordMaterial',
  ],
  virtualFields: [],
  derivedFields: [
    'emergencyPlanId',
    'groupId',
    'responseLevelId',
    'personnelId',
    'baseGroupId',
    'updatedAt',
  ],
  typeInterfaces: [
    'EmergencyPlanBase',
    'PlanStructure',
    'ResponseLevel',
    'RescueGroup',
    'RescueMember',
    'PlanProcess',
    'PlanMeasure',
    'PlanEvacuation',
    'PlanAssessment',
  ],
  allowedCrossViewDifferences: [
    // baseForm uses "预案名称" but list also uses the same — no diff
    // emergencyPlanId is system-managed, always expected to differ
  ],
  rules: [
    'missing-field',
    'label-mismatch',
    'cross-view-inconsistency',
    'type-defined-but-not-rendered',
  ],
};

export default spec;
