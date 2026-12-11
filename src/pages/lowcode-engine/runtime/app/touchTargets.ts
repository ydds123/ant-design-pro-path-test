/**
 * APP 页面触控目标尺寸（R2-D A-03）。
 *
 * 触控规则只在 APP 模拟器内执行：可点控件不小于 44×44（emil-mobile-native、
 * emil-touch-and-accessibility 的移动端最小可点区域）。桌面端页面沿用 antd 默认尺寸。
 */
import type { CSSProperties } from 'react';

/** 移动端最小可点区域（px） */
export const TOUCH_SIZE = 44;

/** 图标按钮：撑满 44×44 的方形热区 */
export const ICON_BUTTON_STYLE: CSSProperties = {
  width: TOUCH_SIZE,
  height: TOUCH_SIZE,
};

/** 文字按钮：高度 44，宽度随内容（不低于 44） */
export const TEXT_BUTTON_STYLE: CSSProperties = {
  minWidth: TOUCH_SIZE,
  height: TOUCH_SIZE,
};

/** 底部主/次操作按钮：整行 44 高 */
export const BLOCK_BUTTON_STYLE: CSSProperties = {
  height: TOUCH_SIZE,
};
