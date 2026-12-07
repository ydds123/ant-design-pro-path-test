export type ReportStage =
  | 'not_submitted'
  | 'request_failed'
  | 'processing'
  | 'unknown'
  | 'success'
  | 'failed';

export type SubmitStatus = 'not_submitted' | 'accepted' | 'rejected';
export type QueryStatus = 'not_queried' | 'success' | 'failed';
export type BatchStatus = 1 | 2 | 3;
export type RequestType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface ReportInterfaceMeta {
  requestType: RequestType;
  code: string;
  name: string;
  path: string;
  nameField?: string;
}

/**
 * 规范 3.x 的九类上报接口。
 * requestType 的取值顺序以数据字典为准，和章节顺序并不完全一致。
 */
export const REPORT_INTERFACES: ReportInterfaceMeta[] = [
  {
    requestType: 1,
    code: 'receiveUnitList',
    name: '风险单元',
    path: '/v2/data/receive/receiveUnitList',
    nameField: 'riskUnitName',
  },
  {
    requestType: 2,
    code: 'receiveEventList',
    name: '风险事件',
    path: '/v2/data/receive/receiveEventList',
    nameField: 'riskEventName',
  },
  {
    requestType: 3,
    code: 'receiveControlMeasuresList',
    name: '管控措施',
    path: '/v2/data/receive/receiveControlMeasuresList',
    nameField: 'riskMeasureDesc',
  },
  {
    requestType: 4,
    code: 'receiveDangerInvestigationList',
    name: '隐患信息',
    path: '/v2/data/receive/receiveDangerInvestigationList',
    nameField: 'dangerName',
  },
  {
    requestType: 5,
    code: 'receiveMeasuresTaskList',
    name: '隐患排查任务',
    path: '/v2/data/receive/receiveMeasuresTaskList',
    nameField: 'troubleshootContent',
  },
  {
    requestType: 6,
    code: 'receiveMeasuresTaskRecordList',
    name: '隐患排查记录',
    path: '/v2/data/receive/receiveMeasuresTaskRecordList',
  },
  {
    requestType: 7,
    code: 'receiveUnitStopList',
    name: '装置停工检修记录',
    path: '/v2/data/receive/receiveUnitStopList',
    nameField: 'stopReason',
  },
  {
    requestType: 8,
    code: 'receiveCheckDangerList',
    name: '专项检查隐患',
    path: '/v2/data/receive/receiveCheckDangerList',
    nameField: 'dangerName',
  },
  {
    requestType: 9,
    code: 'receiveCheckRecordList',
    name: '检查情况记录',
    path: '/v2/data/receive/receiveCheckRecordList',
  },
];

const INTERFACE_BY_TYPE = new Map(
  REPORT_INTERFACES.map((item) => [item.requestType, item]),
);

export function getInterfaceMeta(requestType: RequestType) {
  return INTERFACE_BY_TYPE.get(requestType) ?? REPORT_INTERFACES[0];
}

/** 接口业务字段的中文含义，字段名与规范第三章保持一致。 */
const INTERFACE_FIELD_LABELS: Record<string, string> = {
  hazardCode: '危险源编码',
  riskUnitId: '风险单元 ID',
  riskUnitName: '风险单元名称',
  hazardDep: '责任部门',
  hazardLiablePerson: '责任部门负责人',
  riskEventId: '风险事件 ID',
  riskEventName: '风险事件名称',
  dataSrc: '管控方式',
  riskMeasureDesc: '管控措施描述',
  troubleshootContent: '隐患排查内容',
  classify1: '管控措施分类 1',
  classify2: '管控措施分类 2',
  classify3: '管控措施分类 3',
  riskMeasureId: '管控措施 ID',
  checkCycle: '巡检周期',
  checkCycleUnit: '巡检周期单位',
  taskStartTime: '任务开始时间',
  workStartTime: '每日工作开始时间',
  workEndTime: '每日工作结束时间',
  workDayType: '工作日类型',
  workType: '任务类型',
  taskNum: '包保任务对应项',
  checkTaskId: '隐患排查任务 ID',
  checkRecordId: '隐患排查记录 ID',
  checkTime: '排查时间',
  mobileMe: '手机识别码 IMEI',
  isDefend: '是否包保责任人任务',
  createByMobile: '创建人手机号',
  dangerId: '隐患 ID',
  taskId: '检查任务 ID',
  checkType: '检查类型',
  checkItemId: '检查项 ID',
  checkScoreId: '检查项评分细则 ID',
  checkDate: '检查日期',
  checkPay: '罚款金额（元）',
  harmType: '危害类型',
  dangerName: '隐患名称',
  dangerLevel: '隐患等级',
  dangerSrc: '隐患来源',
  dangerManageType: '隐患治理类型',
  dangerDesc: '隐患描述',
  dangerReason: '隐患产生原因',
  controlMeasures: '控制措施',
  cost: '资金（万元）',
  dangerManageDeadline: '隐患治理期限',
  dangerState: '隐患状态',
  hazardDangerType: '隐患类型',
  hazardCategory: '隐患类别',
  registrant: '登记人',
  registTime: '登记时间',
  liablePerson: '整改责任人',
  checkAcceptPerson: '验收人',
  checkAcceptComment: '验收情况',
  checkAcceptTime: '验收时间',
  stopStartTime: '停工/检修开始时间',
  stopEndTime: '停工/检修结束时间',
  stopReason: '停工/检修原因',
  resultStatus: '是否停产整顿',
  deleted: '删除状态',
  createDate: '创建时间',
  createBy: '创建人',
  updateDate: '修改时间',
  updateBy: '修改人',
};

const INTERFACE_VALUE_LABELS: Record<string, Record<string, string>> = {
  deleted: { '0': '未删除', '1': '已删除' },
  dataSrc: { '1': '自动化监控', '2': '隐患排查', '3': '其他' },
  classify1: {
    '1': '工程技术',
    '2': '维护保养',
    '3': '操作行为',
    '4': '应急设施',
  },
  classify2: {
    '1-1': '工艺控制',
    '1-2': '关键设备/部件',
    '1-3': '安全附件',
    '1-4': '安全仪表',
    '1-5': '其它',
    '2-1': '动设备',
    '2-2': '静设备',
    '2-3': '其它',
    '3-1': '人员资质',
    '3-2': '操作记录',
    '3-3': '交接班',
    '3-4': '其它',
    '4-1': '应急设施',
    '4-2': '个体防护',
    '4-3': '消防设施',
    '4-4': '应急预案',
    '4-5': '其它',
  },
  dangerLevel: { '0': '一般隐患', '1': '重大隐患' },
  dangerSrc: {
    '1': '日常排查',
    '2': '综合性排查',
    '3': '专业性排查',
    '4': '季节性排查',
    '5': '重点时段及节假日前排查',
    '6': '事故类比排查',
    '7': '复产复工前排查',
    '8': '外聘专家诊断式排查',
    '9': '管控措施实效',
    '10': '其他',
  },
  dangerManageType: { '0': '即查即改', '1': '限期整改' },
  dangerState: { '0': '整改中', '1': '待验收', '9': '已验收' },
  hazardDangerType: {
    '1': '安全',
    '2': '工艺',
    '3': '电气',
    '4': '仪表',
    '5': '消防',
    '6': '总图',
    '7': '设备',
    '8': '其他',
  },
  hazardCategory: {
    '0': '其他隐患',
    '1': '主要负责人隐患',
    '2': '技术负责人隐患',
    '3': '操作负责人隐患',
  },
  workDayType: {
    '0': '每天',
    '1': '法定工作日',
    '2': '非法定工作日',
  },
  workType: {
    '0': '日常任务',
    '1': '主要负责人任务',
    '2': '技术负责人任务',
    '3': '操作负责人任务',
  },
  isDefend: { '0': '否', '1': '是' },
  checkType: {
    '1': '企业自查',
    '2': '市级及以下检查',
    '3': '省级检查',
    '4': '部级检查',
  },
  harmType: { '1': '事故隐患', '2': '火灾隐患' },
  resultStatus: { '0': '正常', '1': '停产整顿' },
};

export function getInterfaceDisplayValue(key: string, value: string) {
  return INTERFACE_VALUE_LABELS[key]?.[value] ?? value;
}

export interface InterfaceDataField {
  key: string;
  label: string;
  value: string;
  displayValue: string;
}

export interface ReportBusinessRecord {
  key: string;
  jobId: string;
  applyNo: string;
  companyCode: string;
  jobType: string;
  applyDate: string;
  applyDeptName: string;
  applyPersonName: string;
  jobModelLst: string;
  jobModelLstName: string;
  fireMethod: string;
  fireMethodName: string;
  fireCategory: string;
  firePerson: string;
  certNo: string;
  guardian: string;
  riskResult: string;
  dangerDescCode: string;
  jobStatus: string;
  jobContent: string;
  jobPlace: string;
  longitude: string;
  latitude: string;
  jobPart: string;
  jobCompanyName: string;
  jobCompPsnName: string;
  clockStatus: string;
  safeTruthPsnName: string;
  acceptTruthPsnName: string;
  jobTimeB: string;
  jobTimeE: string;
  confirm: string;
  thirdDeptId: string;
  active: string;
  creator: string;
  createTime: string;
  updator: string;
  updateTime: string;
  checkWay: string;
  filed: string;
  jobReportId: string;
  jobOwnerTel: string;
}

export interface DataReportRecord extends ReportBusinessRecord {
  /** 业务记录 ID，对应 4.2 返回的 id。 */
  reportId: string;
  /** 九类上报接口中的一种。 */
  requestType: RequestType;
  interfaceCode: string;
  interfaceName: string;
  interfacePath: string;
  /** 规范 3.x 中该接口自己的业务字段，避免使用统一但不存在于文档的 businessId/businessName。 */
  payloadFields: Record<string, string>;
  stage: ReportStage;
  submitStatus: SubmitStatus;
  queryStatus: QueryStatus;
  batchId?: string;
  batchStatus?: BatchStatus;
  batchTotal: number;
  batchErrorCount: number;
  batchErrorIds: string[];
  submittedAt?: string;
  lastQueriedAt?: string;
  failReason?: string;
  attempt: number;
  retryOfBatchId?: string;
}

export interface BatchErrorDetail {
  id: string;
  batchId: string;
  companyCode: string;
  requestType: string;
  receiveData: string;
  failReason: string;
  resultTime: string;
}

type RecordSeed = Partial<ReportBusinessRecord> &
  Pick<
    ReportBusinessRecord,
    | 'key'
    | 'jobId'
    | 'applyNo'
    | 'applyDate'
    | 'applyPersonName'
    | 'firePerson'
    | 'guardian'
    | 'jobContent'
    | 'jobPlace'
    | 'longitude'
  >;

const COMPANY_CODE = '330380083';
const DEPARTMENT = '技术维修部';
const JOB_STATUS = 'X1070104';
const MINUTE = 60 * 1000;
const MAX_BATCH_SIZE = 200;
const BASE_TIME = Date.UTC(2026, 11, 1, 1, 30, 0);

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

function formatStamp(timestamp: number) {
  const date = new Date(timestamp);
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('');
}

function formatDateTime(timestamp: number) {
  const stamp = formatStamp(timestamp);
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)} ${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}`;
}

function parseStamp(stamp: string) {
  return Date.UTC(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
    Number(stamp.slice(8, 10)),
    Number(stamp.slice(10, 12)),
    Number(stamp.slice(12, 14)),
  );
}

function shiftStamp(stamp: string, offsetMs: number) {
  return formatStamp(parseStamp(stamp) + offsetMs);
}

function createRecord(seed: RecordSeed): ReportBusinessRecord {
  const riskResult = seed.riskResult ?? 'X620107';
  const fireMethod = seed.fireMethod ?? 'X10306';
  const fireMethodName = seed.fireMethodName ?? '喷灯';

  return {
    companyCode: COMPANY_CODE,
    jobType: 'X10201',
    applyDeptName: DEPARTMENT,
    jobModelLst: fireMethod,
    jobModelLstName: fireMethodName,
    fireCategory: 'X10402',
    riskResult,
    dangerDescCode: riskResult
      ? Array.from({ length: 16 }, () => riskResult).join(',')
      : '',
    jobStatus: JOB_STATUS,
    latitude: '28.004239',
    jobPart: seed.jobPlace,
    jobCompanyName: '河南省鼎聚克实业有限公司',
    jobCompPsnName: seed.firePerson,
    clockStatus: '3',
    safeTruthPsnName: seed.firePerson,
    acceptTruthPsnName: seed.firePerson,
    jobTimeB: seed.applyDate,
    jobTimeE: shiftStamp(seed.applyDate, 24 * 60 * MINUTE),
    confirm: seed.firePerson,
    thirdDeptId: '1980512318348009473',
    active: '1',
    creator: seed.firePerson,
    createTime: seed.applyDate,
    updator: '夏尧',
    updateTime: shiftStamp(seed.applyDate, 2 * 24 * 60 * MINUTE),
    checkWay: '4',
    filed: '1',
    jobOwnerTel: '17342034517',
    ...seed,
    // JSON 里上报记录号与作业标识保持一致，避免生成数据时两处不一致。
    jobReportId: seed.jobId,
  } as ReportBusinessRecord;
}

/**
 * 首屏 10 条按参考截图还原，后面的记录按确定性规则生成。
 * 业务字段与上报状态分离：本文件只负责生成统一的批次/记录状态，不依赖页面。
 */
const FEATURED_RECORDS: RecordSeed[] = [
  {
    key: 'featured-1',
    jobId: '21253886854361112577',
    applyNo: 'WZLNGDH20261125002',
    applyDate: '20261125083126',
    applyPersonName: '杨闯',
    fireMethod: 'X10308',
    fireMethodName: '其他',
    fireCategory: 'X10403',
    firePerson: '菅圆周',
    certNo: '2085291202763728850',
    guardian: '密书伟',
    riskResult: 'X620107',
    jobContent: '区变二外楼梯护栏焊接修复',
    jobPlace: '区变二外楼梯',
    latitude: '28.004239',
    longitude: '121.083783',
    jobPart: '厂区变二外楼梯',
    jobCompPsnName: '杨闯',
    safeTruthPsnName: '杨闯',
    acceptTruthPsnName: '杨闯',
    jobTimeB: '20261125103306',
    jobTimeE: '20261126092542',
    confirm: '杨闯',
    creator: '杨闯',
    createTime: '20261125083129',
    updator: '夏尧',
    updateTime: '20261127172204',
    jobOwnerTel: '17342034517',
  },
  {
    key: 'featured-2',
    jobId: '21253886854361112578',
    applyNo: 'WZLNGDH20261124003',
    applyDate: '20261124091422',
    applyPersonName: '潘凡生',
    fireMethod: 'X10301',
    fireMethodName: '电焊',
    firePerson: '杨林周',
    certNo: '暂无证书',
    guardian: '唐希波',
    riskResult: 'X620107',
    jobContent: '#2罐罐顶护栏维修',
    jobPlace: '0301-TK-002',
    latitude: '28.004781',
    longitude: '121.079612',
  },
  {
    key: 'featured-3',
    jobId: '21214012637581110211',
    applyNo: 'WZLNGDH20261123004',
    applyDate: '20261123152210',
    applyPersonName: '杨明明',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '刘建凯',
    certNo: '2101902000000000001',
    guardian: '刘建科',
    riskResult: '',
    jobContent: '跨线平台护栏防腐',
    jobPlace: '5#罐预留区',
    latitude: '28.005012',
    longitude: '121.082116',
  },
  {
    key: 'featured-4',
    jobId: '21175002637581110312',
    applyNo: 'WZLNGDH20261122005',
    applyDate: '20261122104405',
    applyPersonName: '王思进',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '黄斌',
    certNo: '2013172000000000002',
    guardian: '郑正源',
    riskResult: '',
    jobContent: '0329增压机管线焊接',
    jobPlace: 'bog增压区',
    latitude: '28.004692',
    longitude: '121.082881',
  },
  {
    key: 'featured-5',
    jobId: '21159712637581110413',
    applyNo: 'WZLNGDH20261121006',
    applyDate: '20261121093215',
    applyPersonName: '王云科',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '赵连春',
    certNo: '暂无证书',
    guardian: '郑正源',
    riskResult: '',
    jobContent: '0329增压机管线补焊',
    jobPlace: '压力容器区',
    latitude: '28.004583',
    longitude: '121.082983',
  },
  {
    key: 'featured-6',
    jobId: '21177882637581110514',
    applyNo: 'WZLNGDH20261120007',
    applyDate: '20261120141836',
    applyPersonName: '王思进',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '赵连春、刘伟',
    certNo: '暂无证书',
    guardian: '郑正源',
    riskResult: 'X620107',
    jobContent: '0329增压机管线补焊',
    jobPlace: '压力容器区',
    latitude: '28.004576',
    longitude: '121.082983',
  },
  {
    key: 'featured-7',
    jobId: '21159712637581110615',
    applyNo: 'WZLNGDH20261119008',
    applyDate: '20261119110247',
    applyPersonName: '王云科',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '赵连春',
    certNo: '暂无证书',
    guardian: '郑正源',
    riskResult: '',
    jobContent: '0329增压机管线补焊',
    jobPlace: '压力容器区',
    latitude: '28.004571',
    longitude: '121.082970',
  },
  {
    key: 'featured-8',
    jobId: '21159702637581110716',
    applyNo: 'WZLNGDH20261118009',
    applyDate: '20261118081658',
    applyPersonName: '王云科',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '赵连春',
    certNo: '暂无证书',
    guardian: '郑正源',
    riskResult: '',
    jobContent: '0329增压机管线补焊',
    jobPlace: '压力容器区',
    latitude: '28.004568',
    longitude: '121.082990',
  },
  {
    key: 'featured-9',
    jobId: '21170652637581110817',
    applyNo: 'WZLNGDH20261117010',
    applyDate: '20261117153009',
    applyPersonName: '王思进',
    fireMethod: 'X10306',
    fireMethodName: '喷灯',
    firePerson: '赵连春、刘伟',
    certNo: '暂无证书',
    guardian: '郑正源',
    riskResult: 'X620107',
    jobContent: '0329增压机管线补焊',
    jobPlace: '压力容器区',
    latitude: '28.004566',
    longitude: '121.082990',
  },
  {
    key: 'featured-10',
    jobId: '21160802637581110918',
    applyNo: 'WZLNGDH20261116011',
    applyDate: '20261116094221',
    applyPersonName: '许开城',
    fireMethod: 'X10301,X10306',
    fireMethodName: '电焊、喷灯',
    fireCategory: 'X10402',
    firePerson: '张亮',
    certNo: '2116061000000000003',
    guardian: '郭驿涵',
    riskResult: 'X1070104',
    jobContent: '增压机行吊检修',
    jobPlace: '增压器行吊区',
    latitude: '28.004512',
    longitude: '121.083126',
  },
];

const PERSON_NAMES = [
  '杨闯',
  '潘凡生',
  '杨明明',
  '王思进',
  '王云科',
  '许开城',
  '黄斌',
  '张亮',
  '刘建凯',
  '赵连春',
  '周海波',
  '陈志强',
  '林伟',
  '郑正源',
  '郭驿涵',
  '唐希波',
  '密书伟',
  '夏尧',
];

const GUARDIAN_NAMES = [
  '郑正源',
  '唐希波',
  '刘建科',
  '密书伟',
  '郭驿涵',
  '夏尧',
  '周海波',
  '陈志强',
];

const COMPANY_NAMES = [
  '河南省鼎聚克实业有限公司',
  '浙江浙能温州液化天然气有限公司',
  '温州华电建设有限公司',
  '中石化第五建设有限公司',
  '浙江火电建设有限公司',
];

const JOB_CONTENTS = [
  '区变二外楼梯护栏焊接修复',
  '#2罐罐顶护栏维修',
  '跨线平台护栏防腐',
  '0329增压机管线焊接',
  '0329增压机管线补焊',
  '增压机行吊检修',
  '5#罐区管道支架加固',
  'bog增压区阀门更换',
  '压力容器人孔法兰修复',
  '厂区管廊照明维修',
];

const JOB_PLACES = [
  '区变二外楼梯',
  '0301-TK-002',
  '5#罐预留区',
  'bog增压区',
  '压力容器区',
  '增压器行吊区',
  '5#罐区',
  '厂区管廊',
  '#2罐罐顶',
  'LNG 装车区',
];

const FIRE_METHODS = [
  { code: 'X10301', name: '电焊' },
  { code: 'X10306', name: '喷灯' },
  { code: 'X10308', name: '其他' },
  { code: 'X10301,X10306', name: '电焊、喷灯' },
];

const FAILURE_REASONS = [
  'companyCode 不在 token 数据范围内',
  'jobContent 不能为空',
  'applyDate 时间格式不符合 yyyy-MM-dd HH:mm:ss',
  'certNo 长度超过字典限制',
  '危险源不存在，仅该条记录失败',
  'jobPlace 字典项不符合字典枚举',
  'id 不符合 uuid 正则',
];

const REQUEST_FAILURE_REASONS = [
  'HTTP 403 请求过于频繁',
  'HTTP 413 请求大小超过 15M',
  'HTTP 425 token 时间戳已过期',
  '网络超时，未收到响应',
  'HTTP 500 系统错误',
];

const BUSINESS_SAMPLES: Record<
  RequestType,
  { prefix: string; names: string[] }
> = {
  1: {
    prefix: 'RU',
    names: ['1#储罐区', '2#反应釜区', 'LNG装车区', '罐区泵房', '装卸车栈台'],
  },
  2: {
    prefix: 'RE',
    names: [
      '储罐泄漏造成火灾爆炸',
      '反应釜超温超压',
      '管线法兰泄漏',
      '机泵密封失效',
      '装卸臂脱落',
    ],
  },
  3: {
    prefix: 'CM',
    names: [
      '定期进行设备检修、报检',
      '设置安全阀与联锁',
      '可燃气体报警联动',
      '防雷防静电接地检测',
      '紧急切断阀',
    ],
  },
  4: {
    prefix: 'DG',
    names: [
      '液位计红线模糊',
      '消防通道堵塞',
      '安全阀超期未检',
      '可燃气体探测器故障',
      '防爆接线盒松动',
    ],
  },
  5: {
    prefix: 'CT',
    names: [
      '2026年12月日常排查任务',
      '重大危险源专项排查任务',
      '冬季防冻凝排查任务',
      '节假日专项排查任务',
      '开车前安全检查任务',
    ],
  },
  6: {
    prefix: 'CR',
    names: [
      '2026-11-28 储罐区排查记录',
      '2026-11-27 反应釜区排查记录',
      '2026-11-26 装卸区排查记录',
      '2026-11-25 泵房排查记录',
      '2026-11-24 管廊排查记录',
    ],
  },
  7: {
    prefix: 'US',
    names: [
      '1#装置停工检修',
      '2#装置停工检修',
      '储罐清罐检修',
      '装卸车栈台检修',
      '公用工程停车检修',
    ],
  },
  8: {
    prefix: 'SD',
    names: [
      '重大危险源专项检查-罐区',
      '动火作业专项检查',
      '受限空间专项检查',
      '装卸区专项检查',
      '消防设施专项检查',
    ],
  },
  9: {
    prefix: 'CQ',
    names: [
      '2026年11月安全检查',
      '2026年11月隐患排查治理检查',
      '2026年冬季安全大检查',
      '2026年11月消防检查',
      '2026年11月设备安全检查',
    ],
  },
};

function assignInterface(index: number) {
  const meta = REPORT_INTERFACES[index % REPORT_INTERFACES.length];
  const sample = BUSINESS_SAMPLES[meta.requestType];
  const name = sample.names[index % sample.names.length];

  return {
    requestType: meta.requestType,
    interfaceCode: meta.code,
    interfaceName: meta.name,
    interfacePath: meta.path,
    payloadFields: meta.nameField ? { [meta.nameField]: name } : {},
  };
}

const STAGE_COUNTS: Record<ReportStage, number> = {
  not_submitted: 18,
  request_failed: 24,
  processing: 48,
  unknown: 10,
  success: 340,
  failed: 162,
};

const FEATURED_STAGES: ReportStage[] = [
  'success',
  'processing',
  'failed',
  'success',
  'unknown',
  'request_failed',
  'not_submitted',
  'success',
  'failed',
  'success',
];

function makeBatchId(index: number) {
  return `${(index + 1).toString(16).padStart(8, '0')}efdff4eb449f4a0c9f96ad1cd97cd0e9`.slice(
    0,
    32,
  );
}

function makeReportId(index: number) {
  return `${(index + 1).toString(16).padStart(8, '0')}-4a2b-4c3d-9e8f-${String(
    index + 1,
  ).padStart(12, '0')}`;
}

function relatedId(record: DataReportRecord, salt: string) {
  const hex = `${salt}${record.reportId.replace(/-/g, '')}`
    .replace(/[^0-9a-f]/g, '')
    .padEnd(32, '0')
    .slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function auditFields(record: DataReportRecord) {
  return {
    deleted: '0',
    createDate: record.submittedAt ?? '',
    createBy: record.creator,
    updateDate: record.lastQueriedAt ?? record.submittedAt ?? '',
    updateBy: record.updator,
  };
}

function afterDays(record: DataReportRecord, days: number) {
  if (!record.submittedAt) {
    return '';
  }
  const match = record.submittedAt.match(
    /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/,
  );
  if (!match) {
    return '';
  }
  const base = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
  return formatDateTime(base + days * 24 * 60 * MINUTE);
}

/**
 * 按规范第三章的请求字段生成完整业务数据。
 * 字段名、公共字段和接口专属字段均以文档示例为准，页面详情与原始报文共用这份数据。
 */
function buildInterfacePayload(record: DataReportRecord) {
  const meta = getInterfaceMeta(record.requestType);
  const name = meta.nameField
    ? (record.payloadFields[meta.nameField] ?? '')
    : '';
  const submittedAt = record.submittedAt ?? '';
  const lastQueriedAt = record.lastQueriedAt ?? submittedAt;
  const common = {
    id: record.reportId,
    companyCode: record.companyCode,
  };
  const audit = auditFields(record);

  switch (record.requestType) {
    case 1:
      return {
        ...common,
        hazardCode: `${record.companyCode}0008`,
        riskUnitName: name,
        hazardDep: DEPARTMENT,
        hazardLiablePerson: record.applyPersonName,
        ...audit,
      };
    case 2:
      return {
        ...common,
        riskUnitId: relatedId(record, 'a1'),
        riskEventName: name,
        ...audit,
      };
    case 3:
      return {
        ...common,
        riskEventId: relatedId(record, 'b2'),
        dataSrc: '2',
        riskMeasureDesc: name,
        troubleshootContent: '1、静设备是否定期检修、报检。',
        classify1: '2',
        classify2: '2-2',
        classify3: '环保设施',
        ...audit,
      };
    case 4:
      return {
        ...common,
        hazardCode: `${record.companyCode}0008`,
        riskMeasureId: relatedId(record, 'c3'),
        checkRecordId: relatedId(record, 'd4'),
        dangerName: name,
        dangerLevel: '0',
        dangerSrc: '1',
        dangerManageType: '1',
        dangerDesc: name,
        dangerReason: '油漆老化。',
        controlMeasures: '控制措施',
        cost: '10',
        dangerManageDeadline: afterDays(record, 7),
        dangerState: '1',
        hazardDangerType: '1',
        hazardCategory: '0',
        registrant: record.applyPersonName,
        registTime: submittedAt,
        liablePerson: record.applyPersonName,
        checkAcceptPerson: record.guardian,
        checkAcceptComment: '验收情况',
        checkAcceptTime: lastQueriedAt,
        ...audit,
      };
    case 5:
      return {
        ...common,
        riskMeasureId: relatedId(record, 'e5'),
        troubleshootContent: name,
        checkCycle: '4',
        checkCycleUnit: '小时',
        taskStartTime: submittedAt,
        workStartTime: '8:00:00',
        workEndTime: '8:00:00',
        workDayType: '0',
        workType: '0',
        taskNum: '1',
        ...audit,
      };
    case 6:
      return {
        ...common,
        checkTaskId: record.reportId,
        checkTime: submittedAt,
        mobileMe: '868993065120435',
        isDefend: '0',
        createBy: record.creator,
        createByMobile: '13512341234',
      };
    case 7:
      return {
        ...common,
        hazardCode: `${record.companyCode}0008`,
        riskUnitId: relatedId(record, 'f6'),
        stopStartTime: submittedAt,
        stopEndTime: lastQueriedAt,
        stopReason: name || '停工检修',
        createDate: submittedAt,
        createBy: record.creator,
        updateDate: lastQueriedAt,
        updateBy: record.updator,
      };
    case 8:
      return {
        ...common,
        dangerId: relatedId(record, 'a7'),
        taskId: relatedId(record, 'b8'),
        checkType: '1',
        checkItemId: relatedId(record, 'c9'),
        checkScoreId: relatedId(record, 'd0'),
        checkDate: submittedAt.slice(0, 10),
        checkPay: '2000',
        harmType: '1',
        ...audit,
      };
    case 9:
      return {
        ...common,
        hazardCode: `${record.companyCode}0008`,
        taskId: relatedId(record, 'e1'),
        checkType: '1',
        checkDate: submittedAt.slice(0, 10),
        resultStatus: '0',
        createDate: submittedAt,
        createBy: record.creator,
        updateDate: lastQueriedAt,
        updateBy: record.updator,
      };
    default:
      return common;
  }
}

const COMMON_PAYLOAD_KEYS = new Set(['id', 'companyCode']);

export function getInterfaceDataFields(
  record: DataReportRecord,
): InterfaceDataField[] {
  const payload = buildInterfacePayload(record);
  return Object.entries(payload)
    .filter(([key]) => !COMMON_PAYLOAD_KEYS.has(key))
    .map(([key, rawValue]) => {
      const value = String(rawValue ?? '');
      return {
        key,
        label: INTERFACE_FIELD_LABELS[key] ?? key,
        value,
        displayValue: getInterfaceDisplayValue(key, value),
      };
    });
}

function shuffle<T>(items: T[], seed: number) {
  let current = seed;
  for (let index = items.length - 1; index > 0; index -= 1) {
    current = (current * 1664525 + 1013904223) >>> 0;
    const swapIndex = current % (index + 1);
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

function buildStageQueue() {
  const remainder = { ...STAGE_COUNTS };
  FEATURED_STAGES.forEach((stage) => {
    remainder[stage] -= 1;
  });

  const rest: ReportStage[] = [];
  (Object.keys(remainder) as ReportStage[]).forEach((stage) => {
    for (let index = 0; index < remainder[stage]; index += 1) {
      rest.push(stage);
    }
  });
  shuffle(rest, 20261201);

  return [...FEATURED_STAGES, ...rest];
}

function buildGeneratedBases() {
  const baseTimestamp = Date.UTC(2026, 10, 15, 8, 0, 0);

  return Array.from({ length: 592 }, (_, index) => {
    const timestamp = baseTimestamp - index * 45 * MINUTE;
    const applyDate = formatStamp(timestamp);
    const method = FIRE_METHODS[index % FIRE_METHODS.length];
    const firePerson = PERSON_NAMES[index % PERSON_NAMES.length];
    const guardian = GUARDIAN_NAMES[(index + 3) % GUARDIAN_NAMES.length];
    const riskResult =
      index % 4 === 0 ? '' : index % 5 === 0 ? 'X1070104' : 'X620107';

    return createRecord({
      key: `generated-${index + 1}`,
      jobId: `2125388685436111${2600 + index}`,
      applyNo: `WZLNGDH${applyDate.slice(0, 8)}${String(index + 21).padStart(3, '0')}`,
      applyDate,
      applyPersonName: PERSON_NAMES[(index + 5) % PERSON_NAMES.length],
      fireMethod: method.code,
      fireMethodName: method.name,
      firePerson,
      certNo: index % 3 === 0 ? '暂无证书' : `208529120276372${8850 + index}`,
      guardian,
      riskResult,
      jobContent: JOB_CONTENTS[index % JOB_CONTENTS.length],
      jobPlace: JOB_PLACES[index % JOB_PLACES.length],
      latitude: (28.004 + (index % 50) / 10000).toFixed(6),
      longitude: (121.078 + (index % 90) / 10000).toFixed(6),
      jobCompanyName: COMPANY_NAMES[index % COMPANY_NAMES.length],
      jobOwnerTel: `1734203${4517 + index}`,
    });
  });
}

function chunk<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function assignAcceptedBatch(
  group: DataReportRecord[],
  batchId: string,
  status: BatchStatus,
  submittedAt: string,
  lastQueriedAt: string,
) {
  const errors = group.filter((record) => record.stage === 'failed');
  group.forEach((record, index) => {
    record.batchId = batchId;
    record.batchStatus = status;
    record.batchTotal = group.length;
    record.batchErrorCount = errors.length;
    record.batchErrorIds = errors.map((error) => error.reportId);
    record.submitStatus = 'accepted';
    record.queryStatus = 'success';
    record.submittedAt = submittedAt;
    record.lastQueriedAt = lastQueriedAt;
    if (record.stage === 'failed') {
      record.failReason = FAILURE_REASONS[index % FAILURE_REASONS.length];
    }
  });
}

function groupByRequestType(records: DataReportRecord[]) {
  const groups = new Map<RequestType, DataReportRecord[]>();
  records.forEach((record) => {
    const group = groups.get(record.requestType) ?? [];
    group.push(record);
    groups.set(record.requestType, group);
  });
  return groups;
}

export function buildReportRecords(): DataReportRecord[] {
  const bases = [
    ...FEATURED_RECORDS.map((record) => createRecord(record)),
    ...buildGeneratedBases(),
  ];
  const stages = buildStageQueue();
  const records: DataReportRecord[] = bases.map((base, index) => ({
    ...base,
    reportId: makeReportId(index),
    ...assignInterface(index),
    stage: stages[index],
    submitStatus: 'not_submitted',
    queryStatus: 'not_queried',
    batchTotal: 0,
    batchErrorCount: 0,
    batchErrorIds: [],
    attempt: stages[index] === 'not_submitted' ? 0 : 1,
  }));

  let batchSequence = 0;

  const finalRecords = records.filter(
    (record) => record.stage === 'success' || record.stage === 'failed',
  );
  const finalByType = groupByRequestType(finalRecords);

  // 同一批次必须属于同一上报接口。每个接口保留一个全成功批次，
  // 其余成功/失败记录打散后按 10 条一批，形成“部分失败”批次。
  REPORT_INTERFACES.forEach((meta) => {
    const group = finalByType.get(meta.requestType) ?? [];
    const successRecords = group.filter((record) => record.stage === 'success');
    const failedRecords = group.filter((record) => record.stage === 'failed');
    const cleanBatch = successRecords.slice(0, 10);

    if (cleanBatch.length > 0) {
      const submittedAt = formatDateTime(
        BASE_TIME - batchSequence * 37 * MINUTE,
      );
      assignAcceptedBatch(
        cleanBatch,
        makeBatchId(batchSequence),
        2,
        submittedAt,
        formatDateTime(BASE_TIME - batchSequence * 37 * MINUTE + 2 * MINUTE),
      );
      batchSequence += 1;
    }

    const mixedRecords = shuffle(
      [...successRecords.slice(cleanBatch.length), ...failedRecords],
      20261202 + meta.requestType,
    );
    chunk(mixedRecords, MAX_BATCH_SIZE).forEach((batch) => {
      const errorCount = batch.filter(
        (record) => record.stage === 'failed',
      ).length;
      const submittedAt = formatDateTime(
        BASE_TIME - batchSequence * 37 * MINUTE,
      );
      assignAcceptedBatch(
        batch,
        makeBatchId(batchSequence),
        errorCount > 0 ? 3 : 2,
        submittedAt,
        formatDateTime(BASE_TIME - batchSequence * 37 * MINUTE + 2 * MINUTE),
      );
      batchSequence += 1;
    });
  });

  const processingByType = groupByRequestType(
    records.filter((record) => record.stage === 'processing'),
  );
  REPORT_INTERFACES.forEach((meta) => {
    chunk(processingByType.get(meta.requestType) ?? [], MAX_BATCH_SIZE).forEach(
      (batch) => {
        const submittedAt = formatDateTime(
          BASE_TIME - batchSequence * 37 * MINUTE,
        );
        assignAcceptedBatch(
          batch,
          makeBatchId(batchSequence),
          1,
          submittedAt,
          formatDateTime(BASE_TIME - 12 * MINUTE),
        );
        batchSequence += 1;
      },
    );
  });

  const unknownByType = groupByRequestType(
    records.filter((record) => record.stage === 'unknown'),
  );
  REPORT_INTERFACES.forEach((meta) => {
    chunk(unknownByType.get(meta.requestType) ?? [], MAX_BATCH_SIZE).forEach(
      (batch) => {
        const submittedAt = formatDateTime(
          BASE_TIME - batchSequence * 37 * MINUTE,
        );
        assignAcceptedBatch(
          batch,
          makeBatchId(batchSequence),
          1,
          submittedAt,
          formatDateTime(BASE_TIME - 90 * MINUTE),
        );
        batch.forEach((record) => {
          record.queryStatus = 'failed';
          record.failReason = '查询批次结果超时，尚未确认政府端处理状态';
        });
        batchSequence += 1;
      },
    );
  });

  records
    .filter((record) => record.stage === 'request_failed')
    .forEach((record, index) => {
      record.submitStatus = 'rejected';
      record.queryStatus = 'not_queried';
      record.submittedAt = formatDateTime(
        BASE_TIME - (index + 1) * 19 * MINUTE,
      );
      record.failReason =
        REQUEST_FAILURE_REASONS[index % REQUEST_FAILURE_REASONS.length];
      if (index % 7 === 0) {
        record.attempt = 2;
      }
    });

  return records;
}

/**
 * 3.x 上报请求明文结构。实际发送前还会对 data 做 AES + Base64。
 * data 使用规范第三章定义的完整字段，而不是前端聚合字段。
 */
export function buildRequestJson(record: DataReportRecord) {
  return JSON.stringify({ data: [buildInterfacePayload(record)] });
}

export function buildSubmitResponseJson(record: DataReportRecord) {
  if (record.submitStatus === 'accepted' && record.batchId) {
    return `{"obj":{"batchId":"${record.batchId}"}}`;
  }
  if (record.stage === 'not_submitted') {
    return '{"code":0,"message":"尚未提交","data":""}';
  }
  return JSON.stringify({
    code: 0,
    message: record.failReason ?? '请求失败',
    data: '',
    expand: '',
  });
}

export function buildBatchQueryJson(record: DataReportRecord) {
  if (!record.batchId) {
    return '{"code":0,"message":"无批次号，无法查询批次结果","data":""}';
  }
  if (record.queryStatus === 'failed') {
    return '{"code":0,"message":"查询批次结果超时，请稍后重试","data":""}';
  }
  return JSON.stringify({
    obj: [
      {
        batchId: record.batchId,
        status: record.batchStatus,
        statistics: {
          totalCount: record.batchTotal,
          errorCount: record.batchErrorCount,
        },
        errorIds: record.batchErrorIds,
      },
    ],
  });
}

export function toBatchErrorDetail(record: DataReportRecord): BatchErrorDetail {
  return {
    id: record.reportId,
    batchId: record.batchId ?? '',
    companyCode: record.companyCode,
    requestType: String(record.requestType),
    receiveData: buildRequestJson(record),
    failReason: record.failReason ?? '未知错误',
    resultTime: record.lastQueriedAt ?? '',
  };
}

export function buildErrorQueryJson(
  record: DataReportRecord,
  batchErrors: BatchErrorDetail[] = [],
) {
  if (!record.batchId) {
    return '{"code":0,"message":"无批次号，无法查询错误明细","data":""}';
  }
  const details =
    batchErrors.length > 0
      ? batchErrors
      : record.stage === 'failed'
        ? [toBatchErrorDetail(record)]
        : [];
  return JSON.stringify({ obj: details });
}
