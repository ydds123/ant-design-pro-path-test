import type { TeamBase, TeamPersonnel, TeamPPE, TeamEquipment, TeamTraining, TeamParticipation } from './data.d';

/* ── Enum Options ── */

export const unitTypeOptions = [
  { value: '1', label: '公司' },
  { value: '2', label: '车间' },
  { value: '3', label: '班组' },
];

export const businessAreaOptions = [
  { value: '1', label: '灾害事故救援' },
  { value: '2', label: '危化品泄漏救援' },
  { value: '3', label: '交通事故救援' },
  { value: '4', label: '水上救援' },
  { value: '5', label: '山地救援' },
  { value: '6', label: '公共卫生事件救援' },
  { value: '7', label: '其他领域' },
];

export const materialTypeOptions = [
  { value: '1', label: '头盔' },
  { value: '2', label: '二级化学防护服装' },
  { value: '3', label: '一级化学防护服装' },
  { value: '4', label: '灭火防护服' },
  { value: '5', label: '防静电内衣' },
  { value: '6', label: '防化手套' },
  { value: '7', label: '防化靴' },
  { value: '8', label: '安全腰带' },
  { value: '9', label: '正压式空气呼吸器' },
  { value: '10', label: '佩戴时防爆照明灯' },
  { value: '11', label: '轻型安全绳' },
  { value: '12', label: '消防腰斧' },
];

export const equipmentTypeOptions = [
  {
    value: 'A', label: '侦检器材',
    children: [
      { value: 'A1', label: '有毒气体检测仪' },
      { value: 'A2', label: 'A2 可燃气体检测仪' },
      { value: 'A3', label: 'A3 军事毒剂侦检仪' },
      { value: 'A4', label: 'A4 水质分析仪' },
      { value: 'A5', label: 'A5 电子气象仪' },
      { value: 'A6', label: 'A6 红外热像仪' },
    ],
  },
  {
    value: 'B', label: '警戒器材',
    children: [
      { value: 'B1', label: 'B1 警戒标志杆' },
      { value: 'B2', label: 'B2 锥形事故标志柱' },
      { value: 'B3', label: 'B3 隔离警示带' },
      { value: 'B4', label: 'B4 危险警示牌' },
    ],
  },
  {
    value: 'C', label: '灭火器材',
    children: [
      { value: 'C1', label: 'C1 手提式灭火器' },
      { value: 'C2', label: 'C2 推车式灭火器' },
      { value: 'C3', label: 'C3 灭火器箱' },
      { value: 'C4', label: 'C4 A,B类比例混合器' },
    ],
  },
  {
    value: 'D', label: '通信器材',
    children: [
      { value: 'D1', label: 'D1 对讲机' },
      { value: 'D2', label: 'D2 手持扩音器' },
    ],
  },
  {
    value: 'E', label: '救生物资',
    children: [
      { value: 'E1', label: 'E1 救生衣' },
      { value: 'E2', label: 'E2 救生圈' },
    ],
  },
  {
    value: 'F', label: '破拆器材',
    children: [
      { value: 'F1', label: 'F1 手动破拆工具' },
      { value: 'F2', label: 'F2 液压破拆工具' },
    ],
  },
];

export const equipmentTypeLabelMap: Record<string, string> = {};
equipmentTypeOptions.forEach((cat) =>
  cat.children?.forEach((child) => {
    equipmentTypeLabelMap[child.value] = child.label;
  }),
);

/* ── Helpers ── */

export const genId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const getUnitSelectProps = (teams: { unitId: string; unitName: string }[]) => ({
  name: 'unitId' as const,
  label: '所属队伍',
  rules: [{ required: true, message: '请选择所属队伍' }],
  placeholder: '请选择所属队伍',
  options: teams.map((t) => ({ value: t.unitId, label: t.unitName })),
});

/* ── Mock Data ── */

export const initialBases: TeamBase[] = [
  { id: '1', unitId: 'TEAM001', unitName: '应急救援一队', unitType: '1', businessArea: '1', address: '北京市朝阳区化工路66号', affiliation: '市应急管理局', total: 25, directorId: 'p1', directorName: '张三', longitude: 116.46, latitude: 39.92 },
  { id: '2', unitId: 'TEAM002', unitName: '应急救援二队', unitType: '2', businessArea: '2', address: '上海市浦东新区临港大道88号', affiliation: '上海化工区管委会', total: 30, directorId: 'p2', directorName: '李四', longitude: 121.76, latitude: 31.12 },
  { id: '3', unitId: 'TEAM003', unitName: '应急救援三队', unitType: '3', businessArea: '3', address: '广州市番禺区南村兴业大道18号', affiliation: '市交通局', total: 18, directorId: 'p3', directorName: '王五', longitude: 113.38, latitude: 23.12 },
  { id: '4', unitId: 'TEAM004', unitName: '危化品救援专业队', unitType: '1', businessArea: '2', address: '南京市六合区化学工业园南路1号', affiliation: '南京化工园管委会', total: 22, directorId: 'p4', directorName: '赵六', longitude: 118.79, latitude: 32.22 },
  { id: '5', unitId: 'TEAM005', unitName: '水上救援突击队', unitType: '2', businessArea: '4', address: '武汉市江岸区沿江大道188号', affiliation: '市水务局', total: 20, directorId: 'p5', directorName: '陈七', longitude: 114.30, latitude: 30.60 },
  { id: '6', unitId: 'TEAM006', unitName: '山地救援先锋队', unitType: '3', businessArea: '5', address: '成都市都江堰市青城山大道1号', affiliation: '市应急管理局', total: 15, directorId: 'p1', directorName: '张三', longitude: 103.62, latitude: 30.55 },
];

export const initialPersonnel: TeamPersonnel[] = [
  { id: 'tp1', unitId: 'TEAM001', unitName: '应急救援一队', personnelId: 'p1', personnelName: '张三', age: 35, duty: '队长，全面负责队伍管理与应急救援指挥' },
  { id: 'tp2', unitId: 'TEAM001', unitName: '应急救援一队', personnelId: 'p2', personnelName: '李四', age: 32, duty: '副队长，协助队长管理队伍，负责现场协调' },
  { id: 'tp3', unitId: 'TEAM001', unitName: '应急救援一队', personnelId: 'p3', personnelName: '王五', age: 28, duty: '设备维护员，负责救援设备日常维护与保养' },
  { id: 'tp4', unitId: 'TEAM001', unitName: '应急救援一队', personnelId: 'p4', personnelName: '赵六', age: 26, duty: '通信员，负责应急通信保障' },
  { id: 'tp5', unitId: 'TEAM002', unitName: '应急救援二队', personnelId: 'p5', personnelName: '陈七', age: 38, duty: '队长，全面负责队伍管理与应急救援指挥' },
  { id: 'tp6', unitId: 'TEAM002', unitName: '应急救援二队', personnelId: 'p1', personnelName: '张三', age: 35, duty: '技术顾问，提供危化品处置技术支持' },
  { id: 'tp7', unitId: 'TEAM002', unitName: '应急救援二队', personnelId: 'p2', personnelName: '李四', age: 32, duty: '安全员，负责现场安全监督与风险评估' },
  { id: 'tp8', unitId: 'TEAM003', unitName: '应急救援三队', personnelId: 'p3', personnelName: '王五', age: 28, duty: '队长，全面负责队伍管理与应急救援指挥' },
  { id: 'tp9', unitId: 'TEAM003', unitName: '应急救援三队', personnelId: 'p4', personnelName: '赵六', age: 26, duty: '驾驶员，负责救援车辆驾驶与维护' },
  { id: 'tp10', unitId: 'TEAM003', unitName: '应急救援三队', personnelId: 'p5', personnelName: '陈七', age: 38, duty: '后勤保障员，负责现场物资调配' },
];

export const initialPPE: TeamPPE[] = [
  { id: 'ppe1', unitId: 'TEAM001', unitName: '应急救援一队', materialName: '消防头盔', materialType: '1', materialUse: '头部防护', numbers: 30 },
  { id: 'ppe2', unitId: 'TEAM001', unitName: '应急救援一队', materialName: '二级化学防护服', materialType: '2', materialUse: '危化品处置', numbers: 20 },
  { id: 'ppe3', unitId: 'TEAM001', unitName: '应急救援一队', materialName: '正压式空气呼吸器', materialType: '9', materialUse: '有毒环境呼吸防护', numbers: 25 },
  { id: 'ppe4', unitId: 'TEAM002', unitName: '应急救援二队', materialName: '灭火防护服', materialType: '4', materialUse: '火灾现场防护', numbers: 35 },
  { id: 'ppe5', unitId: 'TEAM002', unitName: '应急救援二队', materialName: '防化手套', materialType: '6', materialUse: '化学品防护', numbers: 50 },
  { id: 'ppe6', unitId: 'TEAM002', unitName: '应急救援二队', materialName: '防化靴', materialType: '7', materialUse: '足部化学品防护', numbers: 40 },
  { id: 'ppe7', unitId: 'TEAM003', unitName: '应急救援三队', materialName: '安全腰带', materialType: '8', materialUse: '高空作业安全', numbers: 20 },
  { id: 'ppe8', unitId: 'TEAM003', unitName: '应急救援三队', materialName: '防静电内衣', materialType: '5', materialUse: '静电防护', numbers: 25 },
  { id: 'ppe9', unitId: 'TEAM003', unitName: '应急救援三队', materialName: '轻型安全绳', materialType: '11', materialUse: '高空救援', numbers: 15 },
  { id: 'ppe10', unitId: 'TEAM001', unitName: '应急救援一队', materialName: '佩戴时防爆照明灯', materialType: '10', materialUse: '夜间照明', numbers: 30 },
];

export const initialEquipments: TeamEquipment[] = [
  { id: 'eq1', unitId: 'TEAM001', unitName: '应急救援一队', equipmentType: 'A1', numbers: 5 },
  { id: 'eq2', unitId: 'TEAM001', unitName: '应急救援一队', equipmentType: 'B1', numbers: 10 },
  { id: 'eq3', unitId: 'TEAM001', unitName: '应急救援一队', equipmentType: 'C1', numbers: 20 },
  { id: 'eq4', unitId: 'TEAM002', unitName: '应急救援二队', equipmentType: 'A2', numbers: 3 },
  { id: 'eq5', unitId: 'TEAM002', unitName: '应急救援二队', equipmentType: 'D1', numbers: 15 },
  { id: 'eq6', unitId: 'TEAM002', unitName: '应急救援二队', equipmentType: 'E1', numbers: 30 },
  { id: 'eq7', unitId: 'TEAM003', unitName: '应急救援三队', equipmentType: 'F1', numbers: 8 },
  { id: 'eq8', unitId: 'TEAM003', unitName: '应急救援三队', equipmentType: 'C3', numbers: 12 },
];

export const initialTrainings: TeamTraining[] = [
  { id: 'tr1', unitId: 'TEAM001', unitName: '应急救援一队', trainingDate: '2025-12-10', trainingContent: '危化品泄漏应急处置演练，模拟化工装置管道破裂导致有毒气体泄漏的应急响应与处置流程' },
  { id: 'tr2', unitId: 'TEAM001', unitName: '应急救援一队', trainingDate: '2025-11-05', trainingContent: '正压式空气呼吸器使用培训与考核，重点讲解面罩密封性检查、气瓶压力判断及佩戴操作规范' },
  { id: 'tr3', unitId: 'TEAM002', unitName: '应急救援二队', trainingDate: '2025-12-20', trainingContent: '火灾事故消防救援综合演练，包含火场侦查、人员疏散、灭火器使用及水带铺设等科目' },
  { id: 'tr4', unitId: 'TEAM002', unitName: '应急救援二队', trainingDate: '2025-10-15', trainingContent: '个体防护装备穿戴训练，规范二级化学防护服装与正压式空气呼吸器的组合穿戴流程' },
  { id: 'tr5', unitId: 'TEAM003', unitName: '应急救援三队', trainingDate: '2026-01-08', trainingContent: '交通事故救援技术培训，重点学习车辆破拆、伤员固定转运及现场交通管控技能' },
  { id: 'tr6', unitId: 'TEAM003', unitName: '应急救援三队', trainingDate: '2025-11-20', trainingContent: '急救技能培训，包含心肺复苏、止血包扎、骨折固定及伤员搬运等院前急救技术' },
  { id: 'tr7', unitId: 'TEAM001', unitName: '应急救援一队', trainingDate: '2026-02-14', trainingContent: '水域救援技术培训，包含急流救援、舟艇操作及溺水人员急救等水上救援技能' },
  { id: 'tr8', unitId: 'TEAM002', unitName: '应急救援二队', trainingDate: '2026-01-25', trainingContent: '通信设备操作培训，对讲机、卫星电话及应急通信组网设备的操作使用与故障排除' },
];

export const initialParticipations: TeamParticipation[] = [
  { id: 'pa1', unitId: 'TEAM001', unitName: '应急救援一队', accidentDate: '2025-08-15', accidentName: '某化工企业甲苯储罐泄漏事故', location: '江苏省南京市六合区化学工业园', directEconomicLoss: '约500万元' },
  { id: 'pa2', unitId: 'TEAM001', unitName: '应急救援一队', accidentDate: '2025-10-22', accidentName: '某高速公路危化品运输车辆侧翻事故', location: 'G25长深高速南京段K123+500', directEconomicLoss: '约200万元' },
  { id: 'pa3', unitId: 'TEAM002', unitName: '应急救援二队', accidentDate: '2025-06-10', accidentName: '某工业园区火灾事故', location: '上海市浦东新区临港产业园区', directEconomicLoss: '约800万元' },
  { id: 'pa4', unitId: 'TEAM002', unitName: '应急救援二队', accidentDate: '2025-11-03', accidentName: '某仓库化学品混存引发爆燃事故', location: '上海市奉贤区化工路288号', directEconomicLoss: '约350万元' },
  { id: 'pa5', unitId: 'TEAM003', unitName: '应急救援三队', accidentDate: '2025-07-28', accidentName: '某地铁施工段坍塌事故', location: '广州市天河区体育西路地铁施工段', directEconomicLoss: '约1200万元' },
  { id: 'pa6', unitId: 'TEAM003', unitName: '应急救援三队', accidentDate: '2026-01-12', accidentName: '某民房火灾事故', location: '广州市番禺区南村镇兴业大道', directEconomicLoss: '约80万元' },
];
