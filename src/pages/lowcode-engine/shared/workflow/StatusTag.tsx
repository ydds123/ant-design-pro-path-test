import { Tag } from 'antd';
import type { ID, OptionSource } from '../../engine/types';
import { DASH } from '../format';
import { statusTagOf } from './status';

export interface StatusTagProps {
  status: ID | null | undefined;
  /** 平台状态字典列表；不传时按默认字典兜底 */
  optionSources?: OptionSource[];
  /** 台账的状态字典 id（workflow.statusSourceId） */
  statusSourceId?: ID;
}

/** 记录流程状态标签：文字与颜色来自状态字典，空值显示「—」。 */
export default function StatusTag({
  status,
  optionSources,
  statusSourceId,
}: StatusTagProps) {
  const info = statusTagOf(status, optionSources, statusSourceId);
  if (!info) {
    return <span>{DASH}</span>;
  }
  return <Tag color={info.color}>{info.label}</Tag>;
}
