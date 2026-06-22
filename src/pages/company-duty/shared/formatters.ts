import dayjs from 'dayjs';

const RAW_DATE_TIME_FORMAT = 'YYYYMMDDHHmmss';
const DISPLAY_DATE_TIME_FORMAT = 'YYYY-MM-DD HH:mm:ss';

export const formatDateTime = (value?: string) => {
  if (!value) {
    return '-';
  }

  const parsed = dayjs(value, RAW_DATE_TIME_FORMAT, true);
  if (parsed.isValid()) {
    return parsed.format(DISPLAY_DATE_TIME_FORMAT);
  }

  const fallback = dayjs(value);
  return fallback.isValid() ? fallback.format(DISPLAY_DATE_TIME_FORMAT) : value;
};

export const toRawDateTime = (value: string | dayjs.Dayjs) => dayjs(value).format(RAW_DATE_TIME_FORMAT);
