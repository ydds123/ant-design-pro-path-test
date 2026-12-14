import {
  createField,
  createFieldId,
  createSystemField,
} from '../engine/rules/fieldFactory';
import { ledgerService } from '../engine/service';
import { nowStr } from '../engine/time';
import type {
  CategoryNode,
  CategoryTreeField,
  ConfigSnapshot,
  ID,
} from '../engine/types';

const MARKER_PREFIX = 'lowcode:auto-sync:hazard:v1:';

const TREE_NODES: Array<{ label: string; children?: string[] }> = [
  { label: '设备设施', children: ['保温缺失', '跑冒滴漏', '电气隐患'] },
  { label: '作业行为', children: ['违章操作', '未佩戴劳保用品'] },
  { label: '安全管理', children: ['制度缺失', '培训不足'] },
  { label: '其他' },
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
    // 隐私模式下写不了标记时忽略，下次仍会按配置差异判断。
  }
}

/**
 * 演示环境自动同步：把旧版「隐患治理」台账补齐为
 * 单号 + 系统创建人/创建时间 + 分类树，并发布一次。
 * 已同步（带本地标记）或配置已完整时跳过。
 */
let inFlight: Promise<void> | null = null;

export async function autoSyncHazard(): Promise<void> {
  if (!inFlight) {
    inFlight = runAutoSync();
  }
  return inFlight;
}

async function runAutoSync(): Promise<void> {
  const rows = await ledgerService.listConsoleTree({});
  const targets: ID[] = [];
  const walk = (list: typeof rows) => {
    for (const row of list) {
      if (row.name === '隐患治理' && row.ledgerId) {
        targets.push(row.ledgerId);
      }
      if (row.children) {
        walk(row.children);
      }
    }
  };
  walk(rows);

  for (const ledgerId of targets) {
    if (alreadySynced(ledgerId)) {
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
      const group = snapshot.form.canvas.find(
        (node) =>
          node.kind === 'group' &&
          node.fieldIds.some((id) => fields[id]?.name === '隐患名称'),
      );
      if (!group || group.kind !== 'group') {
        markSynced(ledgerId);
        continue;
      }
      let changed = false;
      const now = nowStr();
      let seq = Date.now();
      const nextId = () => createFieldId(Object.keys(fields), seq++);

      for (const name of ['登记人姓名', '登记时间']) {
        const field = findByName(name);
        if (field) {
          delete fields[field.id];
          group.fieldIds = group.fieldIds.filter((id) => id !== field.id);
          changed = true;
        }
      }
      if (!findByName('隐患治理单号')) {
        const serial = createField('serialNo', {
          id: nextId(),
          name: '隐患治理单号',
          now,
        });
        serial.widthRatio = 100;
        fields[serial.id] = serial;
        group.fieldIds.unshift(serial.id);
        changed = true;
      }
      for (const [key, name] of [
        ['createBy', '创建人'],
        ['createTime', '创建时间'],
      ] as const) {
        if (!findByName(name)) {
          const field = createSystemField(key, { id: nextId(), now });
          field.widthRatio = 50;
          fields[field.id] = field;
          group.fieldIds.push(field.id);
          changed = true;
        }
      }
      const typeField = findByName('隐患类型');
      if (typeField && typeField.type !== 'categoryTree') {
        const index = group.fieldIds.indexOf(typeField.id);
        const width = typeField.widthRatio;
        delete fields[typeField.id];
        const fieldId = nextId();
        const tree = createField('categoryTree', {
          id: fieldId,
          name: '隐患类型',
          now,
        }) as CategoryTreeField;
        tree.widthRatio = width;
        const nodes: CategoryNode[] = [];
        let order = 0;
        const add = (label: string, parentId: ID | null) => {
          const id = `cat-${fieldId}-${nodes.length + 1}`;
          order += 10;
          nodes.push({ id, label, parentId, order });
          return id;
        };
        for (const root of TREE_NODES) {
          const parentId = add(root.label, null);
          for (const child of root.children ?? []) {
            add(child, parentId);
          }
        }
        tree.nodes = nodes;
        fields[fieldId] = tree;
        group.fieldIds.splice(
          index >= 0 ? index : group.fieldIds.length,
          1,
          fieldId,
        );
        changed = true;
      }

      if (changed) {
        const saved = await ledgerService.saveDraft({
          ledgerId,
          snapshot,
          baseDraftRev: data.draftRev,
        });
        await ledgerService.publish({
          ledgerId,
          baseDraftRev: saved.ledger.draftRev,
          note: '自动同步隐患治理最新配置',
        });
      }
      markSynced(ledgerId);
    } catch (error) {
      console.warn('隐患治理自动同步失败', ledgerId, error);
    }
  }
}
