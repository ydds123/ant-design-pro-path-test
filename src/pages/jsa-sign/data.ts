export type RefItem = {
  id: string;
  level: string;
  name: string;
};

export type JsaStep = {
  key: string;
  name: string;
  hazards: RefItem[];
  measures: RefItem[];
};

export type SignRecord = {
  person: string;
  time: string;
  image?: string;
};

export type AppStep = {
  key: string;
  name: string;
  hazards: string[];
  measures: string[];
  executor: SignRecord | null;
};

export const WORK_TYPES = [
  '动火作业',
  '受限空间作业',
  '高处作业',
  '吊装作业',
  '临时用电作业',
  '动土作业',
  '断路作业',
  '盲板抽堵作业',
];

export const WORK_LEVELS = ['特级', '一级', '二级', '三级'];

export const ITEM_LEVELS = ['关键', '重大', '较大', '一般'];

export const PEOPLE = ['张伟', '李强', '王芳', '赵敏', '陈刚', '刘洋'];

export const HAZARD_LIBRARY: RefItem[] = [
  { id: 'h1', level: '重大', name: '易燃易爆气体泄漏，遇火源爆炸' },
  { id: 'h2', level: '较大', name: '动火火花引燃周边可燃物' },
  { id: 'h3', level: '较大', name: '高温熔渣飞溅造成灼烫' },
  { id: 'h4', level: '一般', name: '作业人员触电' },
  { id: 'h5', level: '较大', name: '高处作业坠落' },
  { id: 'h6', level: '重大', name: '受限空间内有毒有害气体积聚' },
  { id: 'h7', level: '一般', name: '交叉作业物体打击' },
  { id: 'h8', level: '较大', name: '厂内车辆伤害' },
];

export const MEASURE_LIBRARY: RefItem[] = [
  { id: 'm1', level: '关键', name: '作业前气体检测合格（可燃气体 ≤ 0.5%LEL）' },
  { id: 'm2', level: '关键', name: '清理动火点周围 10m 内可燃物' },
  { id: 'm3', level: '关键', name: '配备灭火器、接火盆与消防水带' },
  { id: 'm4', level: '一般', name: '设置警戒区并安排专人监护' },
  { id: 'm5', level: '关键', name: '断电挂牌上锁（LOTO）' },
  { id: 'm6', level: '一般', name: '佩戴安全帽、防护手套与护目镜' },
  { id: 'm7', level: '关键', name: '办理动火作业票并确认审批完成' },
  { id: 'm8', level: '一般', name: '作业结束后清理现场并留守观察 30 分钟' },
];

export const INITIAL_STEPS: JsaStep[] = [
  {
    key: 'step-1',
    name: '作业前准备',
    hazards: [HAZARD_LIBRARY[1]],
    measures: [MEASURE_LIBRARY[1], MEASURE_LIBRARY[2]],
  },
  {
    key: 'step-2',
    name: '管线切割与焊接',
    hazards: [HAZARD_LIBRARY[0], HAZARD_LIBRARY[2]],
    measures: [MEASURE_LIBRARY[0], MEASURE_LIBRARY[5]],
  },
];

export const INITIAL_APP_STEPS: AppStep[] = [
  {
    key: 'app-step-1',
    name: '作业前准备',
    hazards: ['动火火花引燃周边可燃物'],
    measures: ['清理动火点周围 10m 内可燃物', '配备灭火器、接火盆与消防水带'],
    executor: null,
  },
  {
    key: 'app-step-2',
    name: '管线切割与焊接',
    hazards: ['易燃易爆气体泄漏，遇火源爆炸', '高温熔渣飞溅造成灼烫'],
    measures: [
      '作业前气体检测合格（可燃气体 ≤ 0.5%LEL）',
      '佩戴安全帽、防护手套与护目镜',
    ],
    executor: null,
  },
];

export type JsaTemplate = {
  id: string;
  title: string;
  workType: string;
  levels: string[];
  steps: JsaStep[];
  updatedBy: string;
  updatedAt: string;
};

const makeStep = (
  key: string,
  name: string,
  hazards: RefItem[],
  measures: RefItem[],
): JsaStep => ({ key, name, hazards, measures });

export const JSA_TEMPLATES: JsaTemplate[] = [
  {
    id: 'tpl-1',
    title: '二级动火作业 JSA 模板',
    workType: '动火作业',
    levels: ['二级'],
    steps: INITIAL_STEPS,
    updatedBy: '张伟',
    updatedAt: '2026-12-07 14:28',
  },
  {
    id: 'tpl-2',
    title: '受限空间作业 JSA 模板',
    workType: '受限空间作业',
    levels: ['一级'],
    steps: [
      makeStep(
        'tpl-2-s1',
        '通风置换与气体检测',
        [HAZARD_LIBRARY[5]],
        [MEASURE_LIBRARY[0], MEASURE_LIBRARY[3]],
      ),
      makeStep(
        'tpl-2-s2',
        '进入受限空间作业',
        [HAZARD_LIBRARY[5], HAZARD_LIBRARY[3]],
        [MEASURE_LIBRARY[5], MEASURE_LIBRARY[3]],
      ),
    ],
    updatedBy: '李强',
    updatedAt: '2026-12-06 09:15',
  },
  {
    id: 'tpl-3',
    title: '高处作业 JSA 模板',
    workType: '高处作业',
    levels: ['二级'],
    steps: [
      makeStep(
        'tpl-3-s1',
        '作业前检查',
        [HAZARD_LIBRARY[4]],
        [MEASURE_LIBRARY[5], MEASURE_LIBRARY[3]],
      ),
      makeStep(
        'tpl-3-s2',
        '登高作业',
        [HAZARD_LIBRARY[4], HAZARD_LIBRARY[6]],
        [MEASURE_LIBRARY[5], MEASURE_LIBRARY[3]],
      ),
    ],
    updatedBy: '王芳',
    updatedAt: '2026-12-05 16:40',
  },
  {
    id: 'tpl-4',
    title: '吊装作业 JSA 模板',
    workType: '吊装作业',
    levels: ['一级'],
    steps: [
      makeStep(
        'tpl-4-s1',
        '吊装准备',
        [HAZARD_LIBRARY[6], HAZARD_LIBRARY[7]],
        [MEASURE_LIBRARY[3], MEASURE_LIBRARY[5]],
      ),
      makeStep(
        'tpl-4-s2',
        '吊装作业',
        [HAZARD_LIBRARY[6]],
        [MEASURE_LIBRARY[3], MEASURE_LIBRARY[6]],
      ),
    ],
    updatedBy: '赵敏',
    updatedAt: '2026-12-04 11:02',
  },
];

export const APP_INFO = {
  code: 'JSA-2026-112-001',
  workName: '二级动火作业 · 罐区管线焊接',
  area: '液氯罐区 / 管线改造',
  analysisTime: '2026-12-07 14:28',
};
