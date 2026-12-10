import { deepClone } from '../clone';
import { checkFault } from '../service/core';
import { parseBiz } from '../time';
import type { ConfigSnapshot, DateTimeStr } from '../types';

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** 字符串按 UTF-8 编码为字节（不使用 TextEncoder，jsdom 测试环境没有全局实现）。 */
function utf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x7f) {
      bytes.push(code);
    } else if (code <= 0x7ff) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

/** 字段名称的 UTF-8 字节做 FNV-1a 32 位哈希，取 6 位十六进制（PRD 3.3）。 */
export function hashFieldName(name: string): string {
  const bytes = utf8Bytes(name);
  let hash = FNV_OFFSET;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, '0').slice(0, 6);
}

/** 字段创建时间的 13 位毫秒数（业务时区解析）。 */
export function createdTimestamp(createdAt: DateTimeStr): number {
  const value = parseBiz(createdAt).valueOf();
  return Number.isFinite(value) ? value : 0;
}

/** 内部列名：`f_<字段名称哈希>_<字段创建时间戳>`。 */
export function buildColumnName(name: string, timestamp: number): string {
  return `f_${hashFieldName(name.trim())}_${timestamp}`;
}

/**
 * 建表后的建列（PRD 3.3「自定义字段命名与建列」）：
 * - 只处理 column 绑定、尚未 ready、且不在待删除状态的字段；
 * - 建列失败（失败注入）时置 failed，下次保存重试；
 * - 已 ready 的列名固定；同快照内列名冲突时时间戳 +1 重试。
 */
export function provisionColumns(snapshot: ConfigSnapshot): ConfigSnapshot {
  const next = deepClone(snapshot);
  const fields = Object.values(next.form.fields);
  const used = new Set<string>();
  for (const field of fields) {
    if (
      field.binding.kind === 'column' &&
      field.binding.columnStatus === 'ready' &&
      field.binding.column
    ) {
      used.add(field.binding.column);
    }
  }

  for (const field of fields) {
    const binding = field.binding;
    if (
      binding.kind !== 'column' ||
      binding.columnStatus === 'ready' ||
      field.pendingDelete
    ) {
      continue;
    }
    const baseTimestamp = createdTimestamp(field.createdAt);
    let timestamp = baseTimestamp;
    let column = buildColumnName(field.name, timestamp);
    while (used.has(column)) {
      timestamp += 1;
      column = buildColumnName(field.name, timestamp);
    }
    try {
      checkFault('createColumn');
    } catch {
      field.binding = { kind: 'column', column: '', columnStatus: 'failed' };
      continue;
    }
    used.add(column);
    field.binding = { kind: 'column', column, columnStatus: 'ready' };
  }

  return next;
}
