import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FireOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { Area, Column, Line, Pie } from '@ant-design/plots';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  App,
  theme as antdTheme,
  Button,
  Card,
  Progress,
  Space,
  Statistic,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { createStyles } from 'antd-style';
import type {
  CSSProperties,
  FC,
  MouseEvent,
  ReactElement,
  ReactNode,
  TouchEvent,
} from 'react';
import { Children, forwardRef, isValidElement, useMemo, useState } from 'react';
import type { Layout } from 'react-grid-layout';
import {
  getBreakpointFromWidth,
  getColsFromBreakpoint,
  Responsive,
  useContainerWidth,
} from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

/** 布局持久化 key */
const STORAGE_KEY = 'grid-dashboard:layouts';

/** 响应式断点与列数（与 Responsive 组件共用） */
const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };
const COLS = { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 };
const MARGIN_X = 16;
const PADDING_X = 16;

/**
 * 默认布局：为每个断点显式提供布局（RGL 自动生成的降级布局只做"截断+压实"，会打乱排布）。
 * lg 12 列 / md 10 列 / sm 6 列 / xs 4 列
 */
const DEFAULT_LAYOUTS: Layouts = {
  lg: [
    { i: 'stat-alarm', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-online', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-pending', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-safety', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'chart-line', x: 0, y: 2, w: 8, h: 4, minW: 4, minH: 3 },
    { i: 'chart-pie', x: 8, y: 2, w: 4, h: 4, minW: 3, minH: 3 },
    { i: 'chart-column', x: 0, y: 6, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'chart-area', x: 6, y: 6, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'list-alarm', x: 0, y: 10, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'guide', x: 6, y: 10, w: 6, h: 4 },
  ],
  md: [
    { i: 'stat-alarm', x: 0, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-online', x: 2, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-pending', x: 4, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-safety', x: 6, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'chart-line', x: 0, y: 2, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'chart-pie', x: 6, y: 2, w: 4, h: 4, minW: 3, minH: 3 },
    { i: 'chart-column', x: 0, y: 6, w: 5, h: 4, minW: 4, minH: 3 },
    { i: 'chart-area', x: 5, y: 6, w: 5, h: 4, minW: 4, minH: 3 },
    { i: 'list-alarm', x: 0, y: 10, w: 5, h: 4, minW: 4, minH: 3 },
    { i: 'guide', x: 5, y: 10, w: 5, h: 4 },
  ],
  sm: [
    { i: 'stat-alarm', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-online', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-pending', x: 0, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'stat-safety', x: 3, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'chart-line', x: 0, y: 4, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'chart-pie', x: 0, y: 8, w: 3, h: 4, minW: 3, minH: 3 },
    { i: 'chart-column', x: 3, y: 8, w: 3, h: 4, minW: 3, minH: 3 },
    { i: 'chart-area', x: 0, y: 12, w: 3, h: 4, minW: 3, minH: 3 },
    { i: 'list-alarm', x: 3, y: 12, w: 3, h: 4, minW: 3, minH: 3 },
    { i: 'guide', x: 0, y: 16, w: 6, h: 4 },
  ],
  xs: [
    { i: 'stat-alarm', x: 0, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-online', x: 2, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-pending', x: 0, y: 2, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'stat-safety', x: 2, y: 2, w: 2, h: 2, minW: 2, minH: 2 },
    { i: 'chart-line', x: 0, y: 4, w: 4, h: 4, minW: 4, minH: 3 },
    { i: 'chart-pie', x: 0, y: 8, w: 4, h: 3, minW: 3, minH: 3 },
    { i: 'chart-column', x: 0, y: 11, w: 4, h: 4, minW: 4, minH: 3 },
    { i: 'chart-area', x: 0, y: 15, w: 4, h: 4, minW: 4, minH: 3 },
    { i: 'list-alarm', x: 0, y: 19, w: 4, h: 4, minW: 4, minH: 3 },
    { i: 'guide', x: 0, y: 23, w: 4, h: 4 },
  ],
};

type Layouts = Record<string, Layout>;

const ALARM_LIST = [
  {
    code: 'ALM-2026-0001',
    area: '滨江厂区 · 3#反应釜',
    level: '紧急',
    color: 'red',
    time: '14:32',
  },
  {
    code: 'ALM-2026-0002',
    area: '西湖变电所 · 2#主变',
    level: '严重',
    color: 'orange',
    time: '14:05',
  },
  {
    code: 'ALM-2026-0003',
    area: '余杭仓库 · 温湿度超限',
    level: '警告',
    color: 'gold',
    time: '13:47',
  },
  {
    code: 'ALM-2026-0004',
    area: '上城工地 · 人员越界',
    level: '提示',
    color: 'blue',
    time: '12:20',
  },
  {
    code: 'ALM-2026-0005',
    area: '萧山码头 · 设备离线',
    level: '警告',
    color: 'gold',
    time: '11:58',
  },
];

const GUIDE_TIPS = [
  '按住卡片「标题栏」拖拽可移动位置；水平移动会推挤相邻卡片',
  '垂直方向遵循 RGL 压实规则：落入被占空间时会回弹到上方空闲位置',
  '拖拽卡片「右下角」手柄可调整大小，受最小/最大尺寸约束',
  '布局自动保存到 localStorage，刷新页面后仍会保留；「重置布局」恢复默认',
  '右上角开关可切换「可编辑 / 只读」模式',
  '基于 react-grid-layout v2（TypeScript 重写版）实现',
];

const useStyles = createStyles(() => ({
  gridWrap: {
    minHeight: 480,
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  card: {
    height: '100%',
    '&.editable .ant-card-head': {
      cursor: 'move',
    },
    '& .ant-card-head': {
      userSelect: 'none',
    },
  },
  statCell: {
    padding: '8px 0',
  },
  progressBox: {
    marginTop: 12,
  },
}));

interface GridCardProps {
  title: ReactNode;
  extra?: ReactNode;
  /** 是否允许拖拽（控制标题栏鼠标样式） */
  editable?: boolean;
  className?: string;
  style?: CSSProperties;
  onMouseDown?: (e: MouseEvent) => void;
  onMouseUp?: (e: MouseEvent) => void;
  onTouchEnd?: (e: TouchEvent) => void;
  children?: ReactNode;
}

/**
 * 网格卡片：antd Card 的 RGL 包装。
 * RGL 会向子元素注入 style / className / 拖拽事件，必须透传并 forwardRef。
 *
 * 注意：react-resizable v3 会把缩放手柄作为额外的 children 追加到子组件上，
 * 必须把手柄拆出来渲染在 Card 之外（否则会掉进 Card body 里，
 * 导致 RGL 的 `.react-grid-item > .react-resizable-handle` 样式规则全部失效）。
 */
const isRglResizeHandle = (child: ReactNode): child is ReactElement =>
  isValidElement(child) &&
  typeof child.key === 'string' &&
  // Children.toArray 会给 key 加 `.$` 前缀（如 `.$resizableHandle-se`）
  child.key.includes('resizableHandle');

const GridCard = forwardRef<HTMLDivElement, GridCardProps>(
  (
    {
      title,
      extra,
      editable = true,
      children,
      className,
      style,
      onMouseDown,
      onMouseUp,
      onTouchEnd,
    },
    ref,
  ) => {
    const { styles, cx } = useStyles();
    const kids = Children.toArray(children);
    const content = kids.filter((child) => !isRglResizeHandle(child));
    const handles = kids.filter(isRglResizeHandle);
    return (
      <div
        ref={ref}
        style={style}
        className={cx(styles.card, editable && 'editable', className)}
        onMouseDown={onMouseDown}
        onMouseUp={onMouseUp}
        onTouchEnd={onTouchEnd}
      >
        <Card
          variant="borderless"
          title={title}
          extra={extra}
          style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
          styles={{ body: { flex: 1, overflow: 'auto' } }}
        >
          {content}
        </Card>
        {handles}
      </div>
    );
  },
);

const StatCell = ({
  icon,
  title,
  value,
  suffix,
  color,
}: {
  icon: ReactNode;
  title: string;
  value: number;
  suffix?: ReactNode;
  color: string;
}) => (
  <Statistic
    title={title}
    value={value}
    suffix={suffix}
    prefix={icon}
    styles={{ content: { color } }}
  />
);

const GridDashboard: FC = () => {
  const { styles } = useStyles();
  const { token } = antdTheme.useToken();
  const { message } = App.useApp();
  const [editable, setEditable] = useState(true);
  const [gridKey, setGridKey] = useState(0);
  const [layouts, setLayouts] = useState<Layouts>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Layouts;
        if (parsed?.lg && Array.isArray(parsed.lg)) {
          return parsed;
        }
      }
    } catch {
      // 忽略解析错误，回退默认布局
    }
    return DEFAULT_LAYOUTS;
  });
  const { width, containerRef, mounted } = useContainerWidth({
    // 等容器测量完成后再渲染网格：避免图表在 initialWidth(1280) 下挂载、
    // 容器收缩后 canvas 溢出卡片（无 autoFit 时图表不会重新测量）
    measureBeforeMount: true,
  });

  // 注意：onLayoutChange 只做持久化，不要 setState 回流到 layouts prop——
  // RGL 内部自行管理交互中的布局状态，受控回流会导致缩放幅度放大、卡片位移错乱
  const handleLayoutChange = (
    _layout: Layout,
    allLayouts: Partial<Record<string, Layout>>,
  ) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(allLayouts));
  };

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setLayouts(DEFAULT_LAYOUTS);
    // 通过 remount 重置 RGL 内部布局状态
    setGridKey((k) => k + 1);
    message.success('已恢复默认布局');
  };

  // G2 图表的 autoFit 在挂载瞬间测量容器会得到错误宽度（如 904px 而非 565px），
  // 这里根据当前断点布局直接计算卡片 body 的精确宽度，显式传给图表。
  const chartWidth = (itemId: string) => {
    const bp = getBreakpointFromWidth(BREAKPOINTS, width);
    const cols = getColsFromBreakpoint(bp, COLS);
    const cellW = (width - MARGIN_X * (cols - 1) - PADDING_X * 2) / cols;
    const w = layouts[bp]?.find((l) => l.i === itemId)?.w ?? 1;
    const cardW = cellW * w + MARGIN_X * (w - 1);
    // Card body 左右内边距 24px × 2
    return Math.max(Math.round(cardW) - 48, 120);
  };

  // 图表数据（确定性示例数据，避免每次渲染变化）
  const lineData = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => ({
        x: `${i + 1}日`,
        y: 36 + Math.round(Math.sin(i / 4) * 16 + ((i * 13) % 30)),
      })),
    [],
  );
  const columnData = useMemo(
    () =>
      [
        '滨江区',
        '西湖区',
        '余杭区',
        '拱墅区',
        '上城区',
        '萧山区',
        '钱塘区',
      ].map((x, i) => ({
        x,
        y: 10 + ((i * 17) % 42),
      })),
    [],
  );
  const pieData = useMemo(
    () => [
      { x: '设备故障', y: 42 },
      { x: '环境告警', y: 28 },
      { x: '行为异常', y: 18 },
      { x: '超限越界', y: 12 },
    ],
    [],
  );
  const areaData = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        x: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][i],
        y: 82 + ((i * 11) % 16),
      })),
    [],
  );

  // 子元素按引用缓存，避免拖拽时重渲染整张图表（README 性能建议）
  const gridChildren = useMemo(
    () => [
      <GridCard key="stat-alarm" title="今日报警" editable={editable}>
        <StatCell
          icon={<FireOutlined style={{ color: token.colorError }} />}
          title="报警总数"
          value={128}
          suffix="起"
          color={token.colorError}
        />
      </GridCard>,
      <GridCard key="stat-online" title="设备在线率" editable={editable}>
        <div className={styles.statCell}>
          <Statistic
            title="在线设备占比"
            value={96.8}
            suffix="%"
            prefix={
              <ThunderboltOutlined style={{ color: token.colorPrimary }} />
            }
            styles={{ content: { color: token.colorPrimary } }}
          />
          <div className={styles.progressBox}>
            <Progress percent={96.8} size="small" status="active" />
          </div>
        </div>
      </GridCard>,
      <GridCard key="stat-pending" title="待处置事件" editable={editable}>
        <StatCell
          icon={<ClockCircleOutlined style={{ color: token.colorWarning }} />}
          title="未闭环事件"
          value={23}
          suffix="件"
          color={token.colorWarning}
        />
      </GridCard>,
      <GridCard key="stat-safety" title="安全运行" editable={editable}>
        <StatCell
          icon={
            <SafetyCertificateOutlined style={{ color: token.colorSuccess }} />
          }
          title="连续安全运行"
          value={1286}
          suffix="天"
          color={token.colorSuccess}
        />
      </GridCard>,
      <GridCard
        key="chart-line"
        title="报警趋势（近 30 日）"
        editable={editable}
      >
        <Line
          autoFit={false}
          width={chartWidth('chart-line')}
          height={280}
          data={lineData}
          xField="x"
          yField="y"
          shapeField="smooth"
          axis={{
            x: { title: false },
            y: { title: false, gridLineDash: null, gridStroke: '#ccc' },
          }}
        />
      </GridCard>,
      <GridCard key="chart-pie" title="报警类型占比" editable={editable}>
        <Pie
          autoFit={false}
          width={chartWidth('chart-pie')}
          height={260}
          radius={0.85}
          angleField="y"
          colorField="x"
          data={pieData as never}
          legend={{ color: { position: 'bottom' } }}
          label={{
            position: 'outside',
            text: (d: { x: string; y: number }) => `${d.x} ${d.y}%`,
          }}
        />
      </GridCard>,
      <GridCard key="chart-column" title="各区域报警分布" editable={editable}>
        <Column
          autoFit={false}
          width={chartWidth('chart-column')}
          height={260}
          data={columnData}
          xField="x"
          yField="y"
          axis={{
            x: { title: false },
            y: { title: false, gridLineDash: null, gridStroke: '#ccc' },
          }}
        />
      </GridCard>,
      <GridCard
        key="chart-area"
        title="处置时效（周平均达成率）"
        editable={editable}
      >
        <Area
          autoFit={false}
          width={chartWidth('chart-area')}
          height={260}
          data={areaData}
          xField="x"
          yField="y"
          shapeField="smooth"
          axis={{
            x: { title: false },
            y: { title: false, gridLineDash: null, gridStroke: '#ccc' },
          }}
        />
      </GridCard>,
      <GridCard
        key="list-alarm"
        title="最新报警"
        extra={<Tag color="red">{ALARM_LIST.length} 条</Tag>}
        editable={editable}
      >
        <div>
          {ALARM_LIST.map((item, idx) => (
            <div
              key={item.code}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                borderBottom:
                  idx < ALARM_LIST.length - 1
                    ? `1px solid ${token.colorSplit}`
                    : 'none',
              }}
            >
              <Space>
                <Tag color={item.color}>{item.level}</Tag>
                <Typography.Text strong>{item.code}</Typography.Text>
                <Typography.Text type="secondary">{item.area}</Typography.Text>
              </Space>
              <Typography.Text type="secondary">{item.time}</Typography.Text>
            </div>
          ))}
        </div>
      </GridCard>,
      <GridCard key="guide" title="使用说明" editable={editable}>
        <div>
          {GUIDE_TIPS.map((tip, idx) => (
            <div
              key={tip}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 0',
                borderBottom:
                  idx < GUIDE_TIPS.length - 1
                    ? `1px solid ${token.colorSplit}`
                    : 'none',
              }}
            >
              <CheckCircleOutlined style={{ color: token.colorSuccess }} />
              <Typography.Text>{tip}</Typography.Text>
            </div>
          ))}
        </div>
      </GridCard>,
    ],
    // width/layouts 参与依赖：容器宽度或布局变化时图表按当前断点布局重新计算宽度
    [editable, styles, token, width, layouts],
  );

  return (
    <PageContainer
      header={{
        title: '网格布局 Demo',
        subTitle:
          'react-grid-layout v2 可拖拽 / 可缩放网格看板，风格与 Ant Design Pro 保持一致',
      }}
    >
      <div className={styles.toolbar}>
        <Space>
          <Tag color="processing">react-grid-layout v2.2.4</Tag>
          <Switch
            checked={editable}
            onChange={setEditable}
            checkedChildren="可编辑"
            unCheckedChildren="只读"
          />
          <Button icon={<ReloadOutlined />} onClick={handleReset}>
            重置布局
          </Button>
        </Space>
      </div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title="操作说明"
        description="按住卡片标题栏拖拽移动（水平移动会推挤相邻卡片；垂直方向受 RGL 压实规则影响，拖入被占空间会回弹到上方空闲位置），拖拽右下角手柄调整大小；布局自动保存到 localStorage，点击「重置布局」恢复默认排布。"
      />
      <div ref={containerRef} className={styles.gridWrap}>
        {mounted && (
          <Responsive
            key={gridKey}
            width={width}
            layouts={layouts}
            breakpoints={BREAKPOINTS}
            cols={COLS}
            rowHeight={90}
            margin={[MARGIN_X, MARGIN_X]}
            dragConfig={{
              enabled: editable,
              handle: '.ant-card-head',
              cancel: '.react-resizable-handle, .ant-card-extra',
            }}
            resizeConfig={{ enabled: editable }}
            onLayoutChange={handleLayoutChange}
          >
            {gridChildren}
          </Responsive>
        )}
      </div>
    </PageContainer>
  );
};

export default GridDashboard;
