import { currentSnapshotOf } from '../rules/publishPreview';
import { getState, updateState } from '../store';
import type {
  CategoryTreeField,
  ConfigSnapshot,
  DemoState,
  FieldConfig,
  FieldValue,
  ID,
  LedgerRecord,
  OptionRef,
  SelectField,
} from '../types';

/** 200 条演示数据使用 4 组重复的隐患名称，便于验证重复数据清理（每组约 50 条）。 */
const HAZARD_NAME_GROUPS = [
  '现场安全隐患',
  '设备设施隐患',
  '作业行为隐患',
  '管理缺陷隐患',
];
/** 旧版生成的唯一名称（`<分类>-001`），用于静默改名为 4 组重复名称。 */
const LEGACY_GENERATED_NAME = /-\d{3}$/;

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

/**
 * 给「隐患治理」补齐指定数量的演示记录（只在不足时补，重复调用不会重复造）。
 * 记录直接按当前正式版字段结构生成，分类均落在末级节点上。
 * 传入 reset 时先清空本台账演示记录再重建，保证恢复为最新的 200 条 4 组重复数据。
 */
export function seedHazardDemoRecords(
  ledgerId: ID,
  targetCount: number,
  seedConfig?: { reset?: boolean },
): number {
  const reset = seedConfig?.reset === true;
  const state = getState();
  const ledger = state.ledgers.find((item) => item.id === ledgerId);
  if (!ledger) {
    return 0;
  }
  const snapshot = currentSnapshotOf(ledger);
  if (!snapshot) {
    return 0;
  }
  const existing = state.records.filter(
    (record) => record.ledgerId === ledgerId && !record.deleted,
  ).length;

  const nameField = fieldByName(snapshot, '隐患名称');
  if (nameField?.type === 'text') {
    const legacyGenerated = state.records
      .filter(
        (record) =>
          record.ledgerId === ledgerId &&
          !record.deleted &&
          typeof record.values[nameField.id] === 'string' &&
          LEGACY_GENERATED_NAME.test(String(record.values[nameField.id])),
      )
      .slice()
      .sort((left, right) => Number(left.id) - Number(right.id));
    if (legacyGenerated.length > 0) {
      const nextNames = new Map(
        legacyGenerated.map((record, index) => [
          record.id,
          HAZARD_NAME_GROUPS[index % HAZARD_NAME_GROUPS.length],
        ]),
      );
      updateState((draft) => {
        for (const record of draft.records) {
          const nextName = nextNames.get(record.id);
          if (nextName) {
            record.values[nameField.id] = nextName;
          }
        }
      });
    }
  }

  if (!reset && existing >= targetCount) {
    return 0;
  }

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
    return 0;
  }
  const leaves = categoryLeaves(categoryField);
  if (leaves.length === 0) {
    return 0;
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
    return 0;
  }

  let created = 0;
  updateState((draft) => {
    const targetLedger = draft.ledgers.find((item) => item.id === ledgerId);
    if (!targetLedger) {
      return;
    }
    let currentCount = draft.records.filter(
      (record) => record.ledgerId === ledgerId && !record.deleted,
    ).length;
    if (reset) {
      const removedIds = new Set(
        draft.records
          .filter((record) => record.ledgerId === ledgerId)
          .map((record) => record.id),
      );
      draft.records = draft.records.filter(
        (record) => record.ledgerId !== ledgerId,
      );
      if (removedIds.size > 0) {
        draft.detailRows = draft.detailRows.filter(
          (row) => !removedIds.has(row.recordId),
        );
      }
      currentCount = 0;
    }
    if (currentCount >= targetCount) {
      return;
    }
    const toAdd = targetCount - currentCount;
    let nextId = draft.sequences.recordId;
    const newRecords: LedgerRecord[] = [];

    for (let offset = 0; offset < toAdd; offset += 1) {
      const index = currentCount + offset;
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
        [categoryClassField.id]: asRef(
          pickOption(options.categoryClass, index),
        ),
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
        values[deptPersonField.id] = asRef(
          pickOption(options.deptPerson, index),
        );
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
        ledgerId: targetLedger.id,
        values,
        sys: {
          createDeptId: creator.deptId,
          createBy: creator.id,
          updateDeptId: creator.deptId,
          updateBy: creator.id,
          createTime,
          updateTime,
          businessNo: null,
          version: targetLedger.currentVersion,
          status: null,
          taskNodeName: null,
          taskAssignee: null,
          workflowInstanceId: null,
        },
        deleted: false,
        rev: 1,
      });
    }

    draft.sequences.recordId = nextId;
    draft.records.push(...newRecords);
    created = newRecords.length;
  });
  return created;
}
