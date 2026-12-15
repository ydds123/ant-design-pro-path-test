/**
 * APP 卡片规则（PRD 4.2「进入与卡片展示」、3.4「列与显示」）：纯函数。
 * 卡片主副标题取正式列表配置里 appStyle 与来源有效的列；APP 首页入口从
 * 「本端可见菜单」与「按钮权限项」解析出对应的功能编码。
 */
import type {
  FieldRef,
  FormConfig,
  ID,
  ListColumn,
  ListConfig,
  PlatformMenu,
} from '../types';

export interface AppCardColumns {
  /** 有效主标题列；没有时为 null */
  title: ListColumn | null;
  /** 有效副标题列，按正式列表列序 */
  subtitles: ListColumn[];
}

/** 列来源有效：系统字段恒有效；自定义字段须存在、启用且未标记删除。 */
function columnSourceValid(ref: FieldRef, form: FormConfig): boolean {
  if (ref.kind === 'system') {
    return true;
  }
  const field = form.fields[ref.fieldId];
  if (!field) {
    return false;
  }
  return field.status === 'enabled' && !field.pendingDelete;
}

/**
 * 卡片主副标题（PRD 4.2「卡片字段」）：
 * 主标题取第一条来源有效的 appStyle='title' 列；副标题取来源有效的
 * appStyle='subtitle' 列，按正式列序。来源停用或不存在的列跳过。
 */
export function appCardColumns(
  list: ListConfig,
  form: FormConfig,
): AppCardColumns {
  let title: ListColumn | null = null;
  const subtitles: ListColumn[] = [];
  for (const column of list.columns) {
    if (!columnSourceValid(column.ref, form)) {
      continue;
    }
    if (column.appStyle === 'title') {
      // 「版本」只可作副标题，不能作 APP 主标题（PRD 2.6、3.4）。
      const isVersion =
        column.ref.kind === 'system' && column.ref.key === 'version';
      if (!title && !isVersion) {
        title = column;
      }
      continue;
    }
    if (column.appStyle === 'subtitle') {
      subtitles.push(column);
    }
  }
  return { title, subtitles };
}

/**
 * 由 APP 菜单解析台账功能编码，供首页跳转 `/lowcode-engine/app/ledger/{code}`。
 *
 * 契约里 `listVisibleMenus` 只返回菜单本身（带 `ledgerId`），不返回 `code`，
 * 因此按发布时写入的按钮权限项反推：按钮 `permKey` 形如
 * `ledger:LDG0001:app:add`（PRD 2.4）；新注册的菜单 id 也形如
 * `a-ledger-LDG0001`，两者都作为兜底。解析不到时返回 null。
 */
export function appLedgerCode(
  menu: PlatformMenu,
  menus: PlatformMenu[],
): string | null {
  for (const candidate of menus) {
    if (
      candidate.kind !== 'button' ||
      candidate.parentId !== menu.id ||
      !candidate.permKey
    ) {
      continue;
    }
    const matched = /^ledger:([^:]+):app:/.exec(candidate.permKey);
    if (matched) {
      return matched[1];
    }
  }
  const byId = /-ledger-(.+)$/.exec(menu.id);
  return byId ? byId[1] : null;
}

export interface AppHomeEntry {
  menu: PlatformMenu;
  /** 解析不到时首页入口置灰 */
  code: string | null;
}

export interface AppHomeGroup {
  key: ID | null;
  name: string;
  order: number;
  items: AppHomeEntry[];
}

/**
 * APP 首页入口（PRD 4.2「进入与卡片展示」）：
 * 取本端可见、由引擎注册的台账菜单，按直接上级菜单分组（同级按 order）；
 * 没有上级或上级不可见时归入「未分组」，排在最后。
 */
export function appHomeGroups(
  visible: PlatformMenu[],
  menus: PlatformMenu[],
): AppHomeGroup[] {
  const byId = new Map(visible.map((menu) => [menu.id, menu]));
  const groups = new Map<ID | null, AppHomeGroup>();
  for (const menu of visible) {
    if (menu.kind !== 'menu' || menu.maintainedBy !== 'engine') {
      continue;
    }
    const parent = menu.parentId ? byId.get(menu.parentId) : undefined;
    const key = parent ? parent.id : null;
    const group = groups.get(key) ?? {
      key,
      name: parent ? parent.name : '未分组',
      order: parent ? parent.order : Number.MAX_SAFE_INTEGER,
      items: [],
    };
    group.items.push({ menu, code: appLedgerCode(menu, menus) });
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      items: group.items
        .slice()
        .sort((left, right) => left.menu.order - right.menu.order),
    }))
    .sort((left, right) => left.order - right.order);
}
