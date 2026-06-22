import type { ExpertBase, ExpertTask, ExpertParticipation } from './data.d';

/* ---- Shared Reference Data ---- */

export const mockExperts = [
  { id: 'e1', expertId: 'EXP001', expertName: '刘建国' },
  { id: 'e2', expertId: 'EXP002', expertName: '陈明华' },
  { id: 'e3', expertId: 'EXP003', expertName: '周志远' },
];

/* ---- Enum Options ---- */

export const genderOptions = [
  { value: '0', label: '女' },
  { value: '1', label: '男' },
];

export const educationOptions = [
  { value: '1', label: '高中以下' },
  { value: '2', label: '高中或中专' },
  { value: '3', label: '专科（大专）' },
  { value: '4', label: '本科' },
  { value: '5', label: '硕士' },
  { value: '6', label: '博士' },
  { value: '7', label: '无' },
];

export const titleOptions = [
  { value: '1', label: '正高级' },
  { value: '2', label: '副高级' },
  { value: '3', label: '中级' },
  { value: '4', label: '中级以下' },
  { value: '5', label: '未评职称' },
];

export const isPassOptions = [
  { value: '0', label: '否' },
  { value: '1', label: '是' },
];

export const businessDomainOptions = [
  { value: '1', label: '灾害事故救援' },
  { value: '2', label: '危化品泄漏救援' },
  { value: '3', label: '交通事故救援' },
  { value: '4', label: '水上救援' },
  { value: '5', label: '山地救援' },
  { value: '6', label: '公共卫生事件救援' },
  { value: '7', label: '其他领域' },
];

export const expertiseOptions = [
  { value: '1', label: '化工机电仪器仪表' },
  { value: '2', label: '化工工程' },
  { value: '3', label: '化工工艺' },
  { value: '4', label: '安全管理' },
  { value: '5', label: '电气工程及自动化' },
  { value: '6', label: '储运工程' },
  { value: '7', label: '工业分析' },
  { value: '8', label: '高分子材料' },
  { value: '9', label: '化工机械' },
  { value: '10', label: '环境化学' },
  { value: '11', label: '工业催化化学' },
  { value: '12', label: '再生资源化学' },
];

export const executionResultOptions = [
  { value: '1', label: '合格' },
  { value: '2', label: '不合格' },
];

export const expertOptions = mockExperts.map((e) => ({
  value: e.expertId,
  label: `${e.expertName} (${e.expertId})`,
}));

/* ---- Enum Maps (for table display) ---- */

export const genderMap: Record<string, string> = { '0': '女', '1': '男' };
export const educationMap: Record<string, string> = {
  '1': '高中以下', '2': '高中或中专', '3': '专科（大专）', '4': '本科', '5': '硕士', '6': '博士', '7': '无',
};
export const titleMap: Record<string, string> = {
  '1': '正高级', '2': '副高级', '3': '中级', '4': '中级以下', '5': '未评职称',
};
export const isPassMap: Record<string, string> = { '0': '否', '1': '是' };
export const businessDomainMap: Record<string, string> = {
  '1': '灾害事故救援', '2': '危化品泄漏救援', '3': '交通事故救援', '4': '水上救援', '5': '山地救援', '6': '公共卫生事件救援', '7': '其他领域',
};
export const expertiseMap: Record<string, string> = {
  '1': '化工机电仪器仪表', '2': '化工工程', '3': '化工工艺', '4': '安全管理', '5': '电气工程及自动化', '6': '储运工程', '7': '工业分析', '8': '高分子材料', '9': '化工机械', '10': '环境化学', '11': '工业催化化学', '12': '再生资源化学',
};
export const executionResultMap: Record<string, string> = { '1': '合格', '2': '不合格' };

/* ---- Helpers ---- */

export const genId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---- Mock Initial Data ---- */

export const initialBases: ExpertBase[] = [
  { id: 'b1', expertId: 'EXP001', expertName: '刘建国', gender: '1', dateOfBirth: '1965-03-15', education: '4', major: '化工工程', title: '1', affiliation: '省应急管理厅', telephone: '13800138001', email: 'liujg@example.com', isPass: '1', businessDomain: '2', address: 'XX省XX市长宁区仙霞路100号', longitude: 120.12, latitude: 30.23, expertise: '2' },
  { id: 'b2', expertId: 'EXP002', expertName: '陈明华', gender: '1', dateOfBirth: '1972-08-22', education: '5', major: '安全管理', title: '2', affiliation: 'XX大学安全工程学院', telephone: '13900139002', email: 'chenmh@example.com', isPass: '1', businessDomain: '1', address: 'XX省XX市西湖区求是路200号', longitude: 121.47, latitude: 31.23, expertise: '4' },
  { id: 'b3', expertId: 'EXP003', expertName: '周志远', gender: '1', dateOfBirth: '1978-11-03', education: '6', major: '环境化学', title: '1', affiliation: '省环境科学研究院', telephone: '13700137003', email: 'zhouzy@example.com', isPass: '1', businessDomain: '6', address: 'XX省XX市鼓楼区北京西路88号', longitude: 118.78, latitude: 32.06, expertise: '10' },
  { id: 'b4', expertId: 'EXP004', expertName: '赵丽华', gender: '0', dateOfBirth: '1982-05-18', education: '5', major: '化工工艺', title: '2', affiliation: 'XX化工集团安全部', telephone: '13600136004', email: 'zhaolh@example.com', isPass: '1', businessDomain: '2', address: 'XX省XX市滨江区江南大道55号', longitude: 119.95, latitude: 30.28, expertise: '3' },
  { id: 'b5', expertId: 'EXP005', expertName: '黄伟强', gender: '1', dateOfBirth: '1968-09-25', education: '4', major: '化工机械', title: '1', affiliation: '省特种设备检测院', telephone: '13500135005', email: 'huangwq@example.com', isPass: '1', businessDomain: '3', address: 'XX省XX市鹿城区学院路120号', longitude: 120.68, latitude: 27.99, expertise: '9' },
  { id: 'b6', expertId: 'EXP006', expertName: '吴秀英', gender: '0', dateOfBirth: '1985-12-10', education: '4', major: '电气工程及自动化', title: '3', affiliation: 'XX市应急指挥中心', telephone: '13400134006', email: 'wuxy@example.com', isPass: '0', businessDomain: '1', address: 'XX省XX市海曙区解放南路66号', longitude: 121.54, latitude: 29.87, expertise: '5' },
  { id: 'b7', expertId: 'EXP007', expertName: '孙继海', gender: '1', dateOfBirth: '1975-06-30', education: '3', major: '储运工程', title: '3', affiliation: 'XX石油化工公司', telephone: '13300133007', email: 'sunjh@example.com', isPass: '1', businessDomain: '4', address: 'XX省XX市芝罘区港湾大道200号', longitude: 122.12, latitude: 37.51, expertise: '6' },
  { id: 'b8', expertId: 'EXP008', expertName: '李思琪', gender: '0', dateOfBirth: '1990-02-14', education: '5', major: '工业分析', title: '3', affiliation: 'XX职业卫生检测中心', telephone: '13200132008', email: 'lisiq@example.com', isPass: '1', businessDomain: '6', address: 'XX省XX市包河区芜湖路300号', longitude: 117.28, latitude: 31.86, expertise: '7' },
];

export const initialTasks: ExpertTask[] = [
  { id: 't1', expertId: ['EXP001'], expertName: ['刘建国'], execDate: '2025-03-10', content: '对XX化工厂安全生产进行专项检查，重点检查危化品存储区域安全设施及应急预案演练情况', executionResult: '1' },
  { id: 't2', expertId: ['EXP002'], expertName: ['陈明华'], execDate: '2025-03-15', content: '参与XX市地震灾害应急救援演练，指导现场救援队伍人员搜救技术操作', executionResult: '1' },
  { id: 't3', expertId: ['EXP003'], expertName: ['周志远'], execDate: '2025-04-02', content: '对XX区公共卫生事件应急处置方案进行专家评审，提出改进意见', executionResult: '1' },
  { id: 't4', expertId: ['EXP001'], expertName: ['刘建国'], execDate: '2025-04-18', content: '参与XX危化品泄漏事故现场处置，提出封堵及中和处理技术方案', executionResult: '1' },
  { id: 't5', expertId: ['EXP004'], expertName: ['赵丽华'], execDate: '2025-05-05', content: '对XX化工企业进行安全生产评估，评审企业应急预案编制情况', executionResult: '2' },
  { id: 't6', expertId: ['EXP005'], expertName: ['黄伟强'], execDate: '2025-05-22', content: '参与XX高速公路危化品运输车辆侧翻事故现场技术支援', executionResult: '1' },
  { id: 't7', expertId: ['EXP007'], expertName: ['孙继海'], execDate: '2025-06-08', content: '对XX河段水上应急演练进行技术指导，评估演练效果', executionResult: '1' },
  { id: 't8', expertId: ['EXP002'], expertName: ['陈明华'], execDate: '2025-06-20', content: '参与XX省应急管理系统春季安全生产专项督查', executionResult: '1' },
];

export const initialParticipations: ExpertParticipation[] = [
  { id: 'p1', expertId: ['EXP001'], expertName: ['刘建国'], execDate: '2024-08-15', content: '参与XX市化工企业爆炸事故调查，分析事故原因并提出整改建议' },
  { id: 'p2', expertId: ['EXP002'], expertName: ['陈明华'], execDate: '2024-09-20', content: '参与XX省自然灾害灾情评估调查，提交灾后重建技术方案' },
  { id: 'p3', expertId: ['EXP003'], expertName: ['周志远'], execDate: '2024-11-05', content: '参与XX地区水源污染事件调查，完成污染源溯源分析报告' },
  { id: 'p4', expertId: ['EXP004'], expertName: ['赵丽华'], execDate: '2025-01-12', content: '参与XX化工企业泄漏事故责任认定调查，出具技术鉴定意见' },
  { id: 'p5', expertId: ['EXP005'], expertName: ['黄伟强'], execDate: '2025-02-28', content: '参与XX交通事故原因深度调查，完成车辆技术状态鉴定' },
  { id: 'p6', expertId: ['EXP007'], expertName: ['孙继海'], execDate: '2025-04-10', content: '参与XX内河船舶碰撞事故调查，分析事故责任' },
];
