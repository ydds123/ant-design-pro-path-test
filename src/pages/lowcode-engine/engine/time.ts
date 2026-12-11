import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { BUSINESS_TZ } from './constants';
import type { DateTimeStr } from './types';

dayjs.extend(utc);
dayjs.extend(timezone);

/** 业务时区（Asia/Shanghai）下的当前时间，格式 YYYY-MM-DD HH:mm:ss。 */
export function nowStr(): DateTimeStr {
  return dayjs().tz(BUSINESS_TZ).format('YYYY-MM-DD HH:mm:ss');
}

/** 按业务时区解析时间字符串。 */
export function parseBiz(value: DateTimeStr) {
  return dayjs.tz(value, BUSINESS_TZ);
}
