import { ATTACHMENT_EXTS, SYSTEM_FIELDS } from '../constants';
import type {
  DateTimeStr,
  FieldConfig,
  FieldType,
  ID,
  SystemField,
  SystemFieldKey,
} from '../types';

/** 组件库里的类型名：新字段默认取它作为字段名称（同名时再追加序号）。 */
export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  system: '系统字段',
  text: '单行文本',
  textarea: '多行文本',
  number: '数值录入',
  datetime: '日期时间',
  serialNo: '单据编号',
  select: '选择器',
  categoryTree: '分类树',
  attachment: '附件上传',
  richText: '富文本',
  customTable: '自定义表格',
  map: '地图标点',
};

interface FieldBaseContext {
  id: ID;
  name: string;
  now: DateTimeStr;
}

/** PRD 3.3「字段类型与组件」的通用初值。 */
function fieldBase(ctx: FieldBaseContext) {
  return {
    id: ctx.id,
    name: ctx.name,
    status: 'enabled' as const,
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50 as const,
    tipHtml: '',
    createdAt: ctx.now,
  };
}

/** 自定义字段统一按列绑定，建列前为 pending。 */
function columnBinding() {
  return {
    kind: 'column' as const,
    column: '',
    columnStatus: 'pending' as const,
  };
}

/**
 * 新拖入字段的初值（PRD 3.3「字段类型与组件」表）。
 * 只构造对象，不读 store，也不修改 ctx。
 */
export function createField(
  type: Exclude<FieldType, 'system'>,
  ctx: FieldBaseContext,
): FieldConfig {
  const base = fieldBase(ctx);
  switch (type) {
    case 'text':
      return {
        ...base,
        type: 'text',
        binding: columnBinding(),
        maxLength: 32,
        defaultValue: '',
        unique: false,
      };
    case 'textarea':
      return {
        ...base,
        type: 'textarea',
        binding: columnBinding(),
        maxLength: 512,
        defaultValue: '',
        unique: false,
      };
    case 'number':
      return {
        ...base,
        type: 'number',
        binding: columnBinding(),
        intDigits: 10,
        unit: '',
        allowDecimal: false,
        allowNegative: true,
        defaultValue: null,
      };
    case 'datetime':
      return {
        ...base,
        type: 'datetime',
        binding: columnBinding(),
        format: 'date',
        range: { min: null, max: null },
        rangeMessage: '',
        defaultValue: null,
        valueDefault: { mode: 'manual', nodeId: null },
      };
    case 'serialNo':
      return {
        ...base,
        type: 'serialNo',
        // PRD 3.3：单据编号锁定系统字段「业务编号」，不另建列。
        binding: { kind: 'system', systemKey: 'businessNo' },
        prefix: '',
        suffix: '',
        vars: ['Y', 'M', 'D', 'SEQ'],
        ruleSource: 'createTime',
      };
    case 'select':
      return {
        ...base,
        type: 'select',
        binding: columnBinding(),
        sourceType: null,
        sourceId: null,
        customOptions: [],
        personRange: null,
        deptRange: null,
        selectMode: 'single',
        defaultOptionIds: [],
        conditionalDefaults: [],
        logicRules: [],
        optionRules: [],
        valueDefault: { mode: 'manual', nodeId: null },
      };
    case 'categoryTree':
      return {
        ...base,
        type: 'categoryTree',
        binding: columnBinding(),
        nodes: [],
        defaultOptionIds: [],
        conditionalDefaults: [],
        logicRules: [],
        requiredLockedByCategory: false,
        requiredBeforeLock: false,
      };
    case 'attachment':
      return {
        ...base,
        type: 'attachment',
        binding: columnBinding(),
        maxCount: 10,
        accept: [...ATTACHMENT_EXTS],
        forcePhoto: false,
        displayImages: true,
      };
    case 'richText':
      return {
        ...base,
        type: 'richText',
        binding: columnBinding(),
      };
    case 'customTable':
      return {
        ...base,
        type: 'customTable',
        // 明细独立存储，不落主表列；整行展示。
        binding: { kind: 'none' },
        widthRatio: 100,
        columns: [],
        presetRows: [],
      };
    case 'map':
      return {
        ...base,
        type: 'map',
        binding: columnBinding(),
        widthRatio: 100,
        enablePoint: false,
        enableArea: false,
      };
    default:
      // 联合类型已排除 system；此分支不可达，仅用于穷尽性检查。
      return {
        ...base,
        type: 'richText',
        binding: columnBinding(),
      };
  }
}

/** 系统默认字段：引用原字段，只读绑定，不另建列（PRD 2.6、3.3）。 */
export function createSystemField(
  key: SystemFieldKey,
  ctx: { id: ID; now: DateTimeStr },
): SystemField {
  const meta = SYSTEM_FIELDS.find((item) => item.key === key);
  return {
    ...fieldBase({ id: ctx.id, name: meta?.label ?? key, now: ctx.now }),
    type: 'system',
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
}

/** 默认字段名称：取类型名，草稿中已有同名时依次追加 2、3…（PRD 3.3）。 */
export function defaultFieldName(
  type: FieldType,
  existingNames: string[],
): string {
  const base = FIELD_TYPE_LABELS[type] ?? '字段';
  const taken = new Set(existingNames);
  if (!taken.has(base)) {
    return base;
  }
  let suffix = 2;
  while (taken.has(`${base}${suffix}`)) {
    suffix += 1;
  }
  return `${base}${suffix}`;
}

function random4(): string {
  return String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

/**
 * 字段稳定 ID：`fld-<13 位时间戳>-<4 位随机>`，同一草稿内唯一（不读 store）。
 * 传入现有 ID 时遇到重复会顺延时间戳重试。
 */
export function createFieldId(
  existingIds: Iterable<ID> = [],
  now: number = Date.now(),
): ID {
  const taken = new Set(existingIds);
  for (let offset = 0; offset < 100; offset += 1) {
    const candidate = `fld-${now + offset}-${random4()}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `fld-${now + 100}-${random4()}`;
}

/** 分组 ID：`grp-<13 位时间戳>-<4 位随机>`，同一草稿内唯一。 */
export function createGroupId(
  existingIds: Iterable<ID> = [],
  now: number = Date.now(),
): ID {
  const taken = new Set(existingIds);
  for (let offset = 0; offset < 100; offset += 1) {
    const candidate = `grp-${now + offset}-${random4()}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `grp-${now + 100}-${random4()}`;
}

/** 自定义选项 ID：`co-<13 位时间戳>-<4 位随机>`，同字段内唯一。 */
export function createCustomOptionId(
  existingIds: Iterable<ID> = [],
  now: number = Date.now(),
): ID {
  const taken = new Set(existingIds);
  for (let offset = 0; offset < 100; offset += 1) {
    const candidate = `co-${now + offset}-${random4()}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `co-${now + 100}-${random4()}`;
}
