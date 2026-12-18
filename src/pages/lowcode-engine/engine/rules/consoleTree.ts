import { DASH, fmtDateTime, versionLabel } from '../../shared/format';
import type { ConsoleQuery, ConsoleRow } from '../serviceContract';
import type {
  ConfigSnapshot,
  DemoState,
  LedgerFunction,
  PlatformMenu,
  PublishedVersion,
  Role,
  Terminal,
} from '../types';

/** 控制台可用操作所需的权限（由当前用户全部角色合并得出）。 */
export interface ConsolePerms {
  enter: boolean;
  create: boolean;
  edit: boolean;
}

/** 任一角色有权即可（PRD 3.1「操作」列按当前账号的配置权限计算）。 */
export function mergeConsolePerms(roles: Role[]): ConsolePerms {
  return {
    enter: roles.some((role) => role.consolePerms.enter),
    create: roles.some((role) => role.consolePerms.create),
    edit: roles.some((role) => role.consolePerms.edit),
  };
}

function compareVersionsDesc(
  left: PublishedVersion,
  right: PublishedVersion,
): number {
  if (left.publishedAt !== right.publishedAt) {
    return left.publishedAt < right.publishedAt ? 1 : -1;
  }
  return right.version - left.version;
}

/** 当前正式版本快照；正式版本记录缺失时退回最近一次发布。 */
function formalVersion(ledger: LedgerFunction): PublishedVersion | undefined {
  const current = ledger.versions.find(
    (version) => version.version === ledger.currentVersion,
  );
  return current ?? [...ledger.versions].sort(compareVersionsDesc)[0];
}

/** 草稿最近保存时间与最近一次发布时间中较晚者（PRD 3.1「最近更新时间」）。 */
function ledgerUpdatedAtLabel(ledger: LedgerFunction): string {
  const candidates = [
    ledger.draftSavedAt,
    ...ledger.versions.map((version) => version.publishedAt),
  ].filter((value): value is string => Boolean(value));
  if (candidates.length === 0) {
    return DASH;
  }
  const latest = candidates.reduce((left, right) =>
    right > left ? right : left,
  );
  return fmtDateTime(latest);
}

function terminalsLabelFromSupport(
  supportTerminals: Terminal[] | undefined,
): ConsoleRow['terminalsLabel'] {
  if (!supportTerminals || supportTerminals.length === 0) {
    return '';
  }
  return supportTerminals.includes('app') ? 'Web＋APP' : 'Web';
}

/** 菜单行（硬编码功能与已发布台账）。 */
function menuRow(
  menu: PlatformMenu,
  ledger: LedgerFunction | undefined,
  ancestorsNormal: boolean,
  perms: ConsolePerms,
): ConsoleRow {
  const isEngine = menu.maintainedBy === 'engine';
  const snapshot = ledger ? formalVersion(ledger)?.snapshot : undefined;
  const ops: ConsoleRow['ops'] = [];

  if (
    menu.allowChildLedger &&
    menu.status === 'normal' &&
    ancestorsNormal &&
    perms.create
  ) {
    ops.push('add');
  }
  if (isEngine && perms.edit) {
    ops.push('edit');
  }
  if (isEngine && (ledger?.currentVersion ?? 0) >= 1 && perms.enter) {
    ops.push('versionNotes');
  }
  const involveApproval =
    isEngine && ledger
      ? (formalVersion(ledger)?.snapshot.menu.involveApproval ??
        ledger.draft?.menu.involveApproval ??
        false)
      : null;

  return {
    key: menu.id,
    menuId: menu.id,
    ledgerId: menu.ledgerId ?? null,
    name: menu.name,
    editable: isEngine,
    terminalsLabel: snapshot
      ? snapshot.menu.supportApp
        ? 'Web＋APP'
        : 'Web'
      : terminalsLabelFromSupport(menu.supportTerminals),
    currentVersionLabel:
      isEngine && ledger ? versionLabel(ledger.currentVersion) : DASH,
    updatedAtLabel: isEngine && ledger ? ledgerUpdatedAtLabel(ledger) : DASH,
    ops,
    functionType:
      involveApproval === null
        ? null
        : involveApproval
          ? 'ledgerWorkflow'
          : 'ledger',
    status: isEngine && ledger ? (ledger.status ?? 'active') : null,
    isDraftOnly: false,
    hasUnpublishedDraft: Boolean(isEngine && ledger?.draft),
  };
}

/** 从未发布但有草稿的台账行（PRD 3.1：草稿排同级末尾）。 */
function draftRow(
  ledger: LedgerFunction,
  snapshot: ConfigSnapshot,
  perms: ConsolePerms,
): ConsoleRow {
  const ops: ConsoleRow['ops'] = [];
  if (perms.edit) {
    ops.push('edit');
  }
  return {
    key: `draft:${ledger.id}`,
    menuId: null,
    ledgerId: ledger.id,
    name: snapshot.menu.name.trim() || DASH,
    editable: true,
    terminalsLabel: snapshot.menu.supportApp ? 'Web＋APP' : 'Web',
    currentVersionLabel: DASH,
    updatedAtLabel: ledger.draftSavedAt
      ? fmtDateTime(ledger.draftSavedAt)
      : DASH,
    ops,
    functionType: snapshot.menu.involveApproval ? 'ledgerWorkflow' : 'ledger',
    status: ledger.status ?? 'active',
    isDraftOnly: true,
  };
}

function compareCreatedAt(left: LedgerFunction, right: LedgerFunction): number {
  if (left.createdAt === right.createdAt) {
    return left.id < right.id ? -1 : 1;
  }
  return left.createdAt < right.createdAt ? -1 : 1;
}

/**
 * 组装控制台树表（PRD 3.1「树表展示」）：
 * - Web 菜单树中除按钮外的全部菜单，保留原层级与 order，含停用菜单；
 * - 从未发布且有草稿的台账作为叶子行，挂在草稿的 Web 上级下，排同级末尾；
 *   同一上级的多个草稿按台账 createdAt 升序；
 * - 已发布台账已有注册菜单，按菜单行处理，不再追加草稿行。
 */
export function buildConsoleTree(
  state: DemoState,
  perms: ConsolePerms,
): ConsoleRow[] {
  const menus = state.platform.menus.filter(
    (menu) => menu.terminal === 'web' && menu.kind !== 'button',
  );
  const byId = new Map(menus.map((menu) => [menu.id, menu]));
  const ledgerById = new Map(
    state.ledgers.map((ledger) => [ledger.id, ledger]),
  );

  const ancestorsNormal = (menu: PlatformMenu): boolean => {
    let cursor = menu.parentId ? byId.get(menu.parentId) : undefined;
    while (cursor) {
      if (cursor.status !== 'normal') {
        return false;
      }
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    return true;
  };

  const childrenOf = new Map<string | null, PlatformMenu[]>();
  for (const menu of menus) {
    const parentId =
      menu.parentId === null || !byId.has(menu.parentId) ? null : menu.parentId;
    const siblings = childrenOf.get(parentId) ?? [];
    siblings.push(menu);
    childrenOf.set(parentId, siblings);
  }
  for (const siblings of childrenOf.values()) {
    siblings.sort((left, right) => left.order - right.order);
  }

  const draftsByParent = new Map<string | null, ConsoleRow[]>();
  const draftOnlyLedgers = state.ledgers
    .filter((ledger) => ledger.currentVersion === 0 && ledger.draft !== null)
    .sort(compareCreatedAt);
  for (const ledger of draftOnlyLedgers) {
    if (!ledger.draft) {
      continue;
    }
    const webParentId = ledger.draft.menu.webParentId;
    const parentId = webParentId && byId.has(webParentId) ? webParentId : null;
    const rows = draftsByParent.get(parentId) ?? [];
    rows.push(draftRow(ledger, ledger.draft, perms));
    draftsByParent.set(parentId, rows);
  }

  const buildLevel = (parentId: string | null): ConsoleRow[] => {
    const menuRows = (childrenOf.get(parentId) ?? []).map((menu) => {
      const ledger = menu.ledgerId ? ledgerById.get(menu.ledgerId) : undefined;
      const row = menuRow(menu, ledger, ancestorsNormal(menu), perms);
      const children = buildLevel(menu.id);
      return children.length > 0 ? { ...row, children } : row;
    });
    return [...menuRows, ...(draftsByParent.get(parentId) ?? [])];
  };

  return buildLevel(null);
}

/** 是否存在已生效的查询条件。 */
export function hasActiveQuery(query: ConsoleQuery): boolean {
  return (
    Boolean(query.name?.trim()) ||
    (query.editable ?? 'all') !== 'all' ||
    (query.terminals ?? 'all') !== 'all' ||
    (query.functionType ?? 'all') !== 'all' ||
    (query.status ?? 'all') !== 'all'
  );
}

function rowMatches(row: ConsoleRow, query: ConsoleQuery): boolean {
  const name = query.name?.trim();
  if (name && !row.name.includes(name)) {
    return false;
  }
  const editable = query.editable ?? 'all';
  if (editable === 'editable' && row.editable !== true) {
    return false;
  }
  if (editable === 'readonly' && row.editable !== false) {
    return false;
  }
  const terminals = query.terminals ?? 'all';
  if (terminals === 'web' && row.terminalsLabel !== 'Web') {
    return false;
  }
  if (terminals === 'web+app' && row.terminalsLabel !== 'Web＋APP') {
    return false;
  }
  const functionType = query.functionType ?? 'all';
  if (functionType !== 'all' && row.functionType !== functionType) {
    return false;
  }
  const status = query.status ?? 'all';
  if (status !== 'all' && row.status !== status) {
    return false;
  }
  return true;
}

export interface ConsoleFilterResult {
  rows: ConsoleRow[];
  /** 命中行的 rowKey。 */
  matchedKeys: string[];
  /** 需要展开的节点（有下级且位于命中路径上）。 */
  expandKeys: string[];
}

/**
 * 应用查询条件：只保留命中行及其全部上级路径。
 * 上级本身不命中也要显示，作为路径（PRD 3.1「进入与查询」）。
 */
export function filterConsoleTree(
  rows: ConsoleRow[],
  query: ConsoleQuery,
): ConsoleFilterResult {
  if (!hasActiveQuery(query)) {
    return { rows, matchedKeys: [], expandKeys: [] };
  }

  const matchedKeys: string[] = [];
  const expandKeys: string[] = [];

  const walk = (list: ConsoleRow[]): ConsoleRow[] => {
    const kept: ConsoleRow[] = [];
    for (const row of list) {
      const children = walk(row.children ?? []);
      const hit = rowMatches(row, query);
      if (hit) {
        matchedKeys.push(row.key);
      }
      if (hit || children.length > 0) {
        if (children.length > 0) {
          expandKeys.push(row.key);
        }
        kept.push({
          ...row,
          children: children.length > 0 ? children : undefined,
        });
      }
    }
    return kept;
  };

  return { rows: walk(rows), matchedKeys, expandKeys };
}
