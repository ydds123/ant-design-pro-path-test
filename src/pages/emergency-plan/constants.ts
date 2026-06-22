import dayjs from 'dayjs';
import type { EmergencyPlanBase, PlanFullData } from './data.d';

// ═══════════════════════════════════════════════════════════════
// Enum Maps
// ═══════════════════════════════════════════════════════════════

export const planTypeMap: Record<string, string> = {
  '1': '综合应急预案',
  '2': '专项应急预案',
  '3': '现场处置方案',
  '4': '特殊时期/重大活动应急预案',
};

export const planLevelMap: Record<string, string> = {
  '1': '上级应急预案',
  '2': '园区级应急预案',
  '3': '企业级应急预案备案',
};

export const planReviewedStateMap: Record<string, string> = {
  '1': '有效期',
  '2': '超期',
};

export const reviseStateMap: Record<string, string> = {
  '1': '已修订',
  '2': '未修订',
};

export const assessmentOpinionMap: Record<string, string> = {
  '1': '需要修订',
  '2': '不需要修订',
};

export const responseLevelOptions = [
  { label: 'I级 — 特别重大', value: 'I级' },
  { label: 'II级 — 重大', value: 'II级' },
  { label: 'III级 — 较大', value: 'III级' },
  { label: 'IV级 — 一般', value: 'IV级' },
];

export const groupTypeMap: Record<string, string> = {
  '1': '应急指挥部',
  '2': '现场救援组',
};

export const personnelTypeMap: Record<string, string> = {
  '1': '总指挥',
  '2': '副总指挥',
  '3': '组长',
  '4': '副组长',
  '5': '组员',
};

export const personnelTypeByGroup: Record<string, string[]> = {
  '1': ['1', '2'],           // 应急指挥部 → 总指挥、副总指挥
  '2': ['3', '4', '5'],       // 现场救援组 → 组长、副组长、组员
};

export const recordDepartNatureMap: Record<string, string> = {
  '01': '应急',
  '02': '交通运输',
  '99': '其他',
};

export const recordDepartNatureOptions = [
  { label: '应急', value: '01' },
  { label: '交通运输', value: '02' },
  { label: '其他', value: '99' },
];

export const planCentralizedMap: Record<string, string> = {
  '1': '安全',
  '2': '环保',
};

export const planCentralizedOptions = [
  { label: '安全', value: '1' },
  { label: '环保', value: '2' },
];

export const accidentTypeSafetyMap: Record<string, string> = {
  '0': '中毒和窒息',
  '1': '高处坠落',
  '2': '火灾',
  '3': '灼烫',
  '4': '淹溺',
  '5': '触电',
  '6': '起重伤害',
  '7': '机械伤害',
  '8': '其他伤害',
  '9': '车辆伤害',
  '10': '物体打击',
  '11': '其他爆炸',
  '12': '容器爆炸',
  '13': '锅炉爆炸',
  '14': '瓦斯爆炸',
  '15': '火药爆炸',
  '16': '放炮',
  '17': '透水',
  '18': '冒顶片帮',
  '19': '坍塌',
};

export const accidentTypeSafetyOptions = Object.entries(accidentTypeSafetyMap).map(([k, v]) => ({ value: k, label: v }));

export const accidentTypeEnvironmentalProtectionMap: Record<string, string> = {
  '1': '泄漏',
  '2': '火灾',
  '3': '爆炸',
  '4': '其他',
};

export const accidentTypeEnvironmentalProtectionOptions = Object.entries(accidentTypeEnvironmentalProtectionMap).map(([k, v]) => ({ value: k, label: v }));

export const hazardSourceOptions = [
  { label: '重大危险源HZ-001（液氨储罐区）', value: 'HZ-001' },
  { label: '重大危险源HZ-002（硝酸铵仓库）', value: 'HZ-002' },
  { label: '重大危险源HZ-003（氢气站）', value: 'HZ-003' },
  { label: '重大危险源HZ-004（LNG储罐区）', value: 'HZ-004' },
  { label: '重大危险源HZ-005（丙烯腈罐区）', value: 'HZ-005' },
];

// ═══════════════════════════════════════════════════════════════
// External Reference Data (mocked)
// ═══════════════════════════════════════════════════════════════

import type { EnterpriseRescueGroupBase, PersonnelInfo } from './data.d';

export const enterpriseRescueGroups: EnterpriseRescueGroupBase[] = [
  { id: 'g001', groupName: '公司应急指挥部', groupType: '1', responsibility: '统一领导、指挥和协调公司应急管理工作' },
  { id: 'g002', groupName: '生产应急救援一组', groupType: '2', responsibility: '负责生产区域事故现场救援与人员搜救' },
  { id: 'g003', groupName: '生产应急救援二组', groupType: '2', responsibility: '负责危险化学品泄漏处置与环境污染控制' },
  { id: 'g004', groupName: '消防灭火救援组', groupType: '2', responsibility: '负责火灾事故初期灭火与消防协同' },
  { id: 'g005', groupName: '医疗救护组', groupType: '2', responsibility: '负责现场伤员急救与转运' },
  { id: 'g006', groupName: '后勤保障组', groupType: '2', responsibility: '负责应急物资调度与后勤保障' },
];

export const personnelList: PersonnelInfo[] = [
  { id: 'p001', name: '张建国', department: '安全管理部', phone: '138****6789' },
  { id: 'p002', name: '李明远', department: '生产运营部', phone: '139****8901' },
  { id: 'p003', name: '王守义', department: '设备管理部', phone: '137****0123' },
  { id: 'p004', name: '赵志强', department: '安全管理部', phone: '136****3456' },
  { id: 'p005', name: '陈文博', department: '环保部', phone: '135****7890' },
  { id: 'p006', name: '刘大伟', department: '生产运营部', phone: '133****2345' },
  { id: 'p007', name: '周志明', department: '安全管理部', phone: '132****5678' },
  { id: 'p008', name: '吴永强', department: '后勤部', phone: '131****8901' },
  { id: 'p009', name: '郑国栋', department: '技术部', phone: '130****1234' },
  { id: 'p010', name: '钱学军', department: '生产运营部', phone: '158****4567' },
  { id: 'p011', name: '孙志刚', department: '安全管理部', phone: '159****7890' },
  { id: 'p012', name: '马建平', department: '环保部', phone: '157****0123' },
  { id: 'p013', name: '黄伟强', department: '设备管理部', phone: '156****3456' },
  { id: 'p014', name: '林国华', department: '后勤部', phone: '155****6789' },
  { id: 'p015', name: '何永刚', department: '技术部', phone: '153****8901' },
];

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function pickN<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

// ═══════════════════════════════════════════════════════════════
// Mock Data Builders
// ═══════════════════════════════════════════════════════════════

import type {
  PlanStructure,
  ResponseLevel,
  RescueGroup,
  RescueMember,
  PlanProcess,
  PlanMeasure,
  PlanEvacuation,
  PlanAssessment,
} from './data.d';

let _structureId = 0;
function nextStructureId(): string { return `s${String(++_structureId).padStart(3, '0')}`; }
let _levelId = 0;
function nextLevelId(): string { return `rl${String(++_levelId).padStart(3, '0')}`; }
let _groupId = 0;
function nextGroupId(): string { return `rg${String(++_groupId).padStart(3, '0')}`; }
let _memberId = 0;
function nextMemberId(): string { return `rm${String(++_memberId).padStart(3, '0')}`; }
let _processId = 0;
function nextProcessId(): string { return `pr${String(++_processId).padStart(3, '0')}`; }
let _measureId = 0;
function nextMeasureId(): string { return `pm${String(++_measureId).padStart(3, '0')}`; }
let _evacId = 0;
function nextEvacId(): string { return `ev${String(++_evacId).padStart(3, '0')}`; }
let _assessmentId = 0;
function nextAssessmentId(): string { return `as${String(++_assessmentId).padStart(3, '0')}`; }

function buildStructures(planId: string): PlanStructure[] {
  return [
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '总则', content: '明确应急预案的编制目的、编制依据、适用范围、工作原则等。', sortOrder: 1, updatedAt: '2025-11-15 10:30:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '危险性分析', content: '对生产经营单位存在的危险源进行辨识与风险分析，确定可能发生的事故类型及危害程度。', sortOrder: 2, updatedAt: '2025-11-15 11:00:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '组织机构及职责', content: '明确应急组织机构设置、人员构成及相应职责分工。', sortOrder: 3, updatedAt: '2025-11-16 09:15:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '预防与预警', content: '制定预防措施，明确预警条件、预警级别、预警发布与解除程序。', sortOrder: 4, updatedAt: '2025-11-16 14:20:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '应急响应', content: '按事故严重程度分级响应，明确响应程序、处置措施和资源调配。', sortOrder: 5, updatedAt: '2025-11-17 08:45:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '后期处置', content: '事故后恢复生产、善后赔偿、事故调查与总结评估。', sortOrder: 6, updatedAt: '2025-11-17 16:00:00' },
    { id: nextStructureId(), emergencyPlanId: planId, directoryName: '保障措施', content: '通信保障、物资装备保障、经费保障、技术保障等。', sortOrder: 7, updatedAt: '2025-11-18 10:30:00' },
  ];
}

function buildResponseLevels(planId: string): { levels: ResponseLevel[]; groups: RescueGroup[]; members: RescueMember[] } {
  const levels: ResponseLevel[] = [];
  const groups: RescueGroup[] = [];
  const members: RescueMember[] = [];

  // I级
  const l1: ResponseLevel = {
    id: nextLevelId(), emergencyPlanId: planId, responseLevel: 'I级',
    responseStandard: '发生重大危险源泄漏、火灾爆炸，或造成3人以上伤亡的事故',
    responseProgram: '立即启动全厂应急响应，向园区应急指挥中心报告，所有应急小组投入救援',
  };
  levels.push(l1);

  // I级 → 应急指挥部
  const g1: RescueGroup = { id: nextGroupId(), emergencyPlanId: planId, responseLevelId: l1.id, baseGroupId: 'g001', groupType: '1', groupName: '公司应急指挥部', responsibility: '统一领导、指挥和协调公司应急管理工作' };
  groups.push(g1);
  members.push(
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g1.id, personnelType: '1', personnelId: 'p001', personnelName: '张建国', phone: '138****6789' },
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g1.id, personnelType: '2', personnelId: 'p002', personnelName: '李明远', phone: '139****8901' },
  );

  // I级 → 生产应急救援一组
  const g2: RescueGroup = { id: nextGroupId(), emergencyPlanId: planId, responseLevelId: l1.id, baseGroupId: 'g002', groupType: '2', groupName: '生产应急救援一组', responsibility: '负责生产区域事故现场救援与人员搜救' };
  groups.push(g2);
  members.push(
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g2.id, personnelType: '3', personnelId: 'p003', personnelName: '王守义', phone: '137****0123' },
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g2.id, personnelType: '4', personnelId: 'p004', personnelName: '赵志强', phone: '136****3456' },
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g2.id, personnelType: '5', personnelId: 'p006', personnelName: '刘大伟', phone: '133****2345' },
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g2.id, personnelType: '5', personnelId: 'p007', personnelName: '周志明', phone: '132****5678' },
  );

  // II级
  const l2: ResponseLevel = {
    id: nextLevelId(), emergencyPlanId: planId, responseLevel: 'II级',
    responseStandard: '发生危险化学品少量泄漏、局部火灾，或造成1-2人轻伤的事故',
    responseProgram: '启动部门级应急响应，相关应急小组投入，视情况向园区报备',
  };
  levels.push(l2);

  const g3: RescueGroup = { id: nextGroupId(), emergencyPlanId: planId, responseLevelId: l2.id, baseGroupId: 'g001', groupType: '1', groupName: '公司应急指挥部', responsibility: '统一领导、指挥和协调公司应急管理工作' };
  groups.push(g3);
  members.push(
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g3.id, personnelType: '1', personnelId: 'p001', personnelName: '张建国', phone: '138****6789' },
  );

  const g4: RescueGroup = { id: nextGroupId(), emergencyPlanId: planId, responseLevelId: l2.id, baseGroupId: 'g003', groupType: '2', groupName: '生产应急救援二组', responsibility: '负责危险化学品泄漏处置与环境污染控制' };
  groups.push(g4);
  members.push(
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g4.id, personnelType: '3', personnelId: 'p005', personnelName: '陈文博', phone: '135****7890' },
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g4.id, personnelType: '5', personnelId: 'p012', personnelName: '马建平', phone: '157****0123' },
  );

  // III级
  const l3: ResponseLevel = {
    id: nextLevelId(), emergencyPlanId: planId, responseLevel: 'III级',
    responseStandard: '发生设备故障导致生产中断，或轻微有害物质散逸',
    responseProgram: '启动车间级应急响应，由当班组长组织处置，必要时通知安全管理人员',
  };
  levels.push(l3);

  const g5: RescueGroup = { id: nextGroupId(), emergencyPlanId: planId, responseLevelId: l3.id, baseGroupId: 'g005', groupType: '2', groupName: '医疗救护组', responsibility: '负责现场伤员急救与转运' };
  groups.push(g5);
  members.push(
    { id: nextMemberId(), emergencyPlanId: planId, groupId: g5.id, personnelType: '3', personnelId: 'p008', personnelName: '吴永强', phone: '131****8901' },
  );

  return { levels, groups, members };
}

function buildProcesses(planId: string): PlanProcess[] {
  return [
    { id: nextProcessId(), emergencyPlanId: planId, processName: '事故发现与报告', content: '现场人员发现事故后，立即向当班组长报告。组长初步评估事故情况，确认后向公司应急指挥部值班室报告，值班室记录并通知相关负责人。', attachment: '事故报告模板.docx', updatedAt: '2025-12-01 09:00:00' },
    { id: nextProcessId(), emergencyPlanId: planId, processName: '应急响应启动', content: '应急指挥部根据事故类型和严重程度确定响应级别，启动相应级别的应急响应程序，通知相关应急小组到达指定位置。', updatedAt: '2025-12-01 10:30:00' },
    { id: nextProcessId(), emergencyPlanId: planId, processName: '现场应急处置', content: '各应急小组按照职责分工开展救援工作：疏散无关人员、控制危险源、搜救被困人员、开展医疗救护。', updatedAt: '2025-12-01 14:00:00' },
    { id: nextProcessId(), emergencyPlanId: planId, processName: '扩大应急', content: '当事故超出企业自身处置能力时，立即向园区应急指挥中心请求增援，并向上级主管部门报告。', updatedAt: '2025-12-02 08:15:00' },
    { id: nextProcessId(), emergencyPlanId: planId, processName: '应急结束与恢复', content: '事故得到控制后，经应急指挥部确认宣布应急结束。组织清理现场、修复设备、进行事故调查和总结评估。', updatedAt: '2025-12-02 11:00:00' },
  ];
}

function buildMeasures(planId: string): PlanMeasure[] {
  return [
    { id: nextMeasureId(), emergencyPlanId: planId, disposalMeasures: '立即切断事故源，关闭相关阀门和电源，防止事故扩大', updatedAt: '2025-12-03 08:00:00' },
    { id: nextMeasureId(), emergencyPlanId: planId, disposalMeasures: '组织事故区域人员沿安全路线撤离至集合点，清点人数', updatedAt: '2025-12-03 08:30:00' },
    { id: nextMeasureId(), emergencyPlanId: planId, disposalMeasures: '穿戴防护装备进入事故现场，搜救被困人员并转移至安全区域', updatedAt: '2025-12-03 09:00:00' },
    { id: nextMeasureId(), emergencyPlanId: planId, disposalMeasures: '对受伤人员进行现场急救处理后，及时转送医院', updatedAt: '2025-12-03 10:00:00' },
    { id: nextMeasureId(), emergencyPlanId: planId, disposalMeasures: '对泄漏化学品采用围堵、吸附、中和等方法进行控制与清理', updatedAt: '2025-12-03 11:00:00' },
  ];
}

function buildEvacuations(planId: string): PlanEvacuation[] {
  return [
    { id: nextEvacId(), emergencyPlanId: planId, longitude: 120.856123, latitude: 30.123456, routeScope: '生产车间A区 → 北侧紧急集合点1（途经厂区北主干道）' },
    { id: nextEvacId(), emergencyPlanId: planId, longitude: 120.857234, latitude: 30.124567, routeScope: '生产车间B区 → 东侧紧急集合点2（途经厂区东侧辅路）' },
    { id: nextEvacId(), emergencyPlanId: planId, longitude: 120.855678, latitude: 30.122345, routeScope: '办公大楼 → 南侧停车场集合点（途经行政楼前广场）' },
  ];
}

function buildAssessments(planId: string): PlanAssessment[] {
  return [
    {
      id: nextAssessmentId(), emergencyPlanId: planId,
      planReviewedDate: '2025-06-15', publishedRecentlyDate: '2025-06-15',
      planReviewedState: '1', planReviewedComments: '2', reviseState: '1',
      isRecord: '1', recordedRecentlyDate: '2025-06-20', recordNumber: 'YA2025-BA-0038',
      recordDepart: '上虞区应急管理局', recordDepartNature: '01',
    },
    {
      id: nextAssessmentId(), emergencyPlanId: planId,
      planReviewedDate: '2025-12-20', publishedRecentlyDate: '2025-12-20',
      planReviewedState: '2', planReviewedComments: '1', reviseState: '2',
      isRecord: '0',
    },
    {
      id: nextAssessmentId(), emergencyPlanId: planId,
      planReviewedDate: '2026-03-10', publishedRecentlyDate: '2026-03-10',
      planReviewedState: '1', planReviewedComments: '2', reviseState: '1',
      isRecord: '1', recordedRecentlyDate: '2026-03-15', recordNumber: 'YA2026-BA-0012',
      recordDepart: '上虞区应急管理局', recordDepartNature: '01',
    },
  ];
}

// ═══════════════════════════════════════════════════════════════
// Master Data Store
// ═══════════════════════════════════════════════════════════════

function buildPlan(
  id: string,
  name: string,
  type: EmergencyPlanBase['planType'],
  level: EmergencyPlanBase['planLevel'],
  centralized: EmergencyPlanBase['planCentralized'],
  reviewedState: EmergencyPlanBase['planReviewedState'],
  revise: EmergencyPlanBase['reviseState'],
  reviewedDate: string,
): PlanFullData {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  const today = dayjs().format('YYYY-MM-DD');
  const { levels, groups, members } = buildResponseLevels(id);
  return {
    base: {
      id,
      planCode: `YP-${id.slice(-6)}`,
      companyCode: 'COMP001',
      areaCode: '330604',
      preparationDePartment: '安全管理部',
      planName: name,
      planType: type,
      planLevel: level,
      planReviewDate: today,
      planReviewComments: '经评审，预案内容完整，符合相关法律法规要求，同意发布实施。',
      riskHasToldYesOrNo: '0',
      publishedFirstTimeDate: today,
      isRecord: '0',
      planFiles: '应急预案附件.pdf',
      publishedRecentlyDate: today,
      reviewedRecentlyDate: reviewedDate,
      reviewedRecentlyCycle: 3,
      planReviewedState: reviewedState,
      planReviewedComments: '2',
      planCentralized: centralized,
      ...(centralized === '1'
        ? { accidentTypeSafety: '2', isInvolveHazardSource: '1', hazardSourceId: 'HZ-001,HZ-003' }
        : { accidentTypeEnvironmentalProtection: '2' }),
      reviseState: revise,
      deleted: '0',
      createDate: now,
      createBy: 'admin',
      updateDate: now,
      updateBy: 'admin',
    },
    structures: buildStructures(id),
    levels,
    groups,
    members,
    processes: buildProcesses(id),
    measures: buildMeasures(id),
    evacuations: buildEvacuations(id),
    assessments: buildAssessments(id),
  };
}

// Initial plans — cover all enum states
export const initialPlans: PlanFullData[] = [
  buildPlan('plan-001', '上虞化工园区综合应急预案', '1', '2', '1', '1', '1', '2025-12-20'),
  buildPlan('plan-002', '危险化学品泄漏专项应急预案', '2', '3', '1', '2', '2', '2025-06-15'),
  buildPlan('plan-003', '生产车间火灾现场处置方案', '3', '3', '1', '1', '1', '2026-03-10'),
  buildPlan('plan-004', '重大活动期间安全保障应急预案', '4', '2', '2', '2', '2', '2025-09-01'),
  buildPlan('plan-005', '环保事故专项应急预案', '2', '3', '2', '1', '1', '2026-01-05'),
  buildPlan('plan-006', '罐区泄漏现场处置方案', '3', '3', '1', '2', '1', '2025-11-30'),
  buildPlan('plan-007', '公司综合应急预案', '1', '3', '1', '1', '2', '2026-02-18'),
];

// Get full data for a plan by ID
export function getPlanFullData(planId: string): PlanFullData | undefined {
  return initialPlans.find((p) => p.base.id === planId);
}
