/** 删除有记录值字段的确认框文案（Q06-4 / UX1 1.5-4）。 */
export const DELETE_FIELD_CONFIRM_MESSAGE =
  '保存并发布后，该字段将从表单中移除，历史记录里的值一并清除。';

/** 与发布确认框影响清单一致的一行：「字段名：影响 表单、列表…」。 */
export function deleteFieldImpactText(
  fieldName: string,
  impacts: string[],
): string {
  return `${fieldName}：影响 ${impacts.join('、')}`;
}
