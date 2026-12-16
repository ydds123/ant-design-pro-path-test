import { APP_PHONE_SCREEN_ID } from './PhoneFrame';

/**
 * APP 浮层的挂载容器：手机外框内的屏幕层。
 * Q05：所有弹窗、底部面板都传这个 getContainer，保证显示在手机外框内。
 * 外框尚未挂载（例如测试环境直接渲染独立组件）时退回 document.body。
 */
export function getPhoneContainer(): HTMLElement {
  return document.getElementById(APP_PHONE_SCREEN_ID) ?? document.body;
}
