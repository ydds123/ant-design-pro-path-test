import type { CSSProperties } from 'react';
import type { ID, OptionSource } from '../../engine/types';
import { DASH } from '../format';
import { type StatusTagColor, type StatusTagInfo, statusTagOf } from './status';

export interface StatusTagProps {
  status: ID | null | undefined;
  /** 平台状态字典列表；不传时按默认字典兜底 */
  optionSources?: OptionSource[];
  /** 台账的状态字典 id（workflow.statusSourceId） */
  statusSourceId?: ID;
  /** 直接给已解析的字典项信息（集中页行数据已带 label/color） */
  info?: StatusTagInfo | null;
}

interface ColorStyle {
  dot: string;
  background: string;
  border: string;
  text: string;
}

const COLOR_STYLES: Record<StatusTagColor, ColorStyle> = {
  default: {
    dot: '#8c8c8c',
    background: '#f5f5f5',
    border: '#e5e5e5',
    text: 'rgba(0, 0, 0, 0.65)',
  },
  processing: {
    dot: '#1677ff',
    background: '#e6f4ff',
    border: '#bae0ff',
    text: '#0958d9',
  },
  success: {
    dot: '#52c41a',
    background: '#f6ffed',
    border: '#b7eb8f',
    text: '#389e0d',
  },
  warning: {
    dot: '#fa8c16',
    background: '#fff7e6',
    border: '#ffd591',
    text: '#d46b08',
  },
  error: {
    dot: '#ff4d4f',
    background: '#fff2f0',
    border: '#ffccc7',
    text: '#cf1322',
  },
};

/**
 * 记录流程状态标签（契约 v2.0）：左侧圆点 + 浅底标签，
 * 文字与颜色来自状态字典（默认 os-wf-status），空值显示「—」。
 */
export default function StatusTag({
  status,
  optionSources,
  statusSourceId,
  info,
}: StatusTagProps) {
  const resolved =
    info !== undefined
      ? info
      : statusTagOf(status, optionSources, statusSourceId);
  if (!resolved) {
    return <span>{DASH}</span>;
  }
  const palette = COLOR_STYLES[resolved.color] ?? COLOR_STYLES.default;
  const style: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '1px 10px',
    borderRadius: 6,
    background: palette.background,
    border: `1px solid ${palette.border}`,
    color: palette.text,
    fontSize: 13,
    lineHeight: '20px',
    whiteSpace: 'nowrap',
  };
  return (
    <span style={style}>
      <span
        aria-hidden="true"
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: palette.dot,
          display: 'inline-block',
          flex: '0 0 auto',
        }}
      />
      {resolved.label}
    </span>
  );
}
