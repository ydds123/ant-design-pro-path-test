import { MENU_NAME_MAX } from '../constants';
import type { ValidationIssue } from '../serviceContract';
import type {
  ConfigSnapshot,
  IconOption,
  ID,
  LedgerFunction,
  PlatformMenu,
  Terminal,
} from '../types';
import { isMountableParent } from './menuParent';

export interface MenuValidationInput {
  snapshot: ConfigSnapshot;
  /** null 表示新增；编辑时用于排除本台账自己已注册的正式菜单 */
  ledgerId: ID | null;
  menus: PlatformMenu[];
  ledgers: LedgerFunction[];
  /** 图标库；不传时跳过「图标已不可用」检查（T03 的 service 总是传入） */
  icons?: IconOption[];
}

const TERMINAL_LABEL: Record<Terminal, string> = {
  web: 'Web',
  app: 'APP',
};

/** 已保存的同名草稿：currentVersion=0 的其他台账草稿，按端比较所选上级。 */
function hasDuplicateDraftName(
  input: MenuValidationInput,
  terminal: Terminal,
  parentId: ID,
  name: string,
): boolean {
  return input.ledgers.some((ledger) => {
    if (ledger.id === input.ledgerId || ledger.currentVersion !== 0) {
      return false;
    }
    const draft = ledger.draft;
    if (!draft || draft.menu.name.trim() !== name) {
      return false;
    }
    if (terminal === 'app' && !draft.menu.supportApp) {
      return false;
    }
    return (
      (terminal === 'web' ? draft.menu.webParentId : draft.menu.appParentId) ===
      parentId
    );
  });
}

/** 同一端、同一上级下是否已有同名菜单（平台菜单 + 其他台账未首发草稿）。 */
function hasDuplicateName(
  input: MenuValidationInput,
  terminal: Terminal,
  parentId: ID,
  name: string,
): boolean {
  const ownMenuIds = new Set<ID>();
  if (input.ledgerId) {
    const self = input.ledgers.find((ledger) => ledger.id === input.ledgerId);
    for (const menuId of Object.values(self?.registeredMenuIds ?? {})) {
      if (menuId) {
        ownMenuIds.add(menuId);
      }
    }
  }
  const duplicatedMenu = input.menus.some(
    (menu) =>
      menu.terminal === terminal &&
      menu.kind !== 'button' &&
      menu.parentId === parentId &&
      menu.name.trim() === name &&
      !ownMenuIds.has(menu.id),
  );
  return (
    duplicatedMenu || hasDuplicateDraftName(input, terminal, parentId, name)
  );
}

function iconIssue(
  iconKey: string | null,
  terminal: Terminal,
  icons: IconOption[] | undefined,
): ValidationIssue | null {
  if (!iconKey || !icons) {
    return null;
  }
  const available = icons.some(
    (icon) => icon.terminal === terminal && icon.key === iconKey,
  );
  return available
    ? null
    : {
        tab: 'menu',
        target: terminal === 'web' ? 'webIcon' : 'appIcon',
        message: '所选图标已不可用，请重新选择',
      };
}

/** 菜单部分的保存草稿校验（PRD 3.2「保存草稿与建表」与字段表）。 */
export function validateMenuForSave(
  input: MenuValidationInput,
): ValidationIssue[] {
  const { snapshot } = input;
  const { menu } = snapshot;
  const issues: ValidationIssue[] = [];
  const webParentId = menu.webParentId;
  const appParentId = menu.appParentId;

  if (!webParentId) {
    issues.push({
      tab: 'menu',
      target: 'webParentId',
      message: '请选择 Web 上级菜单后再保存草稿。',
    });
  }
  if (menu.supportApp && !appParentId) {
    issues.push({
      tab: 'menu',
      target: 'appParentId',
      message: '已启用 APP，请选择 APP 上级菜单后再保存草稿。',
    });
  }
  if (webParentId && !isMountableParent(input.menus, webParentId, 'web')) {
    issues.push({
      tab: 'menu',
      target: 'webParentId',
      message: '所选 Web 上级菜单已不可用，请重新选择。',
    });
  }
  if (
    menu.supportApp &&
    appParentId &&
    !isMountableParent(input.menus, appParentId, 'app')
  ) {
    issues.push({
      tab: 'menu',
      target: 'appParentId',
      message: '所选 APP 上级菜单已不可用，请重新选择。',
    });
  }

  const name = menu.name.trim();
  if (name.length > MENU_NAME_MAX) {
    issues.push({
      tab: 'menu',
      target: 'name',
      message: `菜单名称最多 ${MENU_NAME_MAX} 个字符，请缩短后保存`,
    });
  }
  if (/[\r\n]/.test(menu.name)) {
    issues.push({
      tab: 'menu',
      target: 'name',
      message: '菜单名称只能填写一行',
    });
  }

  if (name) {
    const terminals: Terminal[] = menu.supportApp ? ['web', 'app'] : ['web'];
    for (const terminal of terminals) {
      const parentId = terminal === 'web' ? webParentId : appParentId;
      if (parentId && hasDuplicateName(input, terminal, parentId, name)) {
        issues.push({
          tab: 'menu',
          target: 'name',
          message: `${TERMINAL_LABEL[terminal]} 所选上级下已有同名菜单，请修改名称或重选上级菜单`,
        });
      }
    }
  }

  const webIconIssue = iconIssue(menu.webIcon, 'web', input.icons);
  if (webIconIssue) {
    issues.push(webIconIssue);
  }
  if (menu.supportApp) {
    const appIconIssue = iconIssue(menu.appIcon, 'app', input.icons);
    if (appIconIssue) {
      issues.push(appIconIssue);
    }
  }

  return issues;
}
