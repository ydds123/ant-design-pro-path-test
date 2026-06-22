import dayjs from 'dayjs';

// ═══════════════════════════════════════════════════════════════
// Enum Maps & Options
// ═══════════════════════════════════════════════════════════════

export const materialcentralizedMap: Record<string, string> = {
  '1': '安全',
  '2': '环保',
};
export const materialcentralizedOptions = Object.entries(materialcentralizedMap).map(([k, v]) => ({
  value: k,
  label: v,
}));

export const emergencyFunctionMap: Record<string, string> = {
  '1': '污染物控制',
  '2': '污染物收集',
  '3': '污染物降解',
  '4': '安全防护',
  '5': '环境监测',
  '6': '污染源切断',
  '7': '应急通信和指挥',
};
export const emergencyFunctionOptions = Object.entries(emergencyFunctionMap).map(([k, v]) => ({
  value: k,
  label: v,
}));

export const isMap: Record<string, string> = { '0': '否', '1': '是' };
export const isOptions = Object.entries(isMap).map(([k, v]) => ({ value: k, label: v }));

export const materialStatusMap: Record<string, string> = { '1': '完好', '2': '失效' };
export const materialStatusOptions = Object.entries(materialStatusMap).map(([k, v]) => ({
  value: k,
  label: v,
}));

export const availabilityMap: Record<string, string> = { '1': '可用', '2': '不可用' };
export const availabilityOptions = Object.entries(availabilityMap).map(([k, v]) => ({
  value: k,
  label: v,
}));

export const completenessMap: Record<string, string> = { '1': '完备', '2': '不完备' };
export const completenessOptions = Object.entries(completenessMap).map(([k, v]) => ({
  value: k,
  label: v,
}));

// ═══════════════════════════════════════════════════════════════
// Mock Personnel
// ═══════════════════════════════════════════════════════════════

export const mockPersonnel = [
  { id: 'p1', personName: '张三' },
  { id: 'p2', personName: '李四' },
  { id: 'p3', personName: '王五' },
  { id: 'p4', personName: '赵六' },
  { id: 'p5', personName: '陈七' },
];
export const personnelOptions = mockPersonnel.map((p) => ({ value: p.id, label: p.personName }));

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const fmtDate = (v: unknown): string => {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (dayjs.isDayjs(v)) return v.format('YYYY-MM-DD');
  return String(v);
};

// ═══════════════════════════════════════════════════════════════
// Mock Data
// ═══════════════════════════════════════════════════════════════

import type { SupplyBase, SupplyInspection, SupplyAvailability, SupplyCompleteness } from './data.d';

export const initialBaseData: SupplyBase[] = [
  {
    id: 'base-001', materialId: 'WY-001', materialName: '围油栏', materialModel: 'WYL-600',
    materialType: '围控类', materialUse: '围控水面溢油，防止油污扩散至敏感区域',
    storageTransportRequirement: '存放于干燥库房，避免阳光直射，温度0-40°C',
    affiliation: '镇海应急物资储备库', address: '浙江省宁波市镇海区化工园区应急库A区',
    longitude: 121.716, latitude: 29.948, number: 200, directorId: 'p1', directorName: '张三',
    equipmentDate: '2024-03-15', materialcentralized: '1', emergencyFunction: '2',
    isValidity: '1', validityDate: '2026-03-14', isCheck: '1',
    lastVerificationDate: '2025-03-10', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-002', materialId: 'XS-001', materialName: '吸油毡', materialModel: 'XY-2000',
    materialType: '吸附类', materialUse: '吸附水面及岸线油污，配合围油栏使用',
    storageTransportRequirement: '防潮库房，远离火源，严禁受潮',
    affiliation: '镇海应急物资储备库', address: '浙江省宁波市镇海区化工园区应急库A区',
    longitude: 121.718, latitude: 29.945, number: 500, directorId: 'p1', directorName: '张三',
    equipmentDate: '2024-03-15', materialcentralized: '1', emergencyFunction: '2',
    isValidity: '1', validityDate: '2025-12-31', isCheck: '1',
    lastVerificationDate: '2025-01-15', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-003', materialId: 'FS-001', materialName: '分散剂', materialModel: 'GM-200',
    materialType: '化学类', materialUse: '化学分散水面油污，配合机械回收使用',
    storageTransportRequirement: '危险品库，防火防爆，双人双锁管理',
    affiliation: '北仑应急物资储备库', address: '浙江省宁波市北仑区港口应急中心',
    longitude: 121.856, latitude: 29.923, number: 50, directorId: 'p2', directorName: '李四',
    equipmentDate: '2024-06-20', materialcentralized: '2', emergencyFunction: '3',
    isValidity: '1', validityDate: '2025-09-15', isCheck: '1',
    lastVerificationDate: '2025-03-20', checkPeriod: 6, materialStatus: '1',
  },
  {
    id: 'base-004', materialId: 'FH-001', materialName: '防化服', materialModel: 'FHF-3',
    materialType: '防护类', materialUse: '应急处置人员化学品防护',
    storageTransportRequirement: '清洁库房，干燥通风，定期检查密封性',
    affiliation: '镇海应急物资储备库', address: '浙江省宁波市镇海区化工园区应急库B区',
    longitude: 121.715, latitude: 29.947, number: 100, directorId: 'p3', directorName: '王五',
    equipmentDate: '2024-01-10', materialcentralized: '1', emergencyFunction: '4',
    isValidity: '1', validityDate: '2027-01-09', isCheck: '1',
    lastVerificationDate: '2025-04-01', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-005', materialId: 'HQ-001', materialName: '护目镜', materialModel: 'HG-100',
    materialType: '防护类', materialUse: '现场人员眼部溅射防护',
    storageTransportRequirement: '清洁库房，常温保存',
    affiliation: '北仑应急物资储备库', address: '浙江省宁波市北仑区港口应急中心',
    longitude: 121.858, latitude: 29.922, number: 300, directorId: 'p2', directorName: '李四',
    equipmentDate: '2024-06-20', materialcentralized: '1', emergencyFunction: '4',
    isValidity: '1', validityDate: '2026-06-19', isCheck: '0',
    lastVerificationDate: '', checkPeriod: 0, materialStatus: '1',
  },
  {
    id: 'base-006', materialId: 'HJ-001', materialName: '环境监测仪', materialModel: 'HJ-3000',
    materialType: '监测类', materialUse: '事故现场空气质量及有毒气体监测',
    storageTransportRequirement: '精密仪器库，恒温恒湿，定期校准',
    affiliation: '大榭应急物资储备库', address: '浙江省宁波市大榭开发区应急中心',
    longitude: 121.956, latitude: 29.915, number: 10, directorId: 'p4', directorName: '赵六',
    equipmentDate: '2023-09-01', materialcentralized: '2', emergencyFunction: '5',
    isValidity: '1', validityDate: '2025-08-31', isCheck: '1',
    lastVerificationDate: '2025-02-28', checkPeriod: 6, materialStatus: '2',
  },
  {
    id: 'base-007', materialId: 'YG-001', materialName: '溢油回收机', materialModel: 'YS-500',
    materialType: '回收类', materialUse: '机械回收水面溢油，提高回收效率',
    storageTransportRequirement: '设备库房，定期维护保养，防冻',
    affiliation: '镇海应急物资储备库', address: '浙江省宁波市镇海区化工园区应急库A区',
    longitude: 121.717, latitude: 29.949, number: 5, directorId: 'p1', directorName: '张三',
    equipmentDate: '2024-03-15', materialcentralized: '1', emergencyFunction: '2',
    isValidity: '1', validityDate: '2027-03-14', isCheck: '1',
    lastVerificationDate: '2025-03-10', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-008', materialId: 'TX-001', materialName: '防爆对讲机', materialModel: 'GP-328',
    materialType: '通信类', materialUse: '应急现场通信联络与指挥调度',
    storageTransportRequirement: '通信设备库，定期充电维护',
    affiliation: '镇海应急物资储备库', address: '浙江省宁波市镇海区化工园区应急库B区',
    longitude: 121.714, latitude: 29.946, number: 30, directorId: 'p3', directorName: '王五',
    equipmentDate: '2024-08-01', materialcentralized: '1', emergencyFunction: '7',
    isValidity: '1', validityDate: '2026-07-31', isCheck: '1',
    lastVerificationDate: '2025-05-15', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-009', materialId: 'QD-001', materialName: '潜水泵', materialModel: 'QW-100',
    materialType: '排水类', materialUse: '应急排水及液体转移',
    storageTransportRequirement: '设备库房，接地可靠',
    affiliation: '北仑应急物资储备库', address: '浙江省宁波市北仑区港口应急中心',
    longitude: 121.857, latitude: 29.921, number: 15, directorId: 'p2', directorName: '李四',
    equipmentDate: '2024-06-20', materialcentralized: '1', emergencyFunction: '1',
    isValidity: '1', validityDate: '2026-06-19', isCheck: '1',
    lastVerificationDate: '2025-04-20', checkPeriod: 12, materialStatus: '1',
  },
  {
    id: 'base-010', materialId: 'SW-001', materialName: '收油机', materialModel: 'SY-200',
    materialType: '回收类', materialUse: '水面浮油回收，适用于开阔水域',
    storageTransportRequirement: '设备库房，防冻，定期运行测试',
    affiliation: '大榭应急物资储备库', address: '浙江省宁波市大榭开发区应急中心',
    longitude: 121.957, latitude: 29.914, number: 8, directorId: 'p4', directorName: '赵六',
    equipmentDate: '2023-09-01', materialcentralized: '2', emergencyFunction: '2',
    isValidity: '0', validityDate: '', isCheck: '0', lastVerificationDate: '',
    checkPeriod: 0, materialStatus: '2',
  },
];

export const initialInspectionData: SupplyInspection[] = [
  { id: 'ins-001', materialId: 'base-001', materialName: '围油栏', manageUserId: 'p1', managerName: '张三', verificationDate: '2025-03-10', files: '2025/03/围油栏检定报告.pdf' },
  { id: 'ins-002', materialId: 'base-002', materialName: '吸油毡', manageUserId: 'p1', managerName: '张三', verificationDate: '2025-01-15', files: '2025/01/吸油毡质量检验报告.pdf' },
  { id: 'ins-003', materialId: 'base-003', materialName: '分散剂', manageUserId: 'p2', managerName: '李四', verificationDate: '2025-03-20', files: '2025/03/分散剂成分分析报告.pdf' },
  { id: 'ins-004', materialId: 'base-004', materialName: '防化服', manageUserId: 'p3', managerName: '王五', verificationDate: '2025-04-01', files: '2025/04/防化服气密性检测报告.pdf' },
  { id: 'ins-005', materialId: 'base-006', materialName: '环境监测仪', manageUserId: 'p4', managerName: '赵六', verificationDate: '2025-02-28', files: '2025/02/环境监测仪校准证书.pdf' },
  { id: 'ins-006', materialId: 'base-007', materialName: '溢油回收机', manageUserId: 'p1', managerName: '张三', verificationDate: '2025-03-10', files: '2025/03/溢油回收机性能测试报告.pdf' },
  { id: 'ins-007', materialId: 'base-008', materialName: '防爆对讲机', manageUserId: 'p3', managerName: '王五', verificationDate: '2025-05-15', files: '2025/05/防爆对讲机防爆认证检测.pdf' },
  { id: 'ins-008', materialId: 'base-009', materialName: '潜水泵', manageUserId: 'p2', managerName: '李四', verificationDate: '2025-04-20', files: '2025/04/潜水泵绝缘电阻测试报告.pdf' },
];

export const initialAvailabilityData: SupplyAvailability[] = [
  { id: 'avail-001', materialId: 'base-001', materialName: '围油栏', evaluationDate: '2025-04-01', evaluationComments: '经检查，围油栏完好无损，可正常使用', materialAvailability: '1' },
  { id: 'avail-002', materialId: 'base-002', materialName: '吸油毡', evaluationDate: '2025-04-01', evaluationComments: '包装完好，在有效期内，可正常使用', materialAvailability: '1' },
  { id: 'avail-003', materialId: 'base-003', materialName: '分散剂', evaluationDate: '2025-04-01', evaluationComments: '药剂未出现沉淀或变色，可正常使用', materialAvailability: '1' },
  { id: 'avail-004', materialId: 'base-004', materialName: '防化服', evaluationDate: '2025-04-15', evaluationComments: '防化服表面有轻微划痕，但不影响使用', materialAvailability: '1' },
  { id: 'avail-005', materialId: 'base-006', materialName: '环境监测仪', evaluationDate: '2025-03-01', evaluationComments: '传感器校准超期，需重新校准后方可使用', materialAvailability: '2' },
  { id: 'avail-006', materialId: 'base-007', materialName: '溢油回收机', evaluationDate: '2025-04-15', evaluationComments: '设备运行正常，液压系统工作良好', materialAvailability: '1' },
  { id: 'avail-007', materialId: 'base-008', materialName: '防爆对讲机', evaluationDate: '2025-05-20', evaluationComments: '通讯距离测试合格，电池续航正常', materialAvailability: '1' },
  { id: 'avail-008', materialId: 'base-010', materialName: '收油机', evaluationDate: '2025-03-01', evaluationComments: '设备长期未运行，需检修调试后方可投入使用', materialAvailability: '2' },
];

export const initialCompletenessData: SupplyCompleteness[] = [
  { id: 'comp-001', materialId: 'base-001', materialName: '围油栏', evaluationDate: '2025-04-01', evaluator: '张三', evaluationComments: '围油栏配置数量充足，存储条件符合要求', suggestion: '建议增加备用库存以应对大面积溢油', evaluationResults: '1' },
  { id: 'comp-002', materialId: 'base-003', materialName: '分散剂', evaluationDate: '2025-04-01', evaluator: '李四', evaluationComments: '分散剂种类齐全，但部分药剂临近有效期', suggestion: '建议提前采购补充，确保有效期内物资充足', evaluationResults: '2' },
  { id: 'comp-003', materialId: 'base-004', materialName: '防化服', evaluationDate: '2025-04-15', evaluator: '王五', evaluationComments: '防化服数量覆盖现有应急人员，尺码分布合理', suggestion: '定期组织穿脱培训，确保人员熟练使用', evaluationResults: '1' },
  { id: 'comp-004', materialId: 'base-006', materialName: '环境监测仪', evaluationDate: '2025-03-01', evaluator: '赵六', evaluationComments: '监测仪器配置齐全，但部分传感器需更新', suggestion: '更新传感器配件，增加备用电源模块', evaluationResults: '2' },
  { id: 'comp-005', materialId: 'base-007', materialName: '溢油回收机', evaluationDate: '2025-04-15', evaluator: '张三', evaluationComments: '回收设备状态良好，配件齐全', suggestion: '建议增加备用液压油管等易损配件', evaluationResults: '1' },
  { id: 'comp-006', materialId: 'base-009', materialName: '潜水泵', evaluationDate: '2025-04-20', evaluator: '李四', evaluationComments: '潜水泵数量满足应急需求，排水能力充足', suggestion: '无', evaluationResults: '1' },
];
