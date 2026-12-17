import { theme } from 'antd';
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

/**
 * 记录流程状态标签（契约 v2.0）：左侧圆点 + 浅底标签，
 * 文字与颜色来自状态字典（默认 os-wf-status），空值显示「—」。
 * 字典项 color 对应 antd 状态色 token，不写死色值。
 */
export default function StatusTag({
  status,
  optionSources,
  statusSourceId,
  info,
}: StatusTagProps) {
  const { token } = theme.useToken();
  const resolved =
    info !== undefined
      ? info
      : statusTagOf(status, optionSources, statusSourceId);
  if (!resolved) {
    return <span>{DASH}</span>;
  }
  const palettes: Record<StatusTagColor, ColorStyle> = {
    default: {
      dot: token.colorTextTertiary,
      background: token.colorFillQuaternary,
      border: token.colorBorderSecondary,
      text: token.colorTextSecondary,
    },
    processing: {
      dot: token.colorInfo,
      background: token.colorInfoBg,
      border: token.colorInfoBorder,
      text: token.colorInfoText,
    },
    success: {
      dot: token.colorSuccess,
      background: token.colorSuccessBg,
      border: token.colorSuccessBorder,
      text: token.colorSuccessText,
    },
    warning: {
      dot: token.colorWarning,
      background: token.colorWarningBg,
      border: token.colorWarningBorder,
      text: token.colorWarningText,
    },
    error: {
      dot: token.colorError,
      background: token.colorErrorBg,
      border: token.colorErrorBorder,
      text: token.colorErrorText,
    },
  };
  const palette = palettes[resolved.color] ?? palettes.default;
  const style: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '0 8px',
    borderRadius: 6,
    background: palette.background,
    border: `1px solid ${palette.border}`,
    color: palette.text,
    fontSize: 13,
    lineHeight: '22px',
    whiteSpace: 'nowrap',
    flex: '0 0 auto',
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
