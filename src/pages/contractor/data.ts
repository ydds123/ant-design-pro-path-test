export type BasisType = 1 | 2; // 1=安全表现 2=安全业绩

export interface BehavBasisItem {
  id: string;
  contractorCode: string;
  content: string;
  controlScore: number;
}

export interface PerfBasisItem {
  id: string;
  contractorCode: string;
  project: string;
  controlScore: number;
  standard: string;
}

export interface CreditEvaluation {
  id: string;
  contractorId: string;
  contractorName: string;
  contractorCode: string;
  evaluationDate: string;
  basisType: BasisType;
  totalScore: number;
  inBlacklist: boolean;
  blacklistReason?: string;
}

export interface CreditEvaluationItem {
  id: string;
  evaluationId: string;
  basisItemId: string;
  basisContent: string;
  controlScore: number;
  deductScore: number;
  deductReason: string;
}

export const mockContractors = [
  { id: 'c001', name: '上虞建工集团', code: 'SY001' },
  { id: 'c002', name: '绍兴安装工程公司', code: 'SX002' },
];

export const mockBehavBasis: BehavBasisItem[] = [
  { id: 'bb001', contractorCode: 'SY001', content: '人员持证上岗情况', controlScore: 20 },
  { id: 'bb002', contractorCode: 'SY001', content: '安全教育培训落实情况', controlScore: 20 },
  { id: 'bb003', contractorCode: 'SY001', content: '作业现场安全防护措施', controlScore: 30 },
  { id: 'bb004', contractorCode: 'SY001', content: '违规行为记录', controlScore: 30 },
  { id: 'bb005', contractorCode: 'SX002', content: '人员持证上岗情况', controlScore: 25 },
  { id: 'bb006', contractorCode: 'SX002', content: '安全教育培训落实情况', controlScore: 25 },
  { id: 'bb007', contractorCode: 'SX002', content: '作业现场安全防护措施', controlScore: 50 },
];

export const mockPerfBasis: PerfBasisItem[] = [
  { id: 'pb001', contractorCode: 'SY001', project: '年度安全事故发生次数', controlScore: 40, standard: '零事故得满分，每发生1次扣10分' },
  { id: 'pb002', contractorCode: 'SY001', project: '安全检查整改完成率', controlScore: 30, standard: '完成率100%得满分，每降低10%扣5分' },
  { id: 'pb003', contractorCode: 'SY001', project: '安全培训完成率', controlScore: 30, standard: '完成率100%得满分，每降低10%扣5分' },
  { id: 'pb004', contractorCode: 'SX002', project: '年度安全事故发生次数', controlScore: 50, standard: '零事故得满分，每发生1次扣15分' },
  { id: 'pb005', contractorCode: 'SX002', project: '安全检查整改完成率', controlScore: 50, standard: '完成率100%得满分，每降低10%扣8分' },
];

export const mockEvaluations: CreditEvaluation[] = [
  {
    id: 'e001',
    contractorId: 'c001',
    contractorName: '上虞建工集团',
    contractorCode: 'SY001',
    evaluationDate: '2026-03-15',
    basisType: 1,
    totalScore: 85,
    inBlacklist: false,
  },
  {
    id: 'e002',
    contractorId: 'c001',
    contractorName: '上虞建工集团',
    contractorCode: 'SY001',
    evaluationDate: '2025-09-10',
    basisType: 2,
    totalScore: 62,
    inBlacklist: true,
    blacklistReason: '年度安全事故发生3次，严重违反安全管理规定',
  },
  {
    id: 'e003',
    contractorId: 'c002',
    contractorName: '绍兴安装工程公司',
    contractorCode: 'SX002',
    evaluationDate: '2026-01-20',
    basisType: 1,
    totalScore: 92,
    inBlacklist: false,
  },
];

export const mockEvaluationItems: CreditEvaluationItem[] = [
  { id: 'ei001', evaluationId: 'e001', basisItemId: 'bb001', basisContent: '人员持证上岗情况', controlScore: 20, deductScore: 5, deductReason: '2名人员证书过期未更新' },
  { id: 'ei002', evaluationId: 'e001', basisItemId: 'bb002', basisContent: '安全教育培训落实情况', controlScore: 20, deductScore: 0, deductReason: '' },
  { id: 'ei003', evaluationId: 'e001', basisItemId: 'bb003', basisContent: '作业现场安全防护措施', controlScore: 30, deductScore: 10, deductReason: '高处作业防护网未按规定设置' },
  { id: 'ei004', evaluationId: 'e001', basisItemId: 'bb004', basisContent: '违规行为记录', controlScore: 30, deductScore: 0, deductReason: '' },
  { id: 'ei005', evaluationId: 'e002', basisItemId: 'pb001', basisContent: '年度安全事故发生次数', controlScore: 40, deductScore: 30, deductReason: '本年度发生3次安全事故' },
  { id: 'ei006', evaluationId: 'e002', basisItemId: 'pb002', basisContent: '安全检查整改完成率', controlScore: 30, deductScore: 8, deductReason: '整改完成率仅73%' },
  { id: 'ei007', evaluationId: 'e003', basisItemId: 'bb005', basisContent: '人员持证上岗情况', controlScore: 25, deductScore: 0, deductReason: '' },
  { id: 'ei008', evaluationId: 'e003', basisItemId: 'bb006', basisContent: '安全教育培训落实情况', controlScore: 25, deductScore: 0, deductReason: '' },
  { id: 'ei009', evaluationId: 'e003', basisItemId: 'bb007', basisContent: '作业现场安全防护措施', controlScore: 50, deductScore: 8, deductReason: '部分区域警示标识不完整' },
];
