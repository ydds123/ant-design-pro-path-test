/**
 * 明细下钻弹窗。
 *
 * 看板上每个视觉对象（柱 / 点 / 扇区 / 指标卡）点击后都走这里：
 *   「图上的对象」→「源表 + 一组条件」→ 同一个查询弹窗。
 *
 * 弹窗里的条件就是看板筛选的超集，全部可改可删。这条是刻意的：用户必须一眼
 * 看懂「为什么只有这些数据」，也要能就地放宽——否则下钻就成了一次性的黑盒。
 */
import {
  App,
  Button,
  DatePicker,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Table,
  theme,
} from 'antd';
import { createStyles } from 'antd-style';
import dayjs from 'dayjs';
import {
  createContext,
  type FC,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useContext,
  useMemo,
  useState,
} from 'react';
import { BATTERY_LEVELS, GATHER_LEVELS } from './aggregate';
import {
  alarmDetailFields,
  alarmExportColumns,
  alarmFilterMeta,
  alarmMainColumns,
  areaFacetUnit,
  type BatteryBucket,
  type DetailColumn,
  type DetailFilter,
  type DrilldownRequest,
  type DrilldownScope,
  initialDetailFilter,
  KEYWORD_FIELDS,
  LOW_DURATION_OPTIONS,
  type LowDurationBucket,
  positionColumns,
  positionExportColumns,
  queryAlarms,
  queryPositions,
  sameDetailFilter,
  translate,
} from './detail';
import {
  alarmFacetCounts,
  countBy,
  FACET_POPUP,
  type FacetOption,
  FacetOptionContent,
  facetOptions,
  positionFacetCounts,
} from './facets';
import { tagTextColor } from './palette';
import type {
  AlarmRecord,
  DashboardConfig,
  PersonPositionRecord,
} from './types';
import { downloadDetailXlsx } from './xlsx';

/** 图表只需声明「我是哪张图」，条件翻译表在 detail.ts（纯逻辑，可单测） */
export type { DrilldownScope };

export interface DrilldownCaller {
  /** 图表用：把「哪张图 + 点到谁」翻译成条件后开弹窗 */
  // 参数类型直接取自 translate：加一个字段（如趋势的桶区间 from/to）不必两处改
  byScope: (
    scope: DrilldownScope,
    params: Parameters<typeof translate>[1],
  ) => void;
  /** 指标卡用：条件本来就明确，直接给请求 */
  open: (request: DrilldownRequest) => void;
}

const drilldownContext = createContext<DrilldownCaller | null>(null);

/** 图表 / 指标卡用它打开明细弹窗 */
export const useDrilldown = () => useContext(drilldownContext);

const { RangePicker } = DatePicker;

/** 展开行的分组顺序：照着处理链路读 */
const ALARM_PHASES = ['确认', '处理', '消警'] as const;

/**
 * 展开行里「时间 / 时长」类的字段：钉到第 3 列。
 * 这样「确认时间 / 处理时间 / 处理时长 / 自动消警时间」落进同一列，
 * 四个时间戳上下对齐，一眼能比出时间差——散在第一、二列就比不了了。
 */
const EXPAND_TIME_FIELDS = new Set(['handle', 'autoClear']);

const useStyles = createStyles(({ css, token }) => ({
  /**
   * 明细表的排版。只留「antd 没有声明、因此不会打架」的几条。
   *
   * 字号和内边距**故意不写**：`.acss-xxx .ant-table` 与 antd 自己的
   * `.ant-table-wrapper .ant-table` 特异度相同（都是 0,2,0），而 antd 的表格样式
   * 在 Table 挂载时才注入、排在我们后面，平局按顺序判它赢——写 12px 也不生效，
   * 实测渲染始终是 14px、单元格 8px 内边距。列宽就是按 14px 配的。
   * （哪天真要压到 12px，得把选择器提到 `.acss-xxx.acss-xxx .ant-table` 才抢得过。）
   *
   * 留下的三条都实测生效：数字等宽（扫列时不跳）、表头不加粗（默认 600 会把
   * 表头变成一堵墙）、表头背景透明（跟卡片白底连成一片）。
   */
  detailTable: css`
    .ant-table {
      font-variant-numeric: tabular-nums;
    }
    .ant-table-thead > tr > th {
      font-weight: 500;
      // 表头要有底色：整张表都是白底时，表头和数据行只靠字重区分，滚起来容易看串行
      background: ${token.colorFillAlter};
    }
    .ant-table-tbody > tr > td {
      line-height: 1.5;
    }
  `,
  /** 单元格文字：限宽后换行，绝不截断 */
  cellText: css`
    white-space: normal;
    overflow-wrap: break-word;
  `,
  /**
   * 枚举值的标签。底色和描边由列的语义色派生（在行内 style 里按 10% / 20%
   * 透明度拼出来），没给颜色的走中性灰——这样「状态类」有颜色、「分类类」低调。
   * 不给 white-space: nowrap：长一点的部门名宁可折行，也不截断。
   */
  cellTag: css`
    display: inline-block;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: 4px;
    line-height: 20px;
    background: ${token.colorFillTertiary};
    color: ${token.colorTextSecondary};
    /* 标签一律不折行：折成两行的胶囊很难看。列宽按最长取值留够（见各列 width） */
    white-space: nowrap;
  `,
  /**
   * 展开区的排版：按处理链路分组，一组一行。
   * 确认一行、处理一行、消警一行——不是把 11 个字段摊平，而是照着业务顺序读。
   * 「报警内容」那个长文本单独占一行，跨满整宽。
   */
  expandBody: css`
    display: flex;
    flex-direction: column;
    padding: 2px 0;
    /*
     * 缩进到「报警时间」列的起点（实测 x ≈ 404）。
     * 展开块原本贴着表格左缘，「确认 / 处理 / 消警」正好落在展开图标的槽里，
     * 读起来像图标的标签而不是这一行的下一层内容。
     * 44 = 展开列宽 51 − 单元格内边距 8，取整；用逻辑属性，方向翻转也不会错。
     */
    padding-inline-start: 44px;
  `,
  expandRow: css`
    display: grid;
    grid-template-columns: 56px 1fr;
    gap: 4px 12px;
    align-items: baseline;
    padding: 5px 0;
  `,
  expandPhase: css`
    font-weight: 500;
  `,
  expandFields: css`
    display: grid;
    /*
     * 三列各按自己的内容定宽，不等宽、也不铺满整行。
     *
     * ① 不能三个 1fr：每组「标签 + 值」只占 134–230px，1fr 会把轨道撑到 331px，
     *    组与组之间空出 240px——比组间距（20px）大一个数量级，也比下一行（31px）
     *    远得多，邻近性反过来，眼睛会先跳到下一行。
     * ② 也不能三列等宽：中间那列只装「确认人 / 处理人」这类 134px 的内容，
     *    260px 的轨道里就常年空着 126px，看着像个洞。
     * 所以各列按自己最宽的那一格定（数值见下面），整个展开区从 820px 收到 630px，
     * 空着的那格也跟着收到最小。留一点富余，宁可列宽一点，也别让值折行。
     */
    grid-template-columns:
      minmax(0, 200px) /* 状态/说明：6em 标签盒 + 8px + 最长值（处理说明 7 个字 = 98px） */
      minmax(0, 150px) /* 某某人：标签盒 + 8px + 人名（3–4 个字 = 42–56px） */
      minmax(0, 240px) /* 时间/时长：标签盒 + 8px + 19 位时间戳 = 230px */;
    gap: 4px 20px;
  `,
  expandField: css`
    display: flex;
    gap: 8px;
    min-width: 0;
  `,
  expandLabel: css`
    flex: none;
    /*
     * 定宽标签盒，让同一列的值有同一个左边缘。
     * 6em = 最长的标签「自动消警时间」（6 个汉字）。
     * 不定宽的话值会随标签长度往右漂：确认人 3 个字、处理时长 4 个、自动消警时间 6 个，
     * 一列里的值能差出 42px。nowrap 是配套的——标签宁可变宽，也不许折行。
     */
    min-width: 6em;
    white-space: nowrap;
    opacity: 0.65;
  `,
  /** 「时间 / 时长」那一列：钉到第 3 列（见 EXPAND_TIME_FIELDS） */
  expandFieldTime: css`
    grid-column: 3;
  `,
  /**
   * 分页部件的排列顺序：总数 → 每页条数 → 页码 → 跳页。
   *
   * antd 默认把「每页条数 + 跳页」包在一个 .ant-pagination-options 里整体排在
   * 页码之后，直接改 order 会把跳页也一起拖到前面。这里用 display: contents
   * 把那层容器拆掉，让两个子项各自成为分页容器的 flex 子项，才能各排各的。
   */
  pagination: css`
    .ant-pagination-options {
      display: contents;
    }
    .ant-pagination-total-text {
      order: 0;
    }
    .ant-pagination-options-size-changer {
      order: 1;
    }
    .ant-pagination-prev,
    .ant-pagination-item,
    .ant-pagination-next,
    .ant-pagination-jump-prev,
    .ant-pagination-jump-next {
      order: 2;
    }
    .ant-pagination-options-quick-jumper {
      order: 3;
    }
  `,
}));

export const DrilldownProvider: FC<{
  config: DashboardConfig;
  alarms: AlarmRecord[];
  positions: PersonPositionRecord[];
  /** 看板当前生效的筛选，作为下钻基底继承 */
  base: DetailFilter;
  /** 看板当前快照日；人员快照只能按天查，用它做基底 */
  snapshotDay: string;
  children: ReactNode;
}> = ({ config, alarms, positions, base, snapshotDay, children }) => {
  const { token } = theme.useToken();
  const { styles, cx } = useStyles();
  const { message } = App.useApp();
  const [request, setRequest] = useState<DrilldownRequest | null>(null);
  const [filter, setFilter] = useState<DetailFilter | null>(null);
  /** 标题栏拖拽出来的位移；每次重新打开弹窗都归零，免得位置一路漂下去 */
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  /** 导出中：exceljs 点导出时才动态加载，按钮要给个转圈 */
  const [exporting, setExporting] = useState(false);

  const buildFilter = (req: DrilldownRequest) =>
    initialDetailFilter(req, base, snapshotDay);

  const open = (req: DrilldownRequest) => {
    setRequest(req);
    setFilter(buildFilter(req));
    setDragOffset({ x: 0, y: 0 });
  };
  const reset = () => {
    if (!request || !filter) return;
    /**
     * 已经是初始条件时给一句提示再返回。
     *
     * 以前这里是静默 `setFilter`：条件本来就一样，表格一个像素都不会变，按钮又
     * 没有任何反馈，用户只能理解为「点了没反应 / 按钮坏了」。现在明确告诉他
     * 已经是初始状态，省掉这次怀疑。
     */
    const initial = buildFilter(request);
    if (sameDetailFilter(filter, initial)) {
      message.info('当前已是初始筛选条件，无需重置');
      return;
    }
    setFilter(initial);
  };
  const close = () => {
    setRequest(null);
    setFilter(null);
  };

  /** 导出用的报警列（比表格多一列「处理时长（分钟）」），表格用 alarmMainCols */
  const alarmExportCols = useMemo(() => alarmExportColumns(config), [config]);
  /** 主表只放 6 列（不用横向滚），其余 10 个字段进展开行 */
  const alarmMainCols = useMemo(() => alarmMainColumns(config), [config]);
  const alarmExtraFields = useMemo(() => alarmDetailFields(config), [config]);
  const positionCols = useMemo(() => positionColumns(config), [config]);
  /** 人员侧导出比表格多一列「低电量持续时长（分钟）」，理由同报警侧的处理时长 */
  const positionExportCols = useMemo(
    () => positionExportColumns(config),
    [config],
  );
  const isAlarm = filter?.source === 'alarms';

  const alarmRows = useMemo(
    () => (isAlarm && filter ? queryAlarms(alarms, filter) : []),
    [isAlarm, filter, alarms],
  );
  const positionRows = useMemo(
    () =>
      filter && filter.source === 'positions'
        ? queryPositions(positions, filter)
        : [],
    [filter, positions],
  );

  /**
   * 下拉里的条数（分面计数）：口径与实现在 facets.tsx，**与看板总筛选区共用同一份**。
   * 这里只负责给出「摘掉某一维之后怎么查」——两个筛选结构的字段名不一样。
   */
  const facets = useMemo((): Record<string, Map<string, number>> => {
    const empty = new Map<string, number>();
    // 弹窗还没打开时也要给全键：少一个键就会在 facetOptions 里读到 undefined
    if (!filter) {
      return {
        areas: empty,
        identities: empty,
        alarmTypes: empty,
        priorities: empty,
        departments: empty,
        closedLoop: empty,
        gatherLevel: empty,
        orgs: empty,
        posts: empty,
        battery: empty,
        lowDuration: empty,
      };
    }
    /**
     * 摘掉某一维自己的条件（多选一律清成空数组）。
     * 电量这一支单列是为了让 `{ ...filter, [omit]: [] }` 拿到字面量 key，
     * 免得把 DetailFilter 推成索引签名；语义上和其它维度完全一样。
     */
    const without = (omit: keyof DetailFilter): DetailFilter =>
      omit === 'battery'
        ? { ...filter, battery: [] }
        : omit === 'lowDuration'
          ? { ...filter, lowDuration: [] }
          : { ...filter, [omit]: [] };
    if (filter.source === 'positions') {
      return {
        ...positionFacetCounts((dim) =>
          queryPositions(positions, without(dim)),
        ),
        // 区域按报警口径数：与看板总筛选区保持一致（人员侧的区域统计在筛选行里没有对应下拉）
        areas: countBy(
          queryPositions(positions, without('areas')),
          (r) => r.area,
        ),
        alarmTypes: empty,
        priorities: empty,
        departments: empty,
        closedLoop: empty,
        gatherLevel: empty,
      };
    }
    return {
      ...alarmFacetCounts((dim) => queryAlarms(alarms, without(dim))),
      identities: empty,
      orgs: empty,
      posts: empty,
      battery: empty,
      lowDuration: empty,
    };
  }, [filter, alarms, positions]);

  /** 选项右侧的条数；组件在 facets.tsx，与总筛选区共用同一份渲染 */
  const renderOption = (option: {
    label?: ReactNode;
    data?: { count?: number; unit?: string };
  }) => (
    <FacetOptionContent
      label={option.label}
      count={option.data?.count}
      unit={option.data?.unit}
    />
  );

  /**
   * 人员快照的「所属部门/单位」「岗位」没有 config 清单——config.departments 是报警侧的
   * 责任部门，取值和人数表这两列并不一致（人数表多出「访客登记 / 物流通道 / 杭州华新检修」，
   * 报警侧多出「浙江镇洋发展股份有限公司」）。所以直接从数据里取，按出现次数降序，
   * 常用的排前面。
   */
  const positionDims = useMemo(() => {
    const tally = (pick: (r: PersonPositionRecord) => string) => {
      const counts = new Map<string, number>();
      for (const r of positions) {
        counts.set(pick(r), (counts.get(pick(r)) ?? 0) + 1);
      }
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([code]) => ({ code, name: code }));
    };
    return {
      orgs: tally((r) => r.org),
      posts: tally((r) => r.post),
    };
  }, [positions]);

  /**
   * 定位卡电量三档（高/中/低）。档位名与边界取自 aggregate.BATTERY_LEVELS——
   * 看板电量图的图例、明细列的红点、生成脚本全用这一套，别在这里另写 70 / 30。
   *
   * 条数按「选它会有多少条」算，跟其他维度同一套分面口径；不选任何档位即「全部」。
   * 档位名带边界（「电量高（≥70%）」），因为选项里只写「高」没人知道高到哪算高。
   */
  const batteryOptions: FacetOption[] = BATTERY_LEVELS.map((level) => ({
    value: level.code,
    label: `${level.name}（${level.rangeText}）`,
    count: facets.battery.get(level.code) ?? 0,
    // 电量分档数的是人（人员快照口径）
    unit: '人',
  }));

  /**
   * 低电量持续时长三档。条数是「在已选的其它条件之下，落在这一档的有多少人」——
   * 非低电量的人没有这段时长，所以这三档的合计等于低电量人数，不是在线人数。
   */
  const durationOptions: FacetOption[] = LOW_DURATION_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
    count: facets.lowDuration.get(option.value) ?? 0,
    unit: '人',
  }));

  const dataMin = config.periodDates[0] ?? '';
  const dataMax = config.periodDates[config.periodDates.length - 1] ?? '';
  const inData = (current: dayjs.Dayjs) =>
    current.isBefore(dayjs(dataMin), 'day') ||
    current.isAfter(dayjs(dataMax), 'day');

  const labelOf = (list: { code: string; name: string }[], codes: string[]) =>
    codes.length === 0
      ? '全部'
      : codes.map((c) => list.find((i) => i.code === c)?.name ?? c).join('、');

  const handleExport = async () => {
    if (!filter || !request) return;
    const meta = [
      `来源：${request.from}`,
      // 报警侧的条件说明与看板右上角「导出数据」共用一份（见 detail.alarmFilterMeta），
      // 两处各写一份的话，导出的行数就没法互相解释了
      ...(isAlarm
        ? alarmFilterMeta(config, filter)
        : [
            `数据更新时间：${filter.range[0]}（仅在线人员，与看板同源）`,
            `区域：${labelOf(config.areas, filter.areas)}`,
            `人员类型：${labelOf(config.identities, filter.identities)}`,
          ]),
      // 人员快照的逐列条件：导出的明细必须自带这些条件，否则行数没法复现
      ...(isAlarm
        ? []
        : [
            // 范围是「全部」时写三列的名字，收窄到某一列时只写那一列——
            // 导出的行数才对得上当时看到的筛选条件
            `${
              filter.keywordField === 'all'
                ? '工号/人员/定位卡号'
                : (KEYWORD_FIELDS.find(
                    (field) => field.value === filter.keywordField,
                  )?.name ?? '关键词')
            }：${filter.keyword.trim() || '全部'}`,
            `所属部门/单位：${labelOf(positionDims.orgs, filter.orgs)}`,
            `岗位：${labelOf(positionDims.posts, filter.posts)}`,
            `定位卡电量：${
              filter.battery.length === 0
                ? '全部'
                : filter.battery
                    .map(
                      (value) =>
                        batteryOptions.find((o) => o.value === value)?.label ??
                        value,
                    )
                    .join('、')
            }`,
            // 这三档只有低电量的人有值，所以行数会和「低电量」口径对上
            `低电量持续时长：${
              filter.lowDuration.length === 0
                ? '全部'
                : filter.lowDuration
                    .map(
                      (value) =>
                        LOW_DURATION_OPTIONS.find((o) => o.value === value)
                          ?.label ?? value,
                    )
                    .join('、')
            }`,
          ]),
      `记录数：${(isAlarm ? alarmRows : positionRows).length}`,
    ];
    const rows = isAlarm ? alarmRows : positionRows;
    const cols: DetailColumn<never>[] = (isAlarm
      ? // 与看板右上角的导出同款列（含导出专用的「处理时长（分钟）」）
        alarmExportCols
      : positionExportCols) as unknown as DetailColumn<never>[];
    // 与看板右上角的导出同款：xlsx、数据一张表、条件说明一张表（见 ./xlsx.ts）
    setExporting(true);
    try {
      await downloadDetailXlsx({
        filename: `人员定位数据看板_明细_${isAlarm ? '报警' : '人员快照'}_${filter.range[0]}_${filter.range[1]}.xlsx`,
        sheetName: isAlarm ? '报警明细' : '人员快照',
        columns: cols,
        rows: rows as never[],
        meta,
      });
      message.success(`已导出 ${rows.length} 条明细`);
    } catch (error) {
      message.error('导出失败，请重试');
      throw error;
    } finally {
      setExporting(false);
    }
  };

  /**
   * 单元格取值：列上声明了 tag 就贴标签，颜色由列决定（undefined = 中性灰），
   * 其余一律纯文本 + 换行。表格和展开区共用这一份，避免两边渲染不一致。
   */
  const renderValue = <T,>(column: DetailColumn<T>, row: T) => {
    const text = column.value(row);
    if (!column.tag) return <span className={styles.cellText}>{text}</span>;
    // 第二个参数给整行：有的列（低电量持续时长）判色要读原始字段，不能只看文本
    const color = column.tag(text, row);
    return (
      <span
        className={styles.cellTag}
        style={
          color
            ? {
                // 文字用压暗后的同色相（原色当字色在浅底上只有 1.6~2.9:1），
                // 底色/描边保留原色，标签的颜色身份不丢
                color: tagTextColor(color),
                background: `${color}1A`,
                borderColor: `${color}33`,
              }
            : undefined
        }
      >
        {text}
      </span>
    );
  };

  const toTable = <T,>(cols: DetailColumn<T>[]) =>
    cols.map((c) => ({
      title: c.title,
      key: c.key,
      width: c.width,
      /**
       * 每个单元格都「限宽 + 换行」，一律不省略。
       * 截断的话排查问题还得逐个悬浮看，比多占两行更慢；列宽本身已经定死，
       * 所以换行不会把表格撑宽——只会让这一行变高，这是可以接受的代价。
       */
      render: (_: unknown, row: T) => renderValue(c, row),
    }));

  /**
   * 分页用 antd 的完整形态：总数、每页条数、跳页都在（默认 100 条/页）。
   *
   * 总数只在这里出现一次——表格上方原来还有一行「共 N 条」，两处重复。
   * 文案只保留「共 N 条」：先前并进来的「（仅在线人员，与看板同源）」按要求去掉了。
   *
   * 这里必须是 defaultPageSize 而不是 pageSize：antd 的 usePagination 是
   * `mergeProps(内部状态, 传入配置)`，传 pageSize 等于把它变成受控值，
   * 用户选完条数会被这个常量按回去（实测选 10 条/页后表格仍是 50 行）。
   */
  const pagination = {
    // 100 条/页：明细动辄几百上千条（实测在线人员 1247 条），20 条/页要翻几十页，
    // 排查问题得来回点；100 是 antd 默认选项（10/20/50/100）里的最大值，选择框里
    // 再往小调还有余地。表格高度仍由下面的 scroll.y 兜住，弹窗不会被撑高，
    // 超出的行在表格内滚动。
    defaultPageSize: 100,
    showSizeChanger: true,
    showQuickJumper: true,
    className: styles.pagination,
    showTotal: (total: number) => `共 ${total} 条`,
  };

  /**
   * 表格滚动：只留纵向，**不要** scroll.x。
   *
   * antd 的 scroll.y 是 **max-height**（源码里就是 `maxHeight: scroll.y`），
   * 所以数据少的时候表格本来就矮，给一个大上限不会把短表格撑高——
   * 于是"行多才变长"是天然成立的，这里只要把上限放开：
   *
   *   100vh − 500px
   *   500 = 弹窗上下留白 200（antd 顶部 100、底部同样留 100）+ 弹窗里除表格以外
   *   的部分 303（标题 / 筛选行两行 / 按钮行 / 分页 / 边距，实测值，取整）。
   *   筛选行加了五个维度后由一行变两行，这里跟着从 460 提到 500。
   *   max(240px, …) 是下限：笔记本小屏（窗口高 600px 左右）别把表格压到只剩两三行。
   *
   * 1280 高的视口下 ≈ 817px ≈ 20 行；数据少于 20 行时表格按内容自然收短。
   *
   * 为什么删掉 `x: 'max-content'`：它让表格宽度取「内容想要多宽」和容器的**较大者**，
   * 于是列宽合计一旦超过弹窗，底部就冒出一条横向滚动条，最后一行还被压在它后面。
   * 去掉 x 之后表格宽度恒等于容器，列宽按**声明比例**分配（配 tableLayout="fixed"）——
   * 所以想让某一列真的变宽，得先让弹窗变宽（见 Modal 的 width）。
   */
  const tableScroll = {
    y: 'max(240px, calc(100vh - 500px))',
  };

  // 每次渲染重建即可：图表只是把它挂到 click 上，绑定成本可以忽略，
  // 换成 useMemo 反而要小心闭包捕获到旧的 base
  const caller: DrilldownCaller = {
    open,
    byScope: (scope, params) => {
      const request = translate(scope, params, config, base);
      if (request) open(request);
    },
  };

  /**
   * 标题栏拖拽。
   *
   * antd 6 把 Modal 的底层换成了 @rc-component/dialog，`draggable` 这个属性
   * 在类型和实现里都不见了（antd 5 是有的），所以这里自己接一套指针事件：
   * 位移只写在 `.ant-modal-container`（面板）上，不碰 antd 自己的定位逻辑。
   *
   * 位移用绝对量（base + 本次位移）而不是逐帧累加，避免 setState 批处理时丢帧累积误差。
   * 边界：至少留 160px 宽、48px 高在视口内——拖出去就再也抓不回来了。
   */
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    const panel = handle.closest('.ant-modal-container');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const base = dragOffset;
    const minX = 160 - rect.right;
    const maxX = window.innerWidth - rect.left - 160;
    const minY = -rect.top;
    const maxY = window.innerHeight - rect.top - 48;
    const clamp = (value: number, min: number, max: number) =>
      Math.min(max, Math.max(min, value));
    const move = (moveEvent: PointerEvent) => {
      setDragOffset({
        x: clamp(base.x + moveEvent.clientX - startX, minX, maxX),
        y: clamp(base.y + moveEvent.clientY - startY, minY, maxY),
      });
    };
    const end = () => {
      if (handle.hasPointerCapture(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  return (
    <drilldownContext.Provider value={caller}>
      {children}
      <Modal
        open={Boolean(request)}
        onCancel={close}
        footer={null}
        // 列宽是按声明比例分的，所以弹窗不给够，列再怎么写都宽不了：
        // 1360 让主表 7 列回到舒服的宽度，94vw 保证小屏（≤1440）不溢出屏幕
        width="min(1360px, 94vw)"
        destroyOnHidden
        title={
          // 标题栏即拖拽把手：cursor 提示可拖，user-select 防止拖动时选中文字
          <div
            onPointerDown={startDrag}
            style={{ cursor: 'move', userSelect: 'none' }}
          >
            明细 · {request?.from ?? ''}
            {/*
              快照是时点观测：看板显示哪一天，明细就只有那一天。做成可改控件等于
              提供「选到没有快照的日期 → 0 条」这种假选项，所以只读；
              放在标题旁边，不再占筛选行里一个控件的位置。
            */}
            {request?.source === 'positions' ? (
              <span
                style={{
                  marginLeft: 8,
                  fontSize: 12,
                  fontWeight: 'normal',
                  color: token.colorTextSecondary,
                }}
              >
                数据更新时间 {filter?.range[0] ?? snapshotDay}
              </span>
            ) : null}
          </div>
        }
        styles={{
          body: { paddingTop: 12 },
          // 位移只写在面板上；拖拽期间关掉过渡，否则会跟手迟一拍
          ...(dragOffset.x || dragOffset.y
            ? {
                container: {
                  transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
                  transition: 'none',
                },
              }
            : {}),
        }}
      >
        {filter ? (
          <>
            <Space wrap size={8} style={{ marginBottom: 12 }}>
              {isAlarm ? (
                <RangePicker
                  value={[dayjs(filter.range[0]), dayjs(filter.range[1])]}
                  allowClear={false}
                  disabledDate={inData}
                  onChange={(dates) => {
                    const [start, end] = dates ?? [];
                    if (start && end) {
                      setFilter({
                        ...filter,
                        range: [
                          start.format('YYYY-MM-DD'),
                          end.format('YYYY-MM-DD'),
                        ],
                      });
                    }
                  }}
                />
              ) : null}
              <Select
                mode="multiple"
                allowClear
                // 与看板筛选区同理：默认按 value（编码）匹配，输中文搜不到
                optionFilterProp="label"
                placeholder="全部区域"
                style={{ minWidth: 200 }}
                value={filter.areas}
                onChange={(areas) => setFilter({ ...filter, areas })}
                // 单位跟着明细来源走（见 areaFacetUnit）：人员明细数人、报警明细数起
                options={facetOptions(
                  config.areas,
                  facets.areas,
                  areaFacetUnit(filter.source),
                )}
                optionRender={renderOption}
                {...FACET_POPUP}
              />
              {/* 人员类型只对人员快照有意义：报警表里没有人员身份字段，
                  queryAlarms 也不看 identities，摆在报警明细里就是个不生效的控件 */}
              {isAlarm ? null : (
                <>
                  {/* 人员快照的筛选条件与列表字段逐列对应，一个都不少 */}
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部人员类型"
                    style={{ minWidth: 200 }}
                    value={filter.identities}
                    onChange={(identities) =>
                      setFilter({ ...filter, identities })
                    }
                    options={facetOptions(
                      config.identities,
                      facets.identities,
                      '人',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  {/*
                    工号 / 姓名 / 卡号合成一个框：默认一格匹配三列，需要精确时用左边下拉收窄
                    （见 detail.keyword）。
                    两个组件不并排硬拼——antd 对这种「合并边框」的场景有专门组件
                    Space.Compact（官方支持列表里明确含 Select 与 Input），
                    它负责内边距、圆角和接缝，不需要自己调 size={0} 和宽度去凑。
                  */}
                  <Space.Compact>
                    <Select
                      style={{ width: 108 }}
                      value={filter.keywordField}
                      onChange={(keywordField) =>
                        setFilter({ ...filter, keywordField })
                      }
                      options={KEYWORD_FIELDS.map((field) => ({
                        value: field.value,
                        label: field.name,
                      }))}
                    />
                    <Input
                      allowClear
                      // 只有 placeholder 的输入框对读屏等于没有标签，补一个
                      aria-label="关键词"
                      // 范围交给左边的下拉表达，这里写死「输入关键词」：
                      // 写成「工号 / 人员 / 定位卡号」在 120px 的可视宽度里会被截断
                      placeholder="输入关键词"
                      style={{ width: 160 }}
                      value={filter.keyword}
                      onChange={(e) =>
                        setFilter({ ...filter, keyword: e.target.value })
                      }
                    />
                  </Space.Compact>
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部所属部门/单位"
                    style={{ minWidth: 220 }}
                    value={filter.orgs}
                    onChange={(orgs) => setFilter({ ...filter, orgs })}
                    options={facetOptions(positionDims.orgs, facets.orgs, '人')}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部岗位"
                    style={{ minWidth: 200 }}
                    value={filter.posts}
                    onChange={(posts) => setFilter({ ...filter, posts })}
                    options={facetOptions(
                      positionDims.posts,
                      facets.posts,
                      '人',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部电量档"
                    style={{ minWidth: 180 }}
                    value={filter.battery}
                    onChange={(battery) =>
                      setFilter({
                        ...filter,
                        battery: battery as BatteryBucket[],
                      })
                    }
                    options={batteryOptions}
                    optionRender={renderOption}
                    maxTagCount="responsive"
                    {...FACET_POPUP}
                  />
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部低电量时长"
                    style={{ minWidth: 180 }}
                    value={filter.lowDuration}
                    onChange={(lowDuration) =>
                      setFilter({
                        ...filter,
                        lowDuration: lowDuration as LowDurationBucket[],
                      })
                    }
                    options={durationOptions}
                    optionRender={renderOption}
                    maxTagCount="responsive"
                    {...FACET_POPUP}
                  />
                </>
              )}
              {isAlarm ? (
                <>
                  {/* 报警侧的补充维度：看板筛选区有的，弹窗里也要能改——
                      弹窗的定位是「看板条件的超集，全部可改可删」，继承了却看不见，
                      就没法解释「为什么只有这些数据」 */}
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部报警类型"
                    style={{ minWidth: 200 }}
                    value={filter.alarmTypes}
                    onChange={(alarmTypes) =>
                      setFilter({ ...filter, alarmTypes })
                    }
                    options={facetOptions(
                      config.alarmTypes,
                      facets.alarmTypes,
                      '起',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部报警优先级"
                    style={{ minWidth: 200 }}
                    value={filter.priorities}
                    onChange={(priorities) =>
                      setFilter({ ...filter, priorities })
                    }
                    options={facetOptions(
                      config.priorities,
                      facets.priorities,
                      '起',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部责任部门"
                    style={{ minWidth: 200 }}
                    value={filter.departments}
                    onChange={(departments) =>
                      setFilter({ ...filter, departments })
                    }
                    options={facetOptions(
                      config.departments,
                      facets.departments,
                      '起',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  {/* 报警状态只留这一套（闭环 5 片）：确认/处理/消警三列是它的原始字段，
                      再摆三个原始状态的下拉，同一个状态就有两种说法了。
                      「未消警」也走这里——它就是除「已消警」之外的那几片 */}
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部报警状态"
                    style={{ minWidth: 200 }}
                    value={filter.closedLoop}
                    onChange={(closedLoop) =>
                      setFilter({ ...filter, closedLoop })
                    }
                    options={facetOptions(
                      config.closedLoopStates,
                      facets.closedLoop,
                      '起',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                  {/* 等级只有人员聚集报警才有：选中即隐含「报警类型 = 人员聚集」
                      （见 queryAlarms），所以这里的条数也只数聚集报警 */}
                  <Select
                    mode="multiple"
                    allowClear
                    optionFilterProp="label"
                    placeholder="全部人员聚集等级"
                    style={{ minWidth: 200 }}
                    value={filter.gatherLevel}
                    onChange={(gatherLevel) =>
                      setFilter({ ...filter, gatherLevel })
                    }
                    options={facetOptions(
                      GATHER_LEVELS,
                      facets.gatherLevel,
                      '起',
                    )}
                    optionRender={renderOption}
                    {...FACET_POPUP}
                  />
                </>
              ) : null}
            </Space>

            {/* 条数挪到分页里显示，这里只留操作 */}
            <Space
              size={8}
              style={{
                marginBottom: 8,
                width: '100%',
                justifyContent: 'flex-end',
              }}
            >
              {/* 重置回打开弹窗那一刻的筛选条件（看板筛选 + 被点的那个对象）；
                  不是「清空条件」——被点对象也是条件的一部分 */}
              <Button onClick={reset}>重置筛选条件</Button>
              {/* 主操作是导出（重置只是回退），给导出主按钮样式，别让两个按钮等权 */}
              <Button type="primary" loading={exporting} onClick={handleExport}>
                导出明细
              </Button>
            </Space>

            {isAlarm ? (
              <Table<AlarmRecord>
                size="small"
                className={styles.detailTable}
                rowKey="record_id"
                columns={toTable(alarmMainCols)}
                dataSource={alarmRows}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="当前条件下没有明细，可放宽或重置筛选条件"
                    />
                  ),
                }}
                pagination={pagination}
                scroll={tableScroll}
                // 列宽写死了就按写死的算：auto 布局会把窄列按内容撑开，
                // 六个列宽合计 940 仍被撑到 1249，横向滚动条又回来了
                tableLayout="fixed"
                expandable={{
                  /**
                   * 主表放不下的字段收在这里，按处理链路分组、一组一行：
                   * 确认（状态/人/时间）→ 处理（状态/人/时间/说明/时长）→ 消警（状态/自动消警时间）。
                   * 不摊平成一堆标签——那样还是要一行行找。
                   */
                  expandedRowRender: (row) => (
                    <div className={styles.expandBody}>
                      {ALARM_PHASES.map((phase) => {
                        const fields = alarmExtraFields.filter(
                          (f) => f.phase === phase,
                        );
                        if (fields.length === 0) return null;
                        return (
                          <div key={phase} className={styles.expandRow}>
                            <span className={styles.expandPhase}>{phase}</span>
                            <div className={styles.expandFields}>
                              {fields.map((f) => (
                                <span
                                  key={f.key}
                                  className={cx(
                                    styles.expandField,
                                    EXPAND_TIME_FIELDS.has(f.key) &&
                                      styles.expandFieldTime,
                                  )}
                                >
                                  <span className={styles.expandLabel}>
                                    {f.title}
                                  </span>
                                  {renderValue(f, row)}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ),
                }}
              />
            ) : (
              <Table<PersonPositionRecord>
                size="small"
                className={styles.detailTable}
                rowKey="person_id"
                columns={toTable(positionCols)}
                dataSource={positionRows}
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="当前条件下没有人员快照，可放宽或重置筛选条件"
                    />
                  ),
                }}
                pagination={pagination}
                scroll={tableScroll}
              />
            )}
          </>
        ) : null}
      </Modal>
    </drilldownContext.Provider>
  );
};
