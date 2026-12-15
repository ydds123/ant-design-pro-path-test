import { currentSnapshotOf } from '../rules/publishPreview';
import { buildHazardDemoRecords, HAZARD_NAME_GROUPS } from '../seedHazard';
import { getState, updateState } from '../store';
import type { ConfigSnapshot, FieldConfig, ID } from '../types';

/** 旧版生成的唯一名称（`<分类>-001`），用于静默改名为 4 组重复名称。 */
const LEGACY_GENERATED_NAME = /-\d{3}$/;

function fieldByName(
  snapshot: ConfigSnapshot,
  name: string,
): FieldConfig | undefined {
  return Object.values(snapshot.form.fields).find(
    (field) => field.name === name,
  );
}

/**
 * 给「隐患治理」补齐指定数量的演示记录（只在不足时补，重复调用不会重复造）。
 * 记录直接按当前正式版字段结构生成，分类均落在末级节点上。
 * 传入 reset 时先清空本台账演示记录再重建，保证恢复为最新的 200 条 4 组重复数据。
 *
 * 生成逻辑已抽成 `seedHazard.ts` 的纯函数 `buildHazardDemoRecords`，种子复用同一份逻辑。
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
  const currentCount = reset ? 0 : existing;

  const built = buildHazardDemoRecords({
    state,
    ledger,
    snapshot,
    startIndex: currentCount,
    count: Math.max(0, targetCount - currentCount),
    startSequence: state.sequences.recordId,
  });
  if (!built) {
    return 0;
  }

  let created = 0;
  updateState((draft) => {
    const targetLedger = draft.ledgers.find((item) => item.id === ledgerId);
    if (!targetLedger) {
      return;
    }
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
    }
    draft.sequences.recordId = built.nextSequence;
    draft.records.push(...built.records);
    created = built.records.length;
  });
  return created;
}
