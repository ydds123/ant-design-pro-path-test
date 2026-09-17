/**
 * 人员定位数据看板 —— 通用展示组件
 *
 * 这些组件只负责「把传进来的数字画出来」，不做任何取数或换算。
 * 图表部分统一走 ECharts（见 ./chart.tsx），这里只放卡片外壳、
 * 环比标签、排名列表这类非图表元素。
 */

import { InfoCircleOutlined } from '@ant-design/icons';
import { Card, Tooltip, theme } from 'antd';
import { createStyles } from 'antd-style';
import {
  type CSSProperties,
  createContext,
  type FC,
  Fragment,
  type ReactNode,
  useContext,
} from 'react';
import { PRESET } from './palette';

/**
 * 「这张图是哪张图」的作用域通道：PanelCard 声明，里面的 Chart 取用。
 * 这样面板只需在标题旁写一个 scope，不必给每个 <Chart> 单独传参，
 * 而 scope→明细条件的翻译只存在于 drilldown 一处。
 */
export const ChartScopeContext = createContext<string | null>(null);
export const useChartScope = () => useContext(ChartScopeContext);

const useStyles = createStyles(({ token }) => ({
  panelCard: {
    height: '100%',
    '& .ant-card-head': {
      minHeight: 46,
      paddingInline: 16,
    },
    // 图例挪到标题行后，窄卡片上标题和它会挤在一起：允许换行，图例整块落到第二行，
    // 标题保持原宽度不被压扁
    '& .ant-card-head-wrapper': {
      flexWrap: 'wrap',
      rowGap: 2,
    },
    '& .ant-card-head-title': {
      paddingBlock: 10,
      flex: '0 1 auto',
    },
    '& .ant-card-body': {
      padding: 16,
    },
  },
  titleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 15,
    fontWeight: 600,
  },
  titleIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 17,
    flex: '0 0 auto',
  },
  metricIcon: {
    flex: '0 0 auto',
    width: 44,
    height: 44,
    borderRadius: 14,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 22,
  },
  /** KPI 小卡：浅灰底 + 圆角，独立成块 */
  kpiTile: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    background: `color-mix(in srgb, ${token.colorBgLayout} 80%, transparent)`,
    borderRadius: 10,
    padding: '12px 14px',
    // 卡片自己作为容器：窄到这个程度时数字换小字号，见下面的 @container
    containerType: 'inline-size',
    /**
     * 卡片是可点的（下钻），悬停按 antd 卡片那一套来：**冷灰阴影 + 轻微上浮**，底色不动。
     * 之前在灰底上再压深一档，整块发闷、像被按下去；阴影+上浮才是「浮起来、可以点」的语言。
     * 阴影直接用 antd 的 boxShadowSecondary（三层叠加的冷灰，和 hoverable 卡片的抬升同源），
     * 位移只走 transform，不动布局属性；只过渡这两样，不用 transition: all。
     */
    transitionProperty: 'transform, box-shadow',
    transitionDuration: '150ms',
    transitionTimingFunction: 'ease-out',
    '@media (hover: hover) and (pointer: fine)': {
      '&:hover': {
        boxShadow: token.boxShadowSecondary,
        transform: 'translateY(-2px)',
      },
    },
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
    },
    // 减少动态效果时只保留阴影，不做位移
    '@media (prefers-reduced-motion: reduce) and (hover: hover) and (pointer: fine)':
      {
        '&:hover': {
          transform: 'none',
        },
      },
  },
  kpiTitle: {
    fontSize: 12,
    lineHeight: 1.3,
    color: token.colorTextSecondary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  kpiValue: {
    fontSize: 32,
    fontWeight: 700,
    lineHeight: 1.2,
    fontVariantNumeric: 'tabular-nums',
    // 1544px 视口下每张卡只有约 120px，「1,268」用 32px 会顶穿卡片；
    // 按卡片自身宽度分级降字号，而不是靠断点猜窗口宽度。
    '@container (max-width: 170px)': { fontSize: 24 },
    '@container (max-width: 138px)': { fontSize: 20 },
  },
  // 图例项：视觉仍是一行文字，命中区用伪元素撑到 40px 以上（桌面下限），
  // 横向各让 6px，正好吃掉 12px 的 itemGap，相邻两项只相接、不重叠。
  legendItem: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: 0,
    border: 0,
    background: 'none',
    font: 'inherit',
    color: token.colorTextSecondary,
    whiteSpace: 'nowrap',
    transitionProperty: 'color, transform',
    transitionDuration: '150ms',
    transitionTimingFunction: 'ease-out',
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: '-12px -6px',
    },
    // 触屏点一下会先触发 hover 态，所以 hover 样式只在真正的指针设备上生效
    '@media (hover: hover) and (pointer: fine)': {
      '&:hover': {
        color: token.colorText,
      },
    },
    '&:active': {
      transform: 'scale(0.97)',
    },
    '&:focus-visible': {
      outline: `3px solid ${token.colorPrimaryBorder}`,
      outlineOffset: 2,
      borderRadius: 4,
    },
    // 尊重系统的「减少动态效果」：保留颜色反馈，去掉缩放与过渡
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
      '&:active': {
        transform: 'none',
      },
    },
  },
  donutWrap: {
    position: 'relative',
    width: '100%',
  },
  donutCenter: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  donutCenterValue: {
    fontSize: 26,
    fontWeight: 700,
    lineHeight: 1.1,
    color: token.colorTextHeading,
  },
  donutCenterLabel: {
    fontSize: 12,
    color: token.colorTextSecondary,
    marginTop: 2,
  },
  hintIcon: {
    // 图标本体只有 13px，点不中：用伪元素把命中区撑到 ~29px
    // （再往左会盖住标题文字，右侧没东西，所以左右各 8px 是上限）
    position: 'relative',
    fontSize: 13,
    color: token.colorTextTertiary,
    cursor: 'help',
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: '-8px',
    },
    '&:hover': {
      color: token.colorTextSecondary,
    },
    '&:focus-visible': {
      outline: `2px solid ${token.colorPrimaryBorder}`,
      outlineOffset: 2,
      borderRadius: 3,
    },
  },
  hintPanel: {
    display: 'block',
  },
  hintList: {
    display: 'grid',
    gridTemplateColumns: 'auto auto',
    columnGap: 14,
    rowGap: 3,
  },
  hintAction: {
    // 两列靠明度分层，不写死颜色：气泡是深色的，正文色由 antd 给，
    // 这里只调不透明度，换主题（含暗色模式）都不用跟着改。
    opacity: 0.72,
  },
  hintGesture: {
    whiteSpace: 'nowrap',
  },
}));

/**
 * 标题栏最右侧的提示图标：hover 展开这张图支持的手势。
 *
 * 常驻显示，不跟数据窗口联动——按时间粒度决定显不显示，会在切粒度时忽隐忽现，
 * 反而像是出了 bug；说明文案本身对「当前有没有滚动条」也不敏感。
 */
export const PanelHint: FC<{
  /** 该类图表支持的操作，按「动作 | 手势」两列排 */
  items: [action: string, gesture: string][];
}> = ({ items }) => {
  const { styles } = useStyles();
  return (
    <Tooltip
      // 键盘聚焦也要能看到说明：只挂 hover 的话，Tab 到这个图标等于撞上一个死焦点
      trigger={['hover', 'focus']}
      title={
        <span className={styles.hintList}>
          {items.map(([action, gesture]) => (
            <Fragment key={action}>
              <span className={styles.hintAction}>{action}</span>
              <span className={styles.hintGesture}>{gesture}</span>
            </Fragment>
          ))}
        </span>
      }
    >
      <InfoCircleOutlined
        className={styles.hintIcon}
        tabIndex={0}
        aria-label="操作说明"
      />
    </Tooltip>
  );
};

/** 面板卡片：统一标题栏（色块图标 + 标题 + 右侧口径标签 + 提示） */
export const PanelCard: FC<{
  title: ReactNode;
  icon?: ReactNode;
  iconColor?: string;
  extra?: ReactNode;
  /** 该类图表的操作提示，紧跟在标题后面常驻显示 */
  hintItems?: [action: string, gesture: string][];
  /** 下钻作用域；声明后卡片里的图表即可点击下钻 */
  scope?: string;
  style?: CSSProperties;
  children: ReactNode;
}> = ({
  title,
  icon,
  iconColor = PRESET.blue,
  extra,
  hintItems,
  scope,
  style,
  children,
}) => {
  const { styles } = useStyles();
  return (
    <Card
      className={styles.panelCard}
      style={style}
      variant="borderless"
      title={
        <span className={styles.titleWrap}>
          {icon ? (
            <span className={styles.titleIcon} style={{ color: iconColor }}>
              {icon}
            </span>
          ) : null}
          {title}
          {hintItems ? <PanelHint items={hintItems} /> : null}
        </span>
      }
      extra={extra}
    >
      <ChartScopeContext.Provider value={scope ?? null}>
        {children}
      </ChartScopeContext.Provider>
    </Card>
  );
};

/**
 * 卡片头部用的图例。
 *
 * 图例原先画在 ECharts 画布里，会占掉画布顶部约 28px——chartPresentation 按图例
 * 行数抬高 grid.top，绘图区因此变矮。放到卡片头部后这段高度全部还给绘图区，
 * 也更贴近「标题行放图例」的常见后台图表版式。
 */
export const ChartLegend: FC<{
  items: { name: string; color: string }[];
  /**
   * 标记形状。折线图传 'line'（图元是线段），柱状/饼图用默认 'circle'。
   * 这个区分原本由画布图例的 `icon: 'rect'` + `itemWidth 16 / itemHeight 3` 表达，
   * 图例搬到 DOM 后得自己带上，否则同一条系列会出现「头部圆点、提示框横条」的不一致。
   */
  icon?: 'line' | 'circle';
  /** 文案字号；默认 14，全站图例统一这个值 */
  fontSize?: number;
  /** 被点掉的系列名 */
  hidden?: string[];
  /** 点击切换系列显示；不传则图例只读 */
  onToggle?: (name: string) => void;
}> = ({ items, icon = 'circle', fontSize = 14, hidden = [], onToggle }) => {
  const { token } = theme.useToken();
  const { styles } = useStyles();
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: '2px 12px',
      }}
    >
      {items.map((item) => (
        <button
          key={item.name}
          type="button"
          aria-pressed={!hidden.includes(item.name)}
          onClick={onToggle ? () => onToggle(item.name) : undefined}
          className={styles.legendItem}
          style={{
            fontSize,
            lineHeight: `${fontSize + 5}px`,
            cursor: onToggle ? 'pointer' : 'default',
            opacity: hidden.includes(item.name) ? 0.45 : 1,
          }}
        >
          <span
            style={{
              width: icon === 'line' ? 12.8 : 8,
              height: icon === 'line' ? 2.4 : 8,
              borderRadius: icon === 'line' ? 1.2 : '50%',
              flex: '0 0 auto',
              background: hidden.includes(item.name)
                ? token.colorTextQuaternary
                : item.color,
            }}
          />
          {item.name}
        </button>
      ))}
    </div>
  );
};

/**
 * 指标卡（KPI 小卡）。
 * 结构与原型一致：左侧大号圆角图标块 + 右侧「标题 / 数值」。
 * 数值刻意用深色而不是状态色——状态由图标色表达，数字再染色会削弱可读性。
 * 所有卡片共用同一字号，不做按位数缩放（那样第一张卡的数字会明显小一圈）。
 * 不放环比、不放走势线：卡面只保留「当前值」这一个信息。
 */
export const MetricStat: FC<{
  title: string;
  value: number;
  suffix?: string;
  precision?: number;
  color?: string;
  /** 左侧图标块里的图标；不传则不渲染图标块 */
  icon?: ReactNode;
  /** 传了就变成可下钻的指标卡（鼠标手型 + 键盘可达） */
  onClick?: () => void;
}> = ({ title, value, suffix, precision = 0, color, icon, onClick }) => {
  const { styles } = useStyles();
  const { token } = theme.useToken();
  const tint = color
    ? `color-mix(in srgb, ${color} 12%, ${token.colorBgContainer})`
    : undefined;
  const text = value.toFixed(precision).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return (
    <div
      className={styles.kpiTile}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {icon ? (
          <span
            className={styles.metricIcon}
            style={{ background: tint, color }}
            aria-hidden
          >
            {icon}
          </span>
        ) : null}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className={styles.kpiTitle} title={title}>
            {title}
          </div>
          <div
            className={styles.kpiValue}
            style={{ color: token.colorTextHeading }}
          >
            {text}
            {suffix ? (
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  marginLeft: 2,
                  color: token.colorTextSecondary,
                }}
              >
                {suffix}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

/** 环形图中心内容（叠在图表上方） */
export const DonutCenter: FC<{ value: number; label: string }> = ({
  value,
  label,
}) => {
  const { styles } = useStyles();
  return (
    <div className={styles.donutCenter}>
      <span className={styles.donutCenterValue}>
        {value.toLocaleString('en-US')}
      </span>
      <span className={styles.donutCenterLabel}>{label}</span>
    </div>
  );
};

export { useStyles };
