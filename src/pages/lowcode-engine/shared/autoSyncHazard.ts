import { applyCategoryConfig } from '../engine/rules/category';
import {
  createField,
  createFieldId,
  createSystemField,
} from '../engine/rules/fieldFactory';
import {
  HAZARD_REGISTER_GROUP,
  REGIST_TIME_FIELD_NAME,
  REGISTRANT_FIELD_NAME,
  SYSTEM_REGIST_TIME_NAME,
  SYSTEM_REGISTRANT_NAME,
  syncHazardRegister,
} from '../engine/rules/hazardRegister';
import { ledgerService } from '../engine/service';
import { seedHazardDemoRecords } from '../engine/service/hazardSeed';
import { nowStr } from '../engine/time';
import type {
  CategoryNode,
  CategoryTreeField,
  ConditionalDefaultRule,
  ConfigSnapshot,
  FieldConfig,
  ID,
  LogicRule,
  SelectField,
  SystemField,
} from '../engine/types';

const MARKER_PREFIX = 'lowcode:auto-sync:hazard:v16:';
const DEMO_RECORD_COUNT = 200;

/** 按《危险化学品企业双重预防机制数字化建设数据交换规范》表 6 对齐的枚举。 */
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

const MANAGE_TYPE_OPTIONS = ['即查即改', '限期整改'];

const CATEGORY_OPTIONS = [
  '其他隐患',
  '主要负责人登记隐患',
  '技术负责人登记隐患',
  '操作负责人登记隐患',
];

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

function markerKey(ledgerId: ID): string {
  return `${MARKER_PREFIX}${ledgerId}`;
}

function alreadySynced(ledgerId: ID): boolean {
  try {
    return window.localStorage.getItem(markerKey(ledgerId)) === '1';
  } catch {
    return false;
  }
}

function markSynced(ledgerId: ID): void {
  try {
    window.localStorage.setItem(markerKey(ledgerId), '1');
  } catch {
    // 隐私模式下写不了标记时忽略，下次仍按配置差异判断。
  }
}

let inFlight: Promise<void> | null = null;

export async function autoSyncHazard(): Promise<void> {
  if (!inFlight) {
    inFlight = runAutoSync();
  }
  return inFlight;
}

async function runAutoSync(): Promise<void> {
  const rows = await ledgerService.listConsoleTree({});
  const targets: Array<{ id: ID; version: number }> = [];
  const walk = (list: typeof rows) => {
    for (const row of list) {
      if (row.name === '隐患治理' && row.ledgerId) {
        targets.push({
          id: row.ledgerId,
          version: row.currentVersionLabel.startsWith('V')
            ? Number(row.currentVersionLabel.slice(1)) || 0
            : 0,
        });
      }
      if (row.children) {
        walk(row.children);
      }
    }
  };
  walk(rows);

  for (const target of targets) {
    const { id: ledgerId } = target;
    if (alreadySynced(ledgerId)) {
      // 旧版本可能已写入同步标记但还没生成演示数据；每次载入轻量补足到 200 条（已足量时为空操作）。
      try {
        seedHazardDemoRecords(ledgerId, DEMO_RECORD_COUNT);
      } catch (error) {
        console.warn('隐患治理演示数据补齐失败', ledgerId, error);
      }
      continue;
    }
    try {
      const data = await ledgerService.openWorkbench({
        mode: 'edit',
        ledgerId,
      });
      const snapshot: ConfigSnapshot = data.snapshot;
      const fields = snapshot.form.fields;
      const findByName = (name: string) =>
        Object.values(fields).find((field) => field.name === name);
      const findGroup = (name: string) =>
        snapshot.form.canvas.find(
          (node) => node.kind === 'group' && node.name === name,
        );
      const findSystem = (key: SystemField['systemKey']) =>
        Object.values(fields).find(
          (field): field is SystemField =>
            field.type === 'system' && field.systemKey === key,
        );

      const register = findGroup(HAZARD_REGISTER_GROUP);
      const confirmGroup = findGroup('属地确认');
      const resultGroup = findGroup('整改结果');
      const acceptGroup = findGroup('整改验收');
      if (
        !register ||
        register.kind !== 'group' ||
        !confirmGroup ||
        confirmGroup.kind !== 'group' ||
        !resultGroup ||
        resultGroup.kind !== 'group' ||
        !acceptGroup ||
        acceptGroup.kind !== 'group'
      ) {
        console.warn('隐患治理台账分组结构不匹配，跳过自动同步', ledgerId);
        continue;
      }

      const nameCheck = findByName('隐患名称');
      const opinionCheck = findByName('属地意见');
      const typeCheck = findByName('隐患类型');
      const existingCreateBy = findSystem('createBy');
      const existingCreateTime = findSystem('createTime');
      const categoryReady =
        snapshot.list.category?.source === 'selector' ||
        (snapshot.list.category?.source === 'custom' &&
          typeCheck?.type === 'categoryTree' &&
          typeCheck.requiredLockedByCategory);
      const ready =
        Boolean(findByName('隐患治理单号')) &&
        !Object.values(fields).some(
          (field) =>
            field.type === 'select' && field.name === REGISTRANT_FIELD_NAME,
        ) &&
        !Object.values(fields).some(
          (field) =>
            field.type === 'datetime' && field.name === REGIST_TIME_FIELD_NAME,
        ) &&
        existingCreateBy?.name === SYSTEM_REGISTRANT_NAME &&
        existingCreateTime?.name === SYSTEM_REGIST_TIME_NAME &&
        Boolean(
          existingCreateBy && register.fieldIds.includes(existingCreateBy.id),
        ) &&
        Boolean(
          existingCreateTime &&
            register.fieldIds.includes(existingCreateTime.id),
        ) &&
        Boolean(findByName('隐患状态')) &&
        nameCheck?.type === 'text' &&
        nameCheck.required &&
        nameCheck.maxLength === 100 &&
        opinionCheck?.type === 'select' &&
        (opinionCheck.logicRules?.length ?? 0) > 0 &&
        opinionCheck.conditionalDefaults.length > 0 &&
        categoryReady &&
        typeCheck?.type === 'categoryTree' &&
        typeCheck.nodes.some((node) => node.label === '受限空间违规');
      if (ready) {
        seedHazardDemoRecords(ledgerId, DEMO_RECORD_COUNT, { reset: true });
        markSynced(ledgerId);
        continue;
      }

      const now = nowStr();
      let seq = Date.now();
      const nextId = () => createFieldId(Object.keys(fields), seq++);
      let changed = false;

      const ensureField = (
        name: string,
        type: Exclude<FieldConfig['type'], 'system'>,
        group: { fieldIds: ID[] },
        at?: number,
      ): FieldConfig => {
        const existing = findByName(name);
        if (existing?.type === type) {
          return existing;
        }
        if (existing) {
          delete fields[existing.id];
          group.fieldIds = group.fieldIds.filter(
            (fieldId) => fieldId !== existing.id,
          );
          changed = true;
        }
        const field = createField(type, { id: nextId(), name, now });
        fields[field.id] = field;
        const index = at === undefined ? group.fieldIds.length : at;
        group.fieldIds.splice(index, 0, field.id);
        changed = true;
        return field;
      };

      const optionValues = (field: SelectField, labels: string[]) => {
        const previous = new Map(
          field.customOptions.map((option) => [option.label, option]),
        );
        field.sourceType = 'custom';
        field.selectMode = 'single';
        field.customOptions = labels.map((label, index) => ({
          id: previous.get(label)?.id ?? `co-${field.id}-${index + 1}`,
          label,
          order: (index + 1) * 10,
          enabled: true,
        }));
      };

      // ---------- 隐患登记 ----------
      const nameField = ensureField('隐患名称', 'text', register, 1);
      if (nameField.type === 'text') {
        nameField.maxLength = 100;
        nameField.required = true;
      }
      const descField = ensureField('隐患描述', 'textarea', register);
      if (descField.type === 'textarea') {
        descField.maxLength = 1000;
        descField.required = true;
      }
      ensureField('整改前照片', 'attachment', register);
      ensureField('隐患区域（隐患位置）', 'select', register);
      ensureField('责任部门', 'select', register);
      ensureField('部门责任人', 'select', register);
      ensureField('现场是否处理', 'select', register);

      const siteIndex = register.fieldIds.indexOf(
        findByName('现场是否处理')?.id ?? '',
      );
      const categoryField = ensureField(
        '隐患类别',
        'select',
        register,
        siteIndex >= 0 ? siteIndex + 1 : undefined,
      ) as SelectField;
      optionValues(categoryField, CATEGORY_OPTIONS);
      categoryField.required = true;
      categoryField.defaultOptionIds = [
        categoryField.customOptions.find((item) => item.label === '其他隐患')
          ?.id ?? categoryField.customOptions[0]?.id,
      ].filter((id): id is string => Boolean(id));
      changed = true;

      const ensureSystem = (
        key: 'createBy' | 'createTime',
        name: string,
      ): SystemField => {
        const existing = findSystem(key);
        if (existing) {
          return existing;
        }
        const field = createSystemField(key, { id: nextId(), now });
        field.name = name;
        fields[field.id] = field;
        register.fieldIds.push(field.id);
        changed = true;
        return field;
      };
      const createBySystem = ensureSystem('createBy', SYSTEM_REGISTRANT_NAME);
      const createTimeSystem = ensureSystem(
        'createTime',
        SYSTEM_REGIST_TIME_NAME,
      );
      if (
        syncHazardRegister(snapshot, {
          createBy: createBySystem,
          createTime: createTimeSystem,
        })
      ) {
        changed = true;
      }

      // ---------- 属地确认 ----------
      const measures = ensureField('控制措施', 'textarea', confirmGroup);
      if (measures.type === 'textarea') {
        measures.maxLength = 1000;
      }
      const reason = ensureField('原因分析', 'textarea', confirmGroup);
      if (reason.type === 'textarea') {
        reason.maxLength = 1000;
      }
      const level = ensureField(
        '隐患等级',
        'select',
        confirmGroup,
      ) as SelectField;
      optionValues(level, ['一般隐患', '重大隐患']);
      level.required = true;
      const source = ensureField(
        '隐患来源',
        'select',
        confirmGroup,
      ) as SelectField;
      optionValues(source, SOURCE_OPTIONS);
      source.required = true;
      const typeField = ensureField(
        '隐患类型',
        'categoryTree',
        confirmGroup,
      ) as CategoryTreeField;
      typeField.required = true;
      const treeNodes: CategoryNode[] = [];
      let order = 0;
      const addNode = (label: string, parentId: ID | null) => {
        const id = `cat-${typeField.id}-${treeNodes.length + 1}`;
        order += 10;
        treeNodes.push({ id, label, parentId, order });
        return id;
      };
      for (const root of TREE_NODES) {
        const parentId = addNode(root.label, null);
        for (const child of root.children ?? []) {
          addNode(child, parentId);
        }
      }
      typeField.nodes = treeNodes;
      typeField.defaultOptionIds = [];
      typeField.logicRules = [];
      const manageType = ensureField(
        '治理类型',
        'select',
        confirmGroup,
      ) as SelectField;
      optionValues(manageType, MANAGE_TYPE_OPTIONS);
      manageType.required = true;
      ensureField('属地意见', 'select', confirmGroup);
      ensureField('确认人员', 'select', confirmGroup);
      ensureField('确认时间', 'datetime', confirmGroup);

      // ---------- 整改结果 ----------
      const deadline = ensureField('隐患治理期限', 'datetime', resultGroup);
      if (deadline.type === 'datetime') {
        deadline.format = 'datetime';
        deadline.required = true;
      }
      const liable = ensureField('整改责任人', 'select', resultGroup);
      liable.required = true;
      const cost = ensureField('整改资金', 'number', resultGroup);
      if (cost.type === 'number') {
        cost.unit = '万元';
        cost.allowDecimal = true;
      }
      ensureField('整改完成日期', 'datetime', resultGroup);
      ensureField('整改后照片', 'attachment', resultGroup);

      // ---------- 整改验收 ----------
      const state = ensureField(
        '隐患状态',
        'select',
        acceptGroup,
        0,
      ) as SelectField;
      optionValues(state, STATE_OPTIONS);
      state.required = true;
      state.defaultOptionIds = [
        state.customOptions.find((item) => item.label === '整改中')?.id,
      ].filter((id): id is string => Boolean(id));
      const comment = ensureField('验收情况', 'textarea', acceptGroup);
      if (comment.type === 'textarea') {
        comment.maxLength = 1000;
      }
      const acceptor = ensureField(
        '验收人姓名',
        'select',
        acceptGroup,
      ) as SelectField;
      acceptor.required = false;
      const acceptTime = findByName('验收人时间');
      if (acceptTime) {
        acceptTime.name = '验收时间';
        if (acceptTime.type === 'datetime') {
          acceptTime.format = 'datetime';
          acceptTime.required = false;
        }
        changed = true;
      }

      // ---------- 属地意见：逻辑表单 + 条件默认 ----------
      const opinion = findByName('属地意见');
      if (opinion?.type === 'select') {
        const optionId = (label: string) =>
          opinion.customOptions.find((option) => option.label === label)?.id;
        const notHazard = optionId('隐患不属实，退回');
        const specified = optionId('隐患属实，指定整改责任人和整改期限');
        const immediate = optionId('隐患属实，立即整改');
        const targetIds = [
          '整改责任人',
          '隐患治理期限',
          '整改资金',
          '整改完成日期',
          '整改后照片',
          '验收情况',
          '验收人姓名',
          '验收时间',
        ]
          .map((name) => findByName(name)?.id)
          .filter((id): id is ID => Boolean(id));
        const showRules: LogicRule[] = [];
        if (specified) {
          showRules.push({
            id: `lr-${opinion.id}-specified`,
            triggerOptionIds: [specified],
            targetFieldIds: targetIds,
          });
        }
        if (immediate) {
          showRules.push({
            id: `lr-${opinion.id}-immediate`,
            triggerOptionIds: [immediate],
            targetFieldIds: targetIds,
          });
        }
        opinion.logicRules = showRules;

        const createTimeId = createTimeSystem.id;
        const confirmTimeId = findByName('确认时间')?.id;
        const deadlineId = findByName('隐患治理期限')?.id;
        const finishId = findByName('整改完成日期')?.id;
        const acceptTimeId = findByName('验收时间')?.id;
        const conditionalRules: ConditionalDefaultRule[] = [];
        const pushConditional = (
          triggerOptionId: ID | undefined,
          assignments: ConditionalDefaultRule['assignments'],
        ) => {
          if (triggerOptionId && assignments.length > 0) {
            conditionalRules.push({
              id: `cdr-${opinion.id}-${conditionalRules.length + 1}`,
              triggerOptionId,
              assignments,
            });
          }
        };
        if (immediate) {
          const assignments: ConditionalDefaultRule['assignments'] = [];
          if (createTimeId && confirmTimeId) {
            assignments.push({
              targetFieldId: confirmTimeId,
              source: {
                kind: 'field',
                ref: { kind: 'system', key: 'createTime' },
              },
            });
          }
          if (createTimeId && deadlineId) {
            assignments.push({
              targetFieldId: deadlineId,
              source: {
                kind: 'field',
                ref: { kind: 'system', key: 'createTime' },
              },
            });
          }
          if (createTimeId && finishId) {
            assignments.push({
              targetFieldId: finishId,
              source: {
                kind: 'field',
                ref: { kind: 'system', key: 'createTime' },
              },
            });
          }
          if (confirmTimeId && acceptTimeId) {
            assignments.push({
              targetFieldId: acceptTimeId,
              source: {
                kind: 'field',
                ref: { kind: 'field', fieldId: confirmTimeId },
              },
            });
          }
          pushConditional(immediate, assignments);
        }
        if (specified && createTimeId && confirmTimeId) {
          pushConditional(specified, [
            {
              targetFieldId: confirmTimeId,
              source: {
                kind: 'field',
                ref: { kind: 'system', key: 'createTime' },
              },
            },
          ]);
        }
        if (notHazard && createTimeId && confirmTimeId) {
          pushConditional(notHazard, [
            {
              targetFieldId: confirmTimeId,
              source: {
                kind: 'field',
                ref: { kind: 'system', key: 'createTime' },
              },
            },
          ]);
        }
        opinion.conditionalDefaults = conditionalRules;
        changed = true;
      }

      if (!snapshot.list.category && typeField.type === 'categoryTree') {
        // 演示数据补齐分类树入口：默认用「隐患类型」作为列表分类来源。
        applyCategoryConfig(snapshot, {
          source: 'custom',
          fieldId: typeField.id,
          structure: 'tree',
          maxDepth: 4,
          duplicateRule: 'forbidSameLevel',
          countScope: 'selfAndChildren',
          showTree: true,
          showCount: true,
        });
        changed = true;
      } else if (
        snapshot.list.category?.source === 'custom' &&
        typeField.type === 'categoryTree' &&
        !typeField.requiredLockedByCategory
      ) {
        // 历史演示数据可能只写了分类来源，没有锁定分类树组件的必填。
        applyCategoryConfig(snapshot, snapshot.list.category);
        changed = true;
      }

      if (!changed) {
        seedHazardDemoRecords(ledgerId, DEMO_RECORD_COUNT, { reset: true });
        markSynced(ledgerId);
        continue;
      }
      const saved = await ledgerService.saveDraft({
        ledgerId,
        snapshot,
        baseDraftRev: data.draftRev,
      });
      await ledgerService.publish({
        ledgerId,
        baseDraftRev: saved.ledger.draftRev,
        note: '按双重预防规范对齐隐患治理字段，登记人/登记时间改用系统字段',
      });
      seedHazardDemoRecords(ledgerId, DEMO_RECORD_COUNT, { reset: true });
      markSynced(ledgerId);
    } catch (error) {
      console.warn('隐患治理自动同步失败', ledgerId, error);
    }
  }
}
