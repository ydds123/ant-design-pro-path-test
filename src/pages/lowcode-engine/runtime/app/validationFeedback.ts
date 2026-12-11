/**
 * APP 保存校验失败的反馈（R2-D A-01，对应 PRD 2.5「字段校验失败」、
 * 5.1「校验不通过时定位到对应字段并保留输入」）：汇总错误数量，按画布顺序
 * 找出第一个出错字段，供组件滚动定位与提示使用。
 *
 * 纯函数，不依赖 React 与 DOM，便于单元测试；滚动与提示由组件执行。
 */
import { firstErrorFieldId } from '../../engine/rules/formValues';
import type { FormConfig, ID } from '../../engine/types';

/** FormRenderer 为每个字段渲染的锚点 id 前缀（见 shared/FormRenderer.tsx）。 */
export const FIELD_ANCHOR_PREFIX = 'field-';

export interface ValidationFeedback {
  /** 未通过校验的字段数 */
  count: number;
  /** 按画布顺序第一个出错的字段；错误都不在画布上时为 null */
  firstFieldId: ID | null;
  /** 该字段的滚动锚点 id；没有可定位字段时为 null */
  anchorId: string | null;
  /** 提示文案；没有错误时为 null */
  message: string | null;
}

/**
 * 汇总一次保存校验的错误：
 * - 数量取错误对象的字段数（与字段上显示的红字一一对应）；
 * - 定位按画布顺序而不是对象键顺序，保证与用户看到的表单顺序一致。
 */
export function summarizeValidationErrors(
  form: FormConfig,
  errors: Record<ID, string>,
): ValidationFeedback {
  const count = Object.keys(errors).length;
  if (count === 0) {
    return { count: 0, firstFieldId: null, anchorId: null, message: null };
  }
  const firstFieldId = firstErrorFieldId(form, errors) ?? null;
  return {
    count,
    firstFieldId,
    anchorId: firstFieldId ? `${FIELD_ANCHOR_PREFIX}${firstFieldId}` : null,
    message: `有 ${count} 项未通过校验，请按提示修正后重新保存`,
  };
}
