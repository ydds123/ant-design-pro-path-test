export type RefItem = {
  id: string;
  category1: string;
  category2: string;
  name: string;
};

export type CategoryNode = {
  name: string;
  children: string[];
};

export const buildCategoryTree = (items: RefItem[]): CategoryNode[] => {
  const map = new Map<string, Set<string>>();
  items.forEach((item) => {
    const children = map.get(item.category1) ?? new Set<string>();
    children.add(item.category2);
    map.set(item.category1, children);
  });
  return Array.from(map, ([name, children]) => ({
    name,
    children: Array.from(children),
  }));
};

export type JsaHazard = RefItem & {
  measures: RefItem[];
};

export type JsaStep = {
  key: string;
  name: string;
  hazards: JsaHazard[];
};

export type SignRecord = {
  person: string;
  time: string;
  image?: string;
};

export type StepMeasure = {
  key: string;
  name: string;
  signature: SignRecord | null;
};

/** 新版：一条作业步骤 → 多个危害因素 → 每个危害因素多条措施 + 每条措施一个签字 */
export type NewMeasure = {
  key: string;
  name: string;
  custom?: boolean;
  signature: SignRecord | null;
};

export type NewHazard = {
  key: string;
  name: string;
  measures: NewMeasure[];
  custom?: boolean;
};

export type NewAppStep = {
  key: string;
  name: string;
  hazards: NewHazard[];
};

export type AppStep = {
  key: string;
  name: string;
  hazards: string[];
  measures: StepMeasure[];
  executors: SignRecord[];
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

export const PEOPLE = ['张伟', '李强', '王芳', '赵敏', '陈刚', '刘洋'];

export const HAZARD_LIBRARY: RefItem[] = [
  {
    id: 'h1',
    category1: '动火作业',
    category2: '作业前准备',
    name: '易燃易爆气体泄漏，遇火源爆炸',
  },
  {
    id: 'h2',
    category1: '动火作业',
    category2: '动火作业过程',
    name: '动火火花引燃周边可燃物',
  },
  {
    id: 'h3',
    category1: '动火作业',
    category2: '动火作业过程',
    name: '高温熔渣飞溅造成灼烫',
  },
  {
    id: 'h4',
    category1: '通用',
    category2: '人员操作',
    name: '作业人员触电',
  },
  {
    id: 'h5',
    category1: '高处作业',
    category2: '作业过程',
    name: '高处作业坠落',
  },
  {
    id: 'h6',
    category1: '受限空间',
    category2: '作业过程',
    name: '受限空间内有毒有害气体积聚',
  },
  {
    id: 'h7',
    category1: '通用',
    category2: '交叉作业',
    name: '交叉作业物体打击',
  },
  {
    id: 'h8',
    category1: '通用',
    category2: '厂内交通',
    name: '厂内车辆伤害',
  },
];

export const MEASURE_LIBRARY: RefItem[] = [
  {
    id: 'm1',
    category1: '技术措施',
    category2: '检测监测',
    name: '作业前气体检测合格（可燃气体 ≤ 0.5%LEL）',
  },
  {
    id: 'm2',
    category1: '技术措施',
    category2: '隔离清理',
    name: '清理动火点周围 10m 内可燃物',
  },
  {
    id: 'm3',
    category1: '应急措施',
    category2: '消防器材',
    name: '配备灭火器、接火盆与消防水带',
  },
  {
    id: 'm4',
    category1: '管理措施',
    category2: '现场监护',
    name: '设置警戒区并安排专人监护',
  },
  {
    id: 'm5',
    category1: '技术措施',
    category2: '能量隔离',
    name: '断电挂牌上锁（LOTO）',
  },
  {
    id: 'm6',
    category1: '个体防护',
    category2: '防护用品',
    name: '佩戴安全帽、防护手套与护目镜',
  },
  {
    id: 'm7',
    category1: '管理措施',
    category2: '作业许可',
    name: '办理动火作业票并确认审批完成',
  },
  {
    id: 'm8',
    category1: '管理措施',
    category2: '作业收尾',
    name: '作业结束后清理现场并留守观察 30 分钟',
  },
];

export const INITIAL_STEPS: JsaStep[] = [
  {
    key: 'step-1',
    name: '作业前准备',
    hazards: [
      {
        ...HAZARD_LIBRARY[1],
        measures: [MEASURE_LIBRARY[1], MEASURE_LIBRARY[2]],
      },
    ],
  },
  {
    key: 'step-2',
    name: '管线切割与焊接',
    hazards: [
      { ...HAZARD_LIBRARY[0], measures: [MEASURE_LIBRARY[0]] },
      { ...HAZARD_LIBRARY[2], measures: [MEASURE_LIBRARY[5]] },
    ],
  },
];

export const INITIAL_APP_STEPS: AppStep[] = [
  {
    key: 'app-step-1',
    name: '作业前准备',
    hazards: ['动火火花引燃周边可燃物'],
    measures: [
      {
        key: 'app-step-1-m1',
        name: '清理动火点周围 10m 内可燃物',
        signature: null,
      },
      {
        key: 'app-step-1-m2',
        name: '配备灭火器、接火盆与消防水带',
        signature: null,
      },
    ],
    executors: [],
  },
  {
    key: 'app-step-2',
    name: '管线切割与焊接',
    hazards: ['易燃易爆气体泄漏，遇火源爆炸', '高温熔渣飞溅造成灼烫'],
    measures: [
      {
        key: 'app-step-2-m1',
        name: '作业前气体检测合格（可燃气体 ≤ 0.5%LEL）',
        signature: null,
      },
      {
        key: 'app-step-2-m2',
        name: '佩戴安全帽、防护手套与护目镜',
        signature: null,
      },
    ],
    executors: [],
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
): JsaStep => ({
  key,
  name,
  hazards: hazards.map((hazard, index) => ({
    ...hazard,
    measures: measures.filter(
      (_, measureIndex) => measureIndex % hazards.length === index,
    ),
  })),
});

export const JSA_TEMPLATES: JsaTemplate[] = [
  {
    id: 'tpl-1',
    title: '二级动火作业 JSA 模板（罐区管线焊接与配套管廊改造）',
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

export const INITIAL_NEW_APP_STEPS: NewAppStep[] = [
  {
    key: 'new-step-1',
    name: '作业前准备',
    hazards: [
      {
        key: 'new-step-1-h1',
        name: '动火火花引燃周边可燃物',
        measures: [
          {
            key: 'new-step-1-h1-m1',
            name: '清理动火点周围 10m 内可燃物',
            signature: null,
          },
          {
            key: 'new-step-1-h1-m2',
            name: '配备灭火器、接火盆与消防水带',
            signature: null,
          },
        ],
      },
    ],
  },
  {
    key: 'new-step-2',
    name: '管线切割、焊接与探伤作业及周边区域清理',
    hazards: [
      {
        key: 'new-step-2-h1',
        name: '易燃易爆气体泄漏，遇火源爆炸',
        measures: [
          {
            key: 'new-step-2-h1-m1',
            name: '作业前对动火点周围 10m 范围内的地沟、孔洞进行气体检测并持续监测',
            signature: null,
          },
        ],
      },
      {
        key: 'new-step-2-h2',
        name: '高温熔渣飞溅造成灼烫并引燃下方可燃材料形成二次火灾',
        measures: [
          {
            key: 'new-step-2-h2-m1',
            name: '佩戴安全帽、防护手套与护目镜',
            signature: null,
          },
        ],
      },
    ],
  },
];

export const APP_INFO = {
  code: 'JSA-2026-112-001',
  workName: '二级动火作业 · 罐区管线焊接与配套管廊改造及附属设备安装调试',
  area: '液氯罐区 / 管线改造 / 二期扩建区域 / 配套管廊',
  analysisTime: '2026-12-07 14:28',
};
