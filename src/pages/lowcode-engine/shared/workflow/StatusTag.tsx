import { Tag } from 'antd';
import type { WorkflowStatusKey } from '../../engine/types';
import { DASH } from '../format';
import { statusTagOf } from './status';

export interface StatusTagProps {
  status: WorkflowStatusKey | null | undefined;
}

/** 记录流程状态标签：六种状态的颜色与文字来自 statusTagOf，空值显示「—」。 */
export default function StatusTag({ status }: StatusTagProps) {
  const info = statusTagOf(status);
  if (!info) {
    return <span>{DASH}</span>;
  }
  return <Tag color={info.color}>{info.label}</Tag>;
}
