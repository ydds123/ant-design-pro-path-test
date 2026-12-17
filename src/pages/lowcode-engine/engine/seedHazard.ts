import { ATTACHMENT_EXTS } from './constants';
import { createField, createSystemField } from './rules/fieldFactory';
import type {
  CategoryNode,
  CategoryTreeField,
  ConditionalDefaultRule,
  ConfigSnapshot,
  DemoState,
  FieldConfig,
  FieldType,
  FieldValue,
  ID,
  LedgerFunction,
  LedgerRecord,
  LogicRule,
  OptionRef,
  SelectField,
} from './types';

/** 种子里的「隐患治理」台账标识（FX4）。 */
export const HAZARD_SEED_LEDGER_ID = 'L5';
export const HAZARD_SEED_LEDGER_CODE = 'LDG0005';
export const HAZARD_SEED_LEDGER_NAME = '隐患治理';
export const HAZARD_SEED_WEB_MENU_ID = 'w-hazard-manage';
export const HAZARD_SEED_APP_MENU_ID = 'a-hazard-manage';

const FIELD_CREATED_AT = '2026-12-12 10:00:00';

const F = {
  serialNo: 'fld-l5-hazard-no',
  name: 'fld-l5-name',
  desc: 'fld-l5-desc',
  beforePhoto: 'fld-l5-before-photo',
  area: 'fld-l5-area',
  dept: 'fld-l5-dept',
  deptPerson: 'fld-l5-dept-person',
  handled: 'fld-l5-handled',
  categoryClass: 'fld-l5-category-class',
  createBy: 'fld-l5-create-by',
  createTime: 'fld-l5-create-time',
  measure: 'fld-l5-measure',
  reason: 'fld-l5-reason',
  level: 'fld-l5-level',
  source: 'fld-l5-source',
  type: 'fld-l5-type',
  govern: 'fld-l5-govern',
  opinion: 'fld-l5-opinion',
  confirmer: 'fld-l5-confirmer',
  confirmTime: 'fld-l5-confirm-time',
  deadline: 'fld-l5-deadline',
  rectifier: 'fld-l5-rectifier',
  budget: 'fld-l5-budget',
  finishDate: 'fld-l5-finish-date',
  afterPhoto: 'fld-l5-after-photo',
  status: 'fld-l5-status',
  acceptance: 'fld-l5-acceptance',
  accepter: 'fld-l5-accepter',
  acceptTime: 'fld-l5-accept-time',
} as const;

/** 与 shared/autoSyncHazard.ts 的枚举保持一致（种子需在其同步后的最终状态）。 */
const SOURCE_OPTIONS = [
  '日常排查',
  '综合性排查',
  '专业性排查',
  '季节性排查',
  '重点时段及节假日前排查',
  '事故类比排查',
  '复产复工前排查',
  '外聘专家诊断式排查',
  '管控措施失效',
  '其他',
];

const AREA_OPTIONS = [
  '储罐区',
  '压缩机房',
  '装卸站台',
  '循环水站',
  '中控室',
  '变配电所',
];

const DEPT_OPTIONS = ['设备部', '生产部', '安环部', '动力车间', '信息部'];

const PERSON_OPTIONS = ['张三', '李四', '王五', '赵六', '孙七'];

const HANDLED_OPTIONS = ['是', '否'];

const OPINION_OPTIONS = [
  '隐患属实，立即整改',
  '隐患属实，指定整改责任人和整改期限',
  '隐患不属实，退回',
];

const CATEGORY_OPTIONS = [
  '其他隐患',
  '主要负责人登记隐患',
  '技术负责人登记隐患',
  '操作负责人登记隐患',
];

const MANAGE_TYPE_OPTIONS = ['即查即改', '限期整改'];

const STATE_OPTIONS = ['整改中', '待验收', '已验收'];

const TREE_NODES: Array<{ label: string; children?: string[] }> = [
  {
    label: '安全',
    children: [
      '违章操作',
      '未佩戴劳保用品',
      '动火作业违规',
      '受限空间违规',
      '高处作业防护缺失',
      '安全培训缺失',
    ],
  },
  {
    label: '工艺',
    children: ['工艺参数超限', '操作规程缺失', '联锁投用异常'],
  },
  {
    label: '电气',
    children: ['电气隐患', '线路老化', '防爆失爆', '接地不良'],
  },
  {
    label: '仪表',
    children: ['仪表失灵', '报警器故障', '联锁仪表超期'],
  },
  {
    label: '消防',
    children: ['消防设施缺失', '通道堵塞', '灭火器过期'],
  },
  {
    label: '总图',
    children: ['安全间距不足', '标识缺失'],
  },
  {
    label: '设备',
    children: ['保温缺失', '跑冒滴漏', '设备带病运行', '腐蚀减薄', '密封失效'],
  },
  { label: '其他', children: ['其他隐患'] },
];

/** 200 条演示数据使用 4 组重复的隐患名称，便于验证重复数据清理（每组约 50 条）。 */
export const HAZARD_NAME_GROUPS = [
  '现场安全隐患',
  '设备设施隐患',
  '作业行为隐患',
  '管理缺陷隐患',
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function shiftDate(daysAgo: number): string {
  const date = new Date(Date.UTC(2026, 11, 20));
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function addDays(dateText: string, days: number): string {
  const date = new Date(`${dateText}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function dateValue(
  field: FieldConfig | undefined,
  dateText: string,
  time = '09:30:00',
): string {
  return field?.type === 'datetime' && field.format === 'datetime'
    ? `${dateText} ${time}`
    : dateText;
}

interface SeedOption {
  sourceId: ID;
  id: ID;
  label: string;
}

function selectOptions(field: SelectField, state: DemoState): SeedOption[] {
  if (field.sourceType === 'custom') {
    const sourceId = `custom:${field.id}`;
    return field.customOptions
      .filter((item) => item.enabled)
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((item) => ({ sourceId, id: item.id, label: item.label }));
  }
  if (field.sourceType === 'dict' && field.sourceId) {
    const source = state.platform.optionSources.find(
      (item) => item.id === field.sourceId,
    );
    return (source?.items ?? [])
      .filter((item) => item.enabled && item.selectable)
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((item) => ({
        sourceId: field.sourceId as ID,
        id: item.id,
        label: item.label,
      }));
  }
  return [];
}

function asRef(option: SeedOption | undefined): OptionRef[] {
  return option
    ? [{ sourceId: option.sourceId, id: option.id, label: option.label }]
    : [];
}

function pickOption(
  options: SeedOption[],
  index: number,
): SeedOption | undefined {
  return options.length > 0 ? options[index % options.length] : undefined;
}

function fieldByName(
  snapshot: ConfigSnapshot,
  name: string,
): FieldConfig | undefined {
  return Object.values(snapshot.form.fields).find(
    (field) => field.name === name,
  );
}

function selectFieldByName(
  snapshot: ConfigSnapshot,
  name: string,
): SelectField | undefined {
  const field = fieldByName(snapshot, name);
  return field?.type === 'select' ? field : undefined;
}

/** 在 200 条演示数据里让隐患平均落在各个末级分类上。 */
function categoryLeaves(field: CategoryTreeField): CategoryTreeField['nodes'] {
  const parentIds = new Set(
    field.nodes
      .map((node) => node.parentId)
      .filter((parentId): parentId is ID => parentId !== null),
  );
  const leaves = field.nodes.filter((node) => !parentIds.has(node.id));
  return leaves.length > 0 ? leaves : field.nodes;
}

export interface BuildHazardDemoRecordsParams {
  state: DemoState;
  ledger: LedgerFunction;
  snapshot: ConfigSnapshot;
  /** 生成的第一条记录的序号（与既有记录数衔接；reset 时为 0） */
  startIndex: number;
  /** 本次生成的条数 */
  count: number;
  /** 起始的记录 ID 序列值（sequences.recordId） */
  startSequence: number;
}

export interface BuildHazardDemoRecordsResult {
  records: LedgerRecord[];
  nextSequence: number;
}

/**
 * 隐患治理演示记录的纯生成函数：不读 store、不依赖当前时间或随机数。
 * 种子与运行端补齐共用同一份生成逻辑，保证同参数下生成结果完全一致。
 */
export function buildHazardDemoRecords(
  params: BuildHazardDemoRecordsParams,
): BuildHazardDemoRecordsResult | null {
  const { state, ledger, snapshot, startIndex, count, startSequence } = params;
  const nameField = fieldByName(snapshot, '隐患名称');
  const descField = fieldByName(snapshot, '隐患描述');
  const levelField = selectFieldByName(snapshot, '隐患等级');
  const sourceField = selectFieldByName(snapshot, '隐患来源');
  const governField = selectFieldByName(snapshot, '治理类型');
  const categoryField = fieldByName(snapshot, '隐患类型');
  const deadlineField = fieldByName(snapshot, '隐患治理期限');
  const rectifierField = selectFieldByName(snapshot, '整改责任人');
  const categoryClassField = selectFieldByName(snapshot, '隐患类别');
  const statusField = selectFieldByName(snapshot, '隐患状态');
  if (
    nameField?.type !== 'text' ||
    descField?.type !== 'textarea' ||
    !levelField ||
    !sourceField ||
    !governField ||
    !categoryField ||
    categoryField.type !== 'categoryTree' ||
    !rectifierField ||
    !categoryClassField ||
    !statusField
  ) {
    return null;
  }
  const leaves = categoryLeaves(categoryField);
  if (leaves.length === 0) {
    return null;
  }

  const selectOptionsByName = (name: string) => {
    const field = selectFieldByName(snapshot, name);
    return field ? selectOptions(field, state) : [];
  };

  const options = {
    level: selectOptions(levelField, state),
    source: selectOptions(sourceField, state),
    govern: selectOptions(governField, state),
    area: selectOptionsByName('隐患区域（隐患位置）'),
    dept: selectOptionsByName('责任部门'),
    deptPerson: selectOptionsByName('部门责任人'),
    handled: selectOptionsByName('现场是否处理'),
    opinion: selectOptionsByName('属地意见'),
    confirmer: selectOptionsByName('确认人员'),
    rectifier: selectOptions(rectifierField, state),
    categoryClass: selectOptions(categoryClassField, state),
    status: selectOptions(statusField, state),
    accepter: selectOptionsByName('验收人姓名'),
  };

  const users =
    state.platform.users.filter((user) => user.id !== 'u-zhaoliu').length > 0
      ? state.platform.users.filter((user) => user.id !== 'u-zhaoliu')
      : state.platform.users;
  const fallbackUser = users[0];
  if (!fallbackUser) {
    return null;
  }

  let nextId = startSequence;
  const newRecords: LedgerRecord[] = [];

  for (let offset = 0; offset < count; offset += 1) {
    const index = startIndex + offset;
    const sequenceNo = index + 1;
    const leaf = leaves[index % leaves.length];
    const createDate = shiftDate(120 - (index % 120));
    const updateDate = shiftDate(
      Math.max(0, 120 - (index % 120) - (1 + (index % 5))),
    );
    const deadlineDate = addDays(createDate, 7 + (index % 15));
    const level =
      index % 7 === 0
        ? (options.level.find((item) => item.label === '重大隐患') ??
          pickOption(options.level, index))
        : (options.level.find((item) => item.label === '一般隐患') ??
          pickOption(options.level, index));
    const statusLabel =
      index % 3 === 0 ? '整改中' : index % 3 === 1 ? '待验收' : '已验收';
    const status =
      options.status.find((item) => item.label === statusLabel) ??
      pickOption(options.status, index);
    const opinionLabel =
      index % 11 === 0
        ? '隐患不属实，退回'
        : index % 2 === 0
          ? '隐患属实，立即整改'
          : '隐患属实，指定整改责任人和整改期限';
    const opinion =
      options.opinion.find((item) => item.label === opinionLabel) ??
      pickOption(options.opinion, 0);
    const area = pickOption(options.area, index);
    const dept = pickOption(options.dept, index);
    const rectifier = pickOption(options.rectifier, index);
    const creator = users[index % users.length] ?? fallbackUser;
    const createTime = `${createDate} ${pad2(8 + (index % 10))}:${pad2((index * 7) % 60)}:00`;
    const updateTime = `${updateDate} ${pad2(9 + (index % 8))}:${pad2((index * 11) % 60)}:00`;

    const values: Record<ID, FieldValue> = {
      [nameField.id]:
        HAZARD_NAME_GROUPS[sequenceNo % HAZARD_NAME_GROUPS.length],
      [descField.id]: `${area ? `${area.label}` : '现场'}${leaf.label}，已登记并安排整改。`,
      [levelField.id]: asRef(level),
      [sourceField.id]: asRef(pickOption(options.source, index)),
      [governField.id]: asRef(pickOption(options.govern, index)),
      [rectifierField.id]: asRef(rectifier),
      [categoryClassField.id]: asRef(pickOption(options.categoryClass, index)),
      [statusField.id]: asRef(status),
      [categoryField.id]: [
        {
          sourceId: categoryField.id,
          id: leaf.id,
          label: leaf.label,
        },
      ],
    };

    const areaField = fieldByName(snapshot, '隐患区域（隐患位置）');
    if (areaField) {
      values[areaField.id] = asRef(area);
    }
    const deptField = fieldByName(snapshot, '责任部门');
    if (deptField) {
      values[deptField.id] = asRef(dept);
    }
    const deptPersonField = fieldByName(snapshot, '部门责任人');
    if (deptPersonField) {
      values[deptPersonField.id] = asRef(pickOption(options.deptPerson, index));
    }
    const handledField = fieldByName(snapshot, '现场是否处理');
    if (handledField) {
      values[handledField.id] = asRef(pickOption(options.handled, index));
    }
    const controlField = fieldByName(snapshot, '控制措施');
    if (controlField) {
      values[controlField.id] =
        '立即停止作业并落实隔离、监护措施，限期完成整改。';
    }
    const reasonField = fieldByName(snapshot, '原因分析');
    if (reasonField) {
      values[reasonField.id] =
        '现场排查发现，存在人员意识不足与检查频次不足问题。';
    }
    const opinionField = fieldByName(snapshot, '属地意见');
    if (opinionField) {
      values[opinionField.id] = asRef(opinion);
    }
    const isReturned = opinion?.label === '隐患不属实，退回';
    const confirmerField = fieldByName(snapshot, '确认人员');
    const confirmTimeField = fieldByName(snapshot, '确认时间');
    if (!isReturned && confirmerField) {
      values[confirmerField.id] = asRef(pickOption(options.confirmer, index));
    }
    if (!isReturned && confirmTimeField) {
      values[confirmTimeField.id] = dateValue(
        confirmTimeField,
        addDays(createDate, 1),
        `${pad2(9 + (index % 8))}:${pad2((index * 13) % 60)}:00`,
      );
    }
    if (deadlineField) {
      values[deadlineField.id] = dateValue(deadlineField, deadlineDate);
    }
    const budgetField = fieldByName(snapshot, '整改资金');
    if (budgetField) {
      values[budgetField.id] = 500 + (index % 20) * 100;
    }
    const finishField = fieldByName(snapshot, '整改完成日期');
    if (statusLabel !== '整改中' && finishField) {
      values[finishField.id] = dateValue(
        finishField,
        addDays(createDate, 3 + (index % 5)),
      );
    }
    const acceptanceField = fieldByName(snapshot, '验收情况');
    const accepterField = fieldByName(snapshot, '验收人姓名');
    const acceptTimeField = fieldByName(snapshot, '验收时间');
    if (statusLabel === '已验收') {
      if (acceptanceField) {
        values[acceptanceField.id] = '现场复查完成，隐患已整改并验收合格。';
      }
      if (accepterField) {
        values[accepterField.id] = asRef(pickOption(options.accepter, index));
      }
      if (acceptTimeField) {
        values[acceptTimeField.id] = dateValue(
          acceptTimeField,
          addDays(createDate, 5 + (index % 5)),
        );
      }
    }

    nextId += 1;
    newRecords.push({
      id: String(nextId),
      ledgerId: ledger.id,
      values,
      sys: {
        createDeptId: creator.deptId,
        createBy: creator.id,
        updateDeptId: creator.deptId,
        updateBy: creator.id,
        createTime,
        updateTime,
        businessNo: null,
        version: ledger.currentVersion,
        status: null,
        taskNodeName: null,
        taskAssignee: null,
        workflowInstanceId: null,
      },
      deleted: false,
      rev: 1,
    });
  }
  return { records: newRecords, nextSequence: nextId };
}

let columnSeq = 0;

/** 生成合法的自定义字段列名：`f_<6 位十六进制>_<13 位毫秒时间戳>`。 */
function nextColumn(): string {
  columnSeq += 1;
  return `f_${columnSeq.toString(16).padStart(6, '0')}_${1768000000000 + columnSeq * 60000}`;
}

function columnField(
  type: Exclude<FieldType, 'system'>,
  id: ID,
  name: string,
): FieldConfig {
  const field = createField(type, { id, name, now: FIELD_CREATED_AT });
  field.binding = {
    kind: 'column',
    column: nextColumn(),
    columnStatus: 'ready',
  };
  return field;
}

function configureSelect(
  field: FieldConfig,
  labels: string[],
  required = false,
): SelectField {
  const select = field as SelectField;
  select.sourceType = 'custom';
  select.sourceId = null;
  select.selectMode = 'single';
  select.customOptions = labels.map((label, index) => ({
    id: `co-${select.id}-${index + 1}`,
    label,
    order: (index + 1) * 10,
    enabled: true,
  }));
  select.personRange = null;
  select.deptRange = null;
  select.defaultOptionIds = [];
  select.conditionalDefaults = [];
  select.logicRules = [];
  select.required = required;
  return select;
}

function buildCategoryTree(fieldId: ID): CategoryTreeField {
  const field = columnField(
    'categoryTree',
    fieldId,
    '隐患类型',
  ) as CategoryTreeField;
  const nodes: CategoryNode[] = [];
  let order = 0;
  const addNode = (label: string, parentId: ID | null) => {
    const id = `cat-${fieldId}-${nodes.length + 1}`;
    order += 10;
    nodes.push({ id, label, parentId, order });
    return id;
  };
  for (const root of TREE_NODES) {
    const parentId = addNode(root.label, null);
    for (const child of root.children ?? []) {
      addNode(child, parentId);
    }
  }
  field.nodes = nodes;
  field.required = true;
  field.requiredLockedByCategory = true;
  field.requiredBeforeLock = true;
  field.defaultOptionIds = [];
  field.conditionalDefaults = [];
  field.logicRules = [];
  return field;
}

function buildOpinionField(): SelectField {
  const field = configureSelect(
    columnField('select', F.opinion, '属地意见'),
    OPINION_OPTIONS,
  );
  const optionId = (label: string) =>
    field.customOptions.find((option) => option.label === label)?.id;
  const immediate = optionId('隐患属实，立即整改');
  const specified = optionId('隐患属实，指定整改责任人和整改期限');
  const notHazard = optionId('隐患不属实，退回');

  const targetIds = [
    F.rectifier,
    F.deadline,
    F.budget,
    F.finishDate,
    F.afterPhoto,
    F.acceptance,
    F.accepter,
    F.acceptTime,
  ];
  const showRules: LogicRule[] = [];
  if (specified) {
    showRules.push({
      id: `lr-${field.id}-specified`,
      triggerOptionIds: [specified],
      targetFieldIds: targetIds,
    });
  }
  if (immediate) {
    showRules.push({
      id: `lr-${field.id}-immediate`,
      triggerOptionIds: [immediate],
      targetFieldIds: targetIds,
    });
  }
  field.logicRules = showRules;

  const conditionalRules: ConditionalDefaultRule[] = [];
  const pushConditional = (
    triggerOptionId: ID | undefined,
    assignments: ConditionalDefaultRule['assignments'],
  ) => {
    if (triggerOptionId && assignments.length > 0) {
      conditionalRules.push({
        id: `cdr-${field.id}-${conditionalRules.length + 1}`,
        triggerOptionId,
        assignments,
      });
    }
  };
  if (immediate) {
    pushConditional(immediate, [
      {
        targetFieldId: F.confirmTime,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
      {
        targetFieldId: F.deadline,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
      {
        targetFieldId: F.finishDate,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
      {
        targetFieldId: F.acceptTime,
        source: {
          kind: 'field',
          ref: { kind: 'field', fieldId: F.confirmTime },
        },
      },
    ]);
  }
  if (specified) {
    pushConditional(specified, [
      {
        targetFieldId: F.confirmTime,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
    ]);
  }
  if (notHazard) {
    pushConditional(notHazard, [
      {
        targetFieldId: F.confirmTime,
        source: { kind: 'field', ref: { kind: 'system', key: 'createTime' } },
      },
    ]);
  }
  field.conditionalDefaults = conditionalRules;
  return field;
}

/**
 * 「隐患治理」台账的配置快照：与 shared/autoSyncHazard.ts 同步后的最终状态一致。
 * 只构造配置对象，不读 store，不依赖当前时间。
 */
export function buildHazardSeedSnapshot(): ConfigSnapshot {
  columnSeq = 0;

  const serialNo = columnField('serialNo', F.serialNo, '隐患治理单号');
  serialNo.binding = { kind: 'system', systemKey: 'businessNo' };
  serialNo.widthRatio = 100;

  const nameField = columnField('text', F.name, '隐患名称');
  if (nameField.type === 'text') {
    nameField.maxLength = 100;
    nameField.required = true;
  }
  const descField = columnField('textarea', F.desc, '隐患描述');
  if (descField.type === 'textarea') {
    descField.maxLength = 1000;
    descField.required = true;
  }
  const beforePhoto = columnField('attachment', F.beforePhoto, '整改前照片');
  if (beforePhoto.type === 'attachment') {
    beforePhoto.maxCount = 10;
    beforePhoto.accept = [...ATTACHMENT_EXTS];
    beforePhoto.forcePhoto = false;
  }
  const areaField = configureSelect(
    columnField('select', F.area, '隐患区域（隐患位置）'),
    AREA_OPTIONS,
  );
  const deptField = configureSelect(
    columnField('select', F.dept, '责任部门'),
    DEPT_OPTIONS,
  );
  const deptPersonField = configureSelect(
    columnField('select', F.deptPerson, '部门责任人'),
    PERSON_OPTIONS,
  );
  const handledField = configureSelect(
    columnField('select', F.handled, '现场是否处理'),
    HANDLED_OPTIONS,
  );
  const categoryClassField = configureSelect(
    columnField('select', F.categoryClass, '隐患类别'),
    CATEGORY_OPTIONS,
    true,
  );
  categoryClassField.defaultOptionIds = [
    categoryClassField.customOptions[0]?.id,
  ].filter((id): id is string => Boolean(id));

  const createBy = createSystemField('createBy', {
    id: F.createBy,
    now: FIELD_CREATED_AT,
  });
  createBy.name = '登记人';
  const createTime = createSystemField('createTime', {
    id: F.createTime,
    now: FIELD_CREATED_AT,
  });
  createTime.name = '登记时间';

  const measureField = columnField('textarea', F.measure, '控制措施');
  if (measureField.type === 'textarea') {
    measureField.maxLength = 1000;
  }
  const reasonField = columnField('textarea', F.reason, '原因分析');
  if (reasonField.type === 'textarea') {
    reasonField.maxLength = 1000;
  }
  const levelField = configureSelect(
    columnField('select', F.level, '隐患等级'),
    ['一般隐患', '重大隐患'],
    true,
  );
  const sourceField = configureSelect(
    columnField('select', F.source, '隐患来源'),
    SOURCE_OPTIONS,
    true,
  );
  const typeField = buildCategoryTree(F.type);
  const governField = configureSelect(
    columnField('select', F.govern, '治理类型'),
    MANAGE_TYPE_OPTIONS,
    true,
  );
  const opinionField = buildOpinionField();
  const confirmerField = configureSelect(
    columnField('select', F.confirmer, '确认人员'),
    PERSON_OPTIONS,
  );
  const confirmTimeField = columnField('datetime', F.confirmTime, '确认时间');

  const deadlineField = columnField('datetime', F.deadline, '隐患治理期限');
  if (deadlineField.type === 'datetime') {
    deadlineField.format = 'datetime';
    deadlineField.required = true;
  }
  const rectifierField = configureSelect(
    columnField('select', F.rectifier, '整改责任人'),
    PERSON_OPTIONS,
    true,
  );
  const budgetField = columnField('number', F.budget, '整改资金');
  if (budgetField.type === 'number') {
    budgetField.unit = '万元';
    budgetField.allowDecimal = true;
  }
  const finishDateField = columnField('datetime', F.finishDate, '整改完成日期');
  const afterPhoto = columnField('attachment', F.afterPhoto, '整改后照片');
  if (afterPhoto.type === 'attachment') {
    afterPhoto.maxCount = 10;
    afterPhoto.accept = [...ATTACHMENT_EXTS];
    afterPhoto.forcePhoto = false;
  }

  const statusField = configureSelect(
    columnField('select', F.status, '隐患状态'),
    STATE_OPTIONS,
    true,
  );
  statusField.defaultOptionIds = [
    statusField.customOptions.find((item) => item.label === '整改中')?.id,
  ].filter((id): id is string => Boolean(id));
  const acceptanceField = columnField('textarea', F.acceptance, '验收情况');
  if (acceptanceField.type === 'textarea') {
    acceptanceField.maxLength = 1000;
  }
  const accepterField = configureSelect(
    columnField('select', F.accepter, '验收人姓名'),
    PERSON_OPTIONS,
  );
  const acceptTimeField = columnField('datetime', F.acceptTime, '验收时间');
  if (acceptTimeField.type === 'datetime') {
    acceptTimeField.format = 'datetime';
  }

  const fields: Record<ID, FieldConfig> = {
    [F.serialNo]: serialNo,
    [F.name]: nameField,
    [F.desc]: descField,
    [F.beforePhoto]: beforePhoto,
    [F.area]: areaField,
    [F.dept]: deptField,
    [F.deptPerson]: deptPersonField,
    [F.handled]: handledField,
    [F.categoryClass]: categoryClassField,
    [F.createBy]: createBy,
    [F.createTime]: createTime,
    [F.measure]: measureField,
    [F.reason]: reasonField,
    [F.level]: levelField,
    [F.source]: sourceField,
    [F.type]: typeField,
    [F.govern]: governField,
    [F.opinion]: opinionField,
    [F.confirmer]: confirmerField,
    [F.confirmTime]: confirmTimeField,
    [F.deadline]: deadlineField,
    [F.rectifier]: rectifierField,
    [F.budget]: budgetField,
    [F.finishDate]: finishDateField,
    [F.afterPhoto]: afterPhoto,
    [F.status]: statusField,
    [F.acceptance]: acceptanceField,
    [F.accepter]: accepterField,
    [F.acceptTime]: acceptTimeField,
  };

  return {
    menu: {
      name: HAZARD_SEED_LEDGER_NAME,
      status: 'normal',
      supportApp: true,
      webParentId: 'w-hazard',
      appParentId: 'a-hazard',
      webIcon: 'AlertOutlined',
      appIcon: 'AlertOutlined',
      involveApproval: false,
    },
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-l5-register',
          name: '隐患登记',
          fieldIds: [
            F.serialNo,
            F.name,
            F.desc,
            F.beforePhoto,
            F.area,
            F.dept,
            F.deptPerson,
            F.handled,
            F.categoryClass,
            F.createBy,
            F.createTime,
          ],
        },
        {
          kind: 'group',
          id: 'grp-l5-confirm',
          name: '属地确认',
          fieldIds: [
            F.measure,
            F.reason,
            F.level,
            F.source,
            F.type,
            F.govern,
            F.opinion,
            F.confirmer,
            F.confirmTime,
          ],
        },
        {
          kind: 'group',
          id: 'grp-l5-result',
          name: '整改结果',
          fieldIds: [
            F.deadline,
            F.rectifier,
            F.budget,
            F.finishDate,
            F.afterPhoto,
          ],
        },
        {
          kind: 'group',
          id: 'grp-l5-accept',
          name: '整改验收',
          fieldIds: [F.status, F.acceptance, F.accepter, F.acceptTime],
        },
      ],
      fields,
    },
    list: {
      columns: [
        {
          ref: { kind: 'field', fieldId: F.name },
          width: 200,
          appStyle: 'title',
        },
        {
          ref: { kind: 'field', fieldId: F.type },
          width: 160,
          appStyle: 'subtitle',
        },
        {
          ref: { kind: 'field', fieldId: F.level },
          width: 120,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'field', fieldId: F.status },
          width: 120,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'field', fieldId: F.dept },
          width: 140,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'field', fieldId: F.deadline },
          width: 180,
          appStyle: 'hidden',
        },
        {
          ref: { kind: 'system', key: 'updateTime' },
          width: 180,
          appStyle: 'hidden',
        },
      ],
      filters: [
        { kind: 'field', fieldId: F.name },
        { kind: 'field', fieldId: F.type },
        { kind: 'field', fieldId: F.level },
        { kind: 'field', fieldId: F.status },
        { kind: 'field', fieldId: F.dept },
      ],
      pageSize: 50,
      fixFirstColumn: true,
      defaultSort: {
        ref: { kind: 'system', key: 'updateTime' },
        order: 'desc',
      },
      toolbarOps: [
        { key: 'add', enabled: true },
        { key: 'batchEdit', enabled: true },
      ],
      rowOps: [
        { key: 'view', enabled: true },
        { key: 'edit', enabled: true },
        { key: 'delete', enabled: true },
      ],
      batchWhitelist: { web: [], app: [] },
      category: {
        source: 'custom',
        fieldId: F.type,
        structure: 'tree',
        maxDepth: 4,
        duplicateRule: 'forbidSameLevel',
        countScope: 'selfAndChildren',
        showTree: true,
        showCount: true,
      },
    },
    workflow: {
      statusSourceId: 'os-wf-status',
      actionStatus: {
        back: 'oi-wf-rejected',
        withdraw: 'oi-wf-withdrawn',
        terminate: 'oi-wf-terminated',
      },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    },
  };
}
