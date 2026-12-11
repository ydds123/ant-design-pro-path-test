/**
 * 保存记录时的日期比较校验（PRD 5.4 VR-01、VR-02）。
 * 用服务端业务时区当前时间调用同一份纯函数，结果作为字段错误。
 */
import { nowStr } from '../../time';
import { checkDateCompare } from '../dateCompare';
import type { SaveRule } from './types';

export const dateCompareRule: SaveRule = (ctx) => ({
  fieldErrors: checkDateCompare(ctx.form, ctx.values, nowStr()),
});
