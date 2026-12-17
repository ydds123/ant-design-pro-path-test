/** 「是否涉及审批」字段的定位锚点 id 与滚动 / 聚焦辅助（校验定位与流程页签引导共用）。 */
export const INVOLVE_APPROVAL_ANCHOR_ID = 'menu-involve-approval';

/** 滚动到菜单配置的「是否涉及审批」并聚焦当前选中的单选项。 */
export function focusInvolveApprovalField(): void {
  const anchor = document.getElementById(INVOLVE_APPROVAL_ANCHOR_ID);
  if (!anchor) {
    return;
  }
  anchor.scrollIntoView({ block: 'center' });
  const input =
    anchor.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
    anchor.querySelector<HTMLInputElement>('input[type="radio"]');
  input?.focus();
}
