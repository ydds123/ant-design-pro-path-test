/**
 * 图表 / 指标卡 → 明细列表的下钻通道。
 *
 * 结构：PanelCard 里的 Chart 只负责「点到哪张图的哪一项」，翻译成条件后由这里开弹窗；
 * 弹窗自己不带统计口径，条件、排序、总数都从 model.ts 的 queryWorks / queryAlarms 来。
 *
 * 两张明细列表都遵循方案 §2 的共同行为：
 *   · 继承看板当前时间范围与筛选条件，再叠加被点击图元带出的条件；
 *   · 继承下来的条件与被点出来的条件都落在筛选控件里（与人员定位看板同一套做法），
 *     不再另外铺一行标签——同一件事写两遍，改完还得回头对哪一边算数；
 *   · 列表总数与被点击的图元采用同一口径；
 *   · 导出的是当前条件下的全部结果，不只当前页。
 */
import { DownloadOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import {
  Button,
  DatePicker,
  Drawer,
  Empty,
  Modal,
  message,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  TreeSelect,
  Typography,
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
import {
  alarmColumns,
  alarmExpandGroups,
  type DetailColumn,
  typeLevelText,
  workColumns,
  workExpandGroups,
} from './detail';
import {
  ApplicantUnitFilter,
  FACET_SELECT,
  FacetOptionContent,
  facetOptions,
  kindTreeData,
  LifecycleStatusFilter,
  renderKindTag,
  renderKindTreeTitle,
} from './facets';
import {
  alarmStatusOf,
  applicationUnitOf,
  buildWorkTreeRows,
  config,
  DATA_MIN_DATE,
  isTerminatedWork,
  lifecycleStatusOf,
  queryAlarms,
  queryWorks,
  TODAY,
  terminationKindOf,
  type WorkTreeRow,
  workKindOf,
  workTickets,
} from './model';
import type {
  AlarmCriteria,
  AlarmRecord,
  AlarmType,
  DashboardFilter,
  DrilldownRequest,
  LifeCycleStatus,
  WorkCriteria,
  WorkDateField,
  WorkKind,
  WorkTicket,
  WorkType,
} from './types';
import {
  ALARM_PRIORITIES,
  ALARM_STATUSES,
  ALARM_TYPES,
  kindKey,
  kindLabel,
  parseKindKey,
  priorityLabel,
  terminationSubsetOfStatus,
  WORK_DATE_FIELDS,
  workDateFieldLabel,
} from './types';
import { downloadDetailXlsx } from './xlsx';

const WORK_CODE_COLUMN_WIDTH = 220;
const WORK_VIEWS = ['任务视图', '票据视图'] as const;
type WorkView = (typeof WORK_VIEWS)[number];
const DEFAULT_WORK_VIEW: WorkView = '任务视图';
const WORK_TABLE_COLUMN_WIDTHS: Record<string, number> = {
  code: WORK_CODE_COLUMN_WIDTH,
  workName: 210,
  area: 100,
  applicationUnit: 160,
  planStart: 140,
  planEnd: 140,
  phase: 110,
  workStatus: 105,
  supervisors: 105,
};

const useDrilldownStyles = createStyles(({ token }) => ({
  workTable: {
    '& tr.work-task-row .ant-table-row-expand-icon': {
      transform: 'translateY(11px)',
    },
    '& tr.work-child-row > td': {
      // Keep the fixed child-ticket cell opaque; translucent row tint lets
      // horizontally scrolling content show through the frozen column.
      background: `linear-gradient(${token.colorFillQuaternary}, ${token.colorFillQuaternary}), ${token.colorBgContainer}`,
    },
    '& tr.work-child-row:hover > td': {
      background: `linear-gradient(${token.colorFillTertiary}, ${token.colorFillTertiary}), ${token.colorBgContainer} !important`,
    },
    // Do not set `position` on this cell: antd needs `sticky` for the fixed
    // work-code column. The connector is positioned against the sticky cell.
    '& tr.work-child-row > td:first-of-type::before': {
      content: '""',
      position: 'absolute',
      insetInlineStart: 29,
      top: 0,
      bottom: '50%',
      width: 12,
      borderInlineStart: `1px solid ${token.colorBorder}`,
      borderBottom: `1px solid ${token.colorBorder}`,
      borderEndStartRadius: 4,
      pointerEvents: 'none',
    },
  },
  workCode: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
    minWidth: 0,
  },
  workCodeFixed: {
    position: 'sticky',
    insetInlineStart: 0,
    zIndex: 3,
    width: WORK_CODE_COLUMN_WIDTH,
    minWidth: WORK_CODE_COLUMN_WIDTH,
    maxWidth: WORK_CODE_COLUMN_WIDTH,
    background: token.colorBgContainer,
  },
  workCodeTask: {
    fontWeight: 600,
  },
  workMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    minWidth: 0,
  },
  workKindBadge: {
    flex: '0 0 auto',
    padding: '1px 6px',
    borderRadius: 4,
    fontSize: 12,
    lineHeight: '18px',
    color: token.colorTextSecondary,
    background: token.colorFillSecondary,
    border: `1px solid ${token.colorBorderSecondary}`,
  },
  workKindTask: {
    color: `color-mix(in srgb, ${token.colorPrimary} 45%, ${token.colorTextSecondary})`,
    background: `color-mix(in srgb, ${token.colorPrimary} 6%, ${token.colorBgContainer})`,
    borderColor: `color-mix(in srgb, ${token.colorPrimary} 24%, ${token.colorBorder})`,
  },
  taskCount: {
    color: token.colorTextSecondary,
    fontSize: 12,
    fontWeight: 400,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
}));

/**
 * 任务票标签里的数量是任务本身的静态关联总数，不跟随明细筛选变化。
 * 表格 children 仍只放当前筛选命中的子票，两者分别表达“任务规模”和“当前命中”。
 */
const taskWorkCount = workTickets.reduce((counts, work) => {
  if (!work.parentId) return counts;
  counts.set(work.parentId, (counts.get(work.parentId) ?? 0) + 1);
  return counts;
}, new Map<string, number>());

/**
 * 图表作用域。面板也可以直接给条件（onElementClick + open），
 * 这里保留 scope 通道是为了那些「类目名就是条件本身」的图，少写一层翻译。
 */
export type DrilldownScope =
  | 'workType'
  | 'applicationUnit'
  | 'lifecycle'
  | 'areaRank'
  | 'termination'
  | 'alarmTrend'
  | 'alarmClosure'
  | 'violation';

export interface DrilldownCaller {
  /** 图表用：把「哪张图 + 点到谁」翻译成条件后开弹窗 */
  byScope: (
    scope: DrilldownScope,
    params: {
      name?: string;
      seriesName?: string;
      /** 图例里还开着的系列（chart.tsx 传过来，翻译层可按需使用） */
      visibleSeries?: string[];
      from?: string;
      to?: string;
    },
  ) => void;
  /** 指标卡用：条件本来就明确，直接给请求 */
  open: (request: DrilldownRequest) => void;
}

const drilldownContext = createContext<DrilldownCaller | null>(null);

/** 图表 / 指标卡用它打开明细弹窗 */
export const useDrilldown = () => useContext(drilldownContext);

/** 明细单元格：给标签的字段渲染成有色标签，其余按文本换行 */
function renderCell<T>(column: DetailColumn<T>, row: T): ReactNode {
  const text = column.value(row);
  const color = column.tag?.(text, row);
  if (!color) return <span style={{ whiteSpace: 'pre-wrap' }}>{text}</span>;
  return (
    <Tag
      style={{
        color,
        borderColor: color,
        background: `color-mix(in srgb, ${color} 10%, #ffffff)`,
        marginInlineEnd: 0,
      }}
    >
      {text}
    </Tag>
  );
}

const toTableColumns = <T extends object>(
  columns: DetailColumn<T>[],
  onCodeClick?: (row: T) => void,
): TableColumnsType<T> =>
  columns.map((column) => ({
    key: column.key,
    title: column.title,
    width: column.width,
    render: (_value: unknown, row: T) =>
      column.key === 'code' && onCodeClick ? (
        <Button
          type="link"
          size="small"
          style={{ height: 'auto', padding: 0 }}
          onClick={() => onCodeClick(row)}
        >
          {column.value(row)}
        </Button>
      ) : (
        renderCell(column, row)
      ),
  }));

/**
 * 看板筛选 + 被点对象 → 弹窗初始条件。
 *
 * 与人员定位看板同一套语义：被点出来的那一维**覆盖**对应维度的看板条件，
 * 其余维度沿用看板条件。打开弹窗和「重置筛选条件」走的是同一条路——
 * 两处各写一份的话，重置之后的条数就会和刚打开时对不上。
 */
const intersect = <T extends string>(base: T[], extra?: T[]) => {
  if (!extra?.length) return base;
  if (!base.length) return extra;
  return extra.filter((value) => base.includes(value));
};

/** 票据种类的交集：按 kindKey 比（种类是对象，includes 比不了） */
const intersectKinds = (base: WorkKind[], extra?: WorkKind[]) => {
  if (!extra?.length) return base;
  if (!base.length) return extra;
  const keys = new Set(base.map(kindKey));
  return extra.filter((kind) => keys.has(kindKey(kind)));
};

function initialCriteriaOf(
  request: DrilldownRequest,
  filter: DashboardFilter,
): WorkCriteria | AlarmCriteria {
  if (request.kind === 'work') {
    return {
      ...request.work,
      dateField: request.work.dateField ?? filter.dateField,
      dateRange: filter.dateRange,
      kinds: intersectKinds(filter.kinds, request.work.kinds),
      areas: intersect(filter.areas, request.work.areas),
      lifecycleStatuses: intersect(
        filter.lifecycleStatuses,
        request.work.lifecycleStatuses,
      ),
      workStatuses: intersect(filter.workStatuses, request.work.workStatuses),
      applicantUnits: intersect(
        filter.applicantUnits,
        request.work.applicantUnits,
      ),
    };
  }
  return {
    ...request.alarm,
    unhandledOnly: undefined,
    dateRange: request.alarm.dateRange ?? filter.dateRange,
    alarmTypes: intersect(filter.alarmTypes, request.alarm.alarmTypes),
    areas: intersect(filter.areas, request.alarm.areas),
    priorities: intersect(filter.alarmPriorities, request.alarm.priorities),
    responseDepts: intersect(filter.responseDepts, request.alarm.responseDepts),
    statuses: request.alarm.unhandledOnly
      ? intersect(['待确认未消警', '待处理未消警'], request.alarm.statuses)
      : request.alarm.statuses,
    kinds: intersectKinds(filter.kinds, request.alarm.kinds),
    lifecycleStatuses: [...filter.lifecycleStatuses],
    workStatuses: [...filter.workStatuses],
    applicantUnits: [...filter.applicantUnits],
  };
}

/**
 * 两份条件是不是同一个。数组按**集合**比：勾上又取消、只是顺序变了，
 * 查询结果完全一致，这种就该算已经回到初始状态；只有时间范围讲顺序。
 */
function sameCriteria(
  a: WorkCriteria | AlarmCriteria | null,
  b: WorkCriteria | AlarmCriteria | null,
): boolean {
  if (!a || !b) return a === b;
  const norm = (value: WorkCriteria | AlarmCriteria) =>
    Object.keys(value)
      .sort()
      .map((key) => {
        const item = (value as Record<string, unknown>)[key];
        return key === 'dateRange'
          ? `${key}=${JSON.stringify(item)}`
          : Array.isArray(item)
            ? `${key}=${JSON.stringify([...item].sort())}`
            : `${key}=${JSON.stringify(item)}`;
      })
      .join('|');
  return norm(a) === norm(b);
}

/** 导出里的条件说明：只写有值的维度，写的就是弹窗筛选控件里显示的内容 */
function criteriaConditionText(
  criteria: WorkCriteria | AlarmCriteria,
  isWork: boolean,
): string {
  const line = (label: string, values?: string[]) =>
    values && values.length > 0 ? `${label}：${values.join('、')}` : null;
  const work = criteria as WorkCriteria;
  const alarm = criteria as AlarmCriteria;
  const lines = isWork
    ? [
        line(
          '作业票类型',
          (work.kinds ?? []).map((kind) => kindLabel(kind)),
        ),
        line('作业区域', work.areas),
        line('作业状态', work.lifecycleStatuses),
        line(
          '终止方式',
          (work.workStatuses ?? []).map(
            (status) => terminationSubsetOfStatus(status)?.label ?? status,
          ),
        ),
        line('申请单位', work.applicantUnits),
        line('风险等级', work.riskLevels),
      ]
    : [
        line('报警类型', alarm.alarmTypes),
        line(
          '报警优先级',
          (alarm.priorities ?? []).map((item) => priorityLabel(item)),
        ),
        line('作业区域', alarm.areas),
        line('责任部门', alarm.responseDepts),
        line('报警状态', alarm.statuses),
      ];
  const kept = lines.filter((item): item is string => Boolean(item));
  return kept.length > 0 ? kept.join('；') : '无（仅看板当前筛选范围）';
}

/** 展开区：确认 / 处理 / 消警 一组一行，读起来就是业务链路 */
const ExpandGroups: FC<{
  groups: { phase: string; fields: { label: string; value: ReactNode }[] }[];
}> = ({ groups }) => (
  <div style={{ display: 'grid', gap: 6, padding: '4px 0' }}>
    {groups.map((group) => (
      <div
        key={group.phase}
        style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: 8 }}
      >
        <Typography.Text type="secondary">{group.phase}</Typography.Text>
        <div
          style={{
            display: 'grid',
            /*
              三行（确认 / 处理 / 消警）共用同一套列轨道：`auto-fill` 会保留空轨道，
              所以 4 个字段的「处理」行和第 3 个字段的其它行，列起点仍然对得上。
              用 `auto-fit` 时每个容器会把自己那行的空轨道折掉——3 个字段的行被拉成
              3 等份、4 个字段的行是 4 等份，同一列在两行之间就差出半格。
            */
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: '2px 16px',
          }}
        >
          {group.fields.map((field) => (
            <span key={field.label}>
              <Typography.Text type="secondary" style={{ marginRight: 6 }}>
                {field.label}
              </Typography.Text>
              {field.value}
            </span>
          ))}
        </div>
      </div>
    ))}
  </div>
);

export const DrilldownProvider: FC<{
  /** 看板当前生效的筛选条件，作为下钻继承的基底 */
  filter: DashboardFilter;
  children: ReactNode;
}> = ({ filter, children }) => {
  const { styles, cx } = useDrilldownStyles();
  const [request, setRequest] = useState<DrilldownRequest | null>(null);
  /** 弹窗里当前生效的条件副本；重新打开弹窗时回到初始条件 */
  const [criteria, setCriteria] = useState<WorkCriteria | AlarmCriteria | null>(
    null,
  );
  const [exporting, setExporting] = useState(false);
  const [detailFilter, setDetailFilter] = useState<DashboardFilter>(filter);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [selectedWork, setSelectedWork] = useState<WorkTicket | null>(null);
  const [workView, setWorkView] = useState<WorkView>(DEFAULT_WORK_VIEW);

  const cloneCriteria = <T extends WorkCriteria | AlarmCriteria>(value: T): T =>
    JSON.parse(JSON.stringify(value)) as T;

  const open = (next: DrilldownRequest) => {
    setRequest(next);
    setDragOffset({ x: 0, y: 0 });
    setWorkView(DEFAULT_WORK_VIEW);
    const initial = initialCriteriaOf(next, filter);
    setCriteria(cloneCriteria(initial));
    // 查询基底：条件全部由弹窗里的筛选控件表达，所以这里清空看板条件，
    // 只留「数据有哪几天」这一个边界，避免同一条件被算两遍。
    setDetailFilter({
      ...filter,
      dateRange: [DATA_MIN_DATE, TODAY],
      kinds: [],
      areas: [],
      lifecycleStatuses: [],
      workStatuses: [],
      applicantUnits: [],
      alarmTypes: [],
      alarmPriorities: [],
      responseDepts: [],
    });
  };

  /**
   * 重置 = 回到打开弹窗那一刻的条件（看板条件 + 被点的那个对象），不是「清空条件」。
   * 已经是初始条件时给一句提示：条件没变，表格一个像素都不会动，
   * 静默返回只会让人以为按钮坏了。
   */
  const reset = () => {
    if (!request) return;
    const initial = initialCriteriaOf(request, filter);
    if (sameCriteria(criteria, initial)) {
      message.info('当前已是初始筛选条件，无需重置');
      return;
    }
    setCriteria(cloneCriteria(initial));
  };

  const close = () => {
    setRequest(null);
    setCriteria(null);
    setSelectedWork(null);
    setWorkView(DEFAULT_WORK_VIEW);
  };

  const isWork = request?.kind === 'work';

  const workRows = useMemo(
    () =>
      isWork && criteria
        ? queryWorks(criteria as WorkCriteria, detailFilter)
        : [],
    [isWork, criteria, detailFilter],
  );
  const treeRows = useMemo(
    () => (isWork ? buildWorkTreeRows(workRows, workTickets) : []),
    [isWork, workRows],
  );
  const workTableColumns = toTableColumns(
    workColumns
      .filter((column) => column.key !== 'ticketType')
      .map((column) => ({
        ...column,
        width: WORK_TABLE_COLUMN_WIDTHS[column.key] ?? column.width,
      })),
    setSelectedWork,
  ).map((column) =>
    column.key !== 'code'
      ? column
      : {
          ...column,
          fixed: 'left' as const,
          className: styles.workCodeFixed,
          width: WORK_CODE_COLUMN_WIDTH,
          render: (_value: unknown, row: WorkTreeRow) => (
            <div
              className={cx(
                styles.workCode,
                row.ticketKind === '任务票' && styles.workCodeTask,
              )}
            >
              <Button
                type="link"
                size="small"
                style={{ height: 'auto', minWidth: 0, padding: 0 }}
                onClick={() => setSelectedWork(row)}
              >
                {row.code}
              </Button>
              <span className={styles.workMeta}>
                <span
                  className={cx(
                    styles.workKindBadge,
                    row.ticketKind === '任务票' && styles.workKindTask,
                  )}
                >
                  {row.ticketKind === '任务票'
                    ? row.ticketKind
                    : typeLevelText(row)}
                </span>
                {row.ticketKind === '任务票' ? (
                  <span className={styles.taskCount}>
                    （{taskWorkCount.get(row.id) ?? 0}张作业票）
                  </span>
                ) : null}
              </span>
            </div>
          ),
        },
  );
  const alarmRows = useMemo(
    () =>
      !isWork && criteria
        ? queryAlarms(criteria as AlarmCriteria, detailFilter)
        : [],
    [isWork, criteria, detailFilter],
  );
  const selectedParent = selectedWork?.parentId
    ? workTickets.find((work) => work.id === selectedWork.parentId)
    : undefined;
  const selectedChildren = selectedWork
    ? workTickets.filter((work) => work.parentId === selectedWork.id)
    : [];
  const selectedWorkGroups = selectedWork
    ? [
        {
          phase: '基本信息',
          fields: [
            { label: '作业编号', value: selectedWork.code },
            { label: '作业内容', value: selectedWork.workName },
            { label: '票据类型', value: selectedWork.jobTypeName },
            { label: '票据级别', value: selectedWork.workLevel || '—' },
            { label: '作业区域', value: selectedWork.areaName },
            { label: '申请单位', value: applicationUnitOf(selectedWork) },
            // 作业单位与申请部门照常列出：承包商票里「谁干活」和「谁申请」不是同一个单位
            {
              label: '作业单位',
              value: selectedWork.isContractor
                ? `${selectedWork.workUnitName}（承包商）`
                : selectedWork.workUnitName,
            },
            { label: '申请部门', value: selectedWork.applicantDeptName },
          ],
        },
        ...workExpandGroups(selectedWork),
        {
          phase: '关联关系',
          fields: [
            {
              label: '所属任务票',
              value: selectedParent?.code ?? '—',
            },
            {
              label: '关联子票',
              value: selectedChildren.length
                ? selectedChildren.map((work) => work.code).join('、')
                : '—',
            },
          ],
        },
      ]
    : [];

  const countBy = <T,>(rows: T[], pick: (row: T) => string) => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const key = pick(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  };

  const workFacet = useMemo(() => {
    const current = (criteria ?? {}) as WorkCriteria;
    const without = (key: keyof WorkCriteria) =>
      queryWorks({ ...current, [key]: undefined }, detailFilter);
    /**
     * 作业状态是两级维度（已终止 → 手动终止 / 自动终止）：
     * 算这一维的选项条数时把两级条件一起摘掉，否则选了子集后其它选项会被压成 0。
     */
    const withoutStatus = queryWorks(
      { ...current, lifecycleStatuses: undefined, workStatuses: undefined },
      detailFilter,
    );
    return {
      kinds: countBy(without('kinds'), (row) => kindKey(workKindOf(row))),
      areas: countBy(without('areas'), (row) => row.areaName),
      lifecycleStatuses: countBy(withoutStatus, (row) =>
        lifecycleStatusOf(row.workStatus),
      ),
      terminationKinds: countBy(
        withoutStatus.filter(isTerminatedWork),
        (row) => terminationKindOf(row) ?? '',
      ),
      applicantUnits: countBy(without('applicantUnits'), applicationUnitOf),
      riskLevels: countBy(without('riskLevels'), (row) => row.riskLevel),
    };
  }, [criteria, detailFilter]);

  const alarmFacet = useMemo(() => {
    const current = (criteria ?? {}) as AlarmCriteria;
    const without = (key: keyof AlarmCriteria) =>
      queryAlarms({ ...current, [key]: undefined }, detailFilter);
    const workOf = (alarm: AlarmRecord) =>
      workTickets.find((work) => work.id === alarm.workId);
    return {
      alarmTypes: countBy(without('alarmTypes'), (row) => row.alarmType),
      priorities: countBy(without('priorities'), (row) => row.priority),
      areas: countBy(without('areas'), (row) => row.areaName),
      responseDepts: countBy(
        without('responseDepts'),
        (row) => row.responseDept,
      ),
      statuses: countBy(without('statuses'), alarmStatusOf),
      kinds: countBy(without('kinds'), (row) => {
        const work = workOf(row);
        return work ? kindKey(workKindOf(work)) : '';
      }),
      lifecycleStatuses: countBy(without('lifecycleStatuses'), (row) => {
        const work = workOf(row);
        return work ? lifecycleStatusOf(work.workStatus) : '';
      }),
      applicantUnits: countBy(without('applicantUnits'), (row) => {
        const work = workOf(row);
        return work ? applicationUnitOf(work) : '';
      }),
    };
  }, [criteria, detailFilter]);

  const selectProps = {
    ...FACET_SELECT,
    style: { minWidth: 188 },
    optionRender: (option: {
      label?: ReactNode;
      data: { count?: number; unit?: string };
    }) => (
      <FacetOptionContent
        label={option.label}
        count={option.data.count}
        unit={option.data.unit}
      />
    ),
  };

  const patchCriteria = (patch: Partial<WorkCriteria & AlarmCriteria>) =>
    setCriteria((prev) => ({ ...(prev ?? {}), ...patch }));

  const caller = useMemo<DrilldownCaller>(
    () => ({
      open,
      /**
       * scope → 条件。类目名就是条件本身的那几张图走这里；
       * 其余图（需要区分系列 / 时间桶的）在面板里自己给条件。
       */
      byScope: (scope, params) => {
        const name = params.name;
        if (!name) return;
        if (scope === 'workType')
          return open({
            kind: 'work',
            title: `厂区作业总数 · ${name}`,
            work: { kinds: [{ workType: name as WorkType, workLevel: '' }] },
          });
        if (scope === 'applicationUnit')
          return open({
            kind: 'work',
            title: `申请单位统计 · ${name}`,
            work: { applicantUnits: [name] },
          });
        if (scope === 'lifecycle')
          return open({
            kind: 'work',
            title: `作业状态分布 · ${name}`,
            work: { lifecycleStatuses: [name as LifeCycleStatus] },
          });
        if (scope === 'areaRank')
          return open({
            kind: 'work',
            title: `作业区域频次排行 · ${name}`,
            work: { areas: [name] },
          });
        if (scope === 'alarmTrend' && params.from && params.to)
          return open({
            kind: 'alarm',
            title: `报警时段分析 · ${name}`,
            alarm: { dateRange: [params.from, params.to] },
          });
        if (scope === 'alarmClosure')
          return open({
            kind: 'alarm',
            title: `报警类型与处置闭环 · ${name}`,
            alarm: { alarmTypes: [name as AlarmType] },
          });
        if (scope === 'violation')
          return open({
            kind: 'alarm',
            title: `作业违规报警分析 · ${name}`,
            alarm: { areas: [name] },
          });
        return undefined;
      },
    }),
    [filter],
  );

  const handleExport = async () => {
    if (!request || !criteria) return;
    setExporting(true);
    try {
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
      // 条件说明按弹窗筛选控件里那份状态生成，与用户眼前看到的完全一致
      const conditionText = criteriaConditionText(criteria, Boolean(isWork));
      const effectiveRange = criteria.dateRange ?? filter.dateRange;
      const meta = [
        `看板：特殊作业数据看板`,
        `明细来源：${request.title}`,
        `当前${isWork ? workDateFieldLabel((criteria as WorkCriteria).dateField ?? 'applicationTime') : '报警时间'}范围：${effectiveRange[0]} ~ ${effectiveRange[1]}`,
        `穿透条件：${conditionText}`,
        `导出时间：${stamp}`,
        `口径说明：未处置报警 = 待确认或待处理且只计一次；作业数只算子票与单票`,
        `字段边界：只使用系统默认字段与系统内部字段（不含 field_source=2 自定义字段）`,
      ];
      if (isWork) {
        await downloadDetailXlsx<WorkTicket>({
          filename: `特殊作业明细_作业_${effectiveRange[1]}.xlsx`,
          sheetName: '作业明细',
          columns: workColumns,
          rows: workRows,
          meta,
        });
      } else {
        await downloadDetailXlsx<AlarmRecord>({
          filename: `特殊作业明细_报警_${effectiveRange[1]}.xlsx`,
          sheetName: '报警明细',
          columns: alarmColumns,
          rows: alarmRows,
          meta,
        });
      }
    } finally {
      setExporting(false);
    }
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    const panel = handle.closest('.ant-modal-container');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const origin = { x: event.clientX, y: event.clientY };
    const base = dragOffset;
    const clamp = (value: number, min: number, max: number) =>
      Math.min(max, Math.max(min, value));
    const move = (moveEvent: PointerEvent) =>
      setDragOffset({
        x: clamp(
          base.x + moveEvent.clientX - origin.x,
          160 - rect.right,
          window.innerWidth - rect.left - 160,
        ),
        y: clamp(
          base.y + moveEvent.clientY - origin.y,
          -rect.top,
          window.innerHeight - rect.top - 48,
        ),
      });
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const rangePicker = (
    <DatePicker.RangePicker
      allowClear={false}
      value={
        (criteria as WorkCriteria | AlarmCriteria | null)?.dateRange
          ? [
              dayjs((criteria as WorkCriteria | AlarmCriteria).dateRange?.[0]),
              dayjs((criteria as WorkCriteria | AlarmCriteria).dateRange?.[1]),
            ]
          : undefined
      }
      onChange={(dates) => {
        if (!dates?.[0] || !dates[1]) return;
        patchCriteria({
          dateRange: [
            dates[0].format('YYYY-MM-DD'),
            dates[1].format('YYYY-MM-DD'),
          ],
        });
      }}
    />
  );

  return (
    <drilldownContext.Provider value={caller}>
      {children}
      <Modal
        open={request !== null}
        title={
          request ? (
            <div
              onPointerDown={startDrag}
              style={{ cursor: 'move', userSelect: 'none' }}
            >
              明细 · {request.title}
            </div>
          ) : null
        }
        width="min(1360px, 94vw)"
        onCancel={close}
        footer={null}
        destroyOnHidden
        styles={{
          body: { paddingTop: 12 },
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
        <Space size={[8, 8]} wrap style={{ marginBottom: 12, width: '100%' }}>
          {isWork ? (
            <Space.Compact>
              <Select<WorkDateField>
                aria-label="作业时间字段"
                style={{ width: 132 }}
                value={
                  (criteria as WorkCriteria)?.dateField ?? 'applicationTime'
                }
                options={WORK_DATE_FIELDS.map((field) => ({
                  value: field,
                  label: workDateFieldLabel(field),
                }))}
                onChange={(dateField) => patchCriteria({ dateField })}
              />
              {rangePicker}
            </Space.Compact>
          ) : (
            <Space size={8}>
              <Typography.Text
                type="secondary"
                style={{ whiteSpace: 'nowrap', alignSelf: 'center' }}
              >
                报警时间
              </Typography.Text>
              {rangePicker}
            </Space>
          )}
          {isWork ? (
            <>
              {/* 看板筛选项怎么摆，明细里就怎么摆：作业票类型也是一个父子树 */}
              <TreeSelect
                multiple
                treeCheckable
                showSearch
                allowClear
                treeDefaultExpandAll
                showCheckedStrategy={TreeSelect.SHOW_PARENT}
                maxTagCount="responsive"
                placeholder="全部作业票类型"
                style={{ minWidth: 216 }}
                popupMatchSelectWidth={false}
                styles={{ popup: { root: { minWidth: 240 } } }}
                treeNodeFilterProp="title"
                treeNodeLabelProp="label"
                value={((criteria as WorkCriteria)?.kinds ?? []).map(kindKey)}
                treeData={kindTreeData(workFacet.kinds)}
                treeTitleRender={renderKindTreeTitle}
                tagRender={renderKindTag}
                onChange={(keys: string[]) =>
                  patchCriteria({ kinds: keys.map(parseKindKey) })
                }
              />
              <Select
                {...selectProps}
                placeholder="全部作业区域"
                value={(criteria as WorkCriteria)?.areas}
                options={facetOptions(config.areas, workFacet.areas, '张')}
                onChange={(areas) => patchCriteria({ areas })}
              />
              <LifecycleStatusFilter
                lifecycleStatuses={
                  (criteria as WorkCriteria)?.lifecycleStatuses ?? []
                }
                workStatuses={(criteria as WorkCriteria)?.workStatuses ?? []}
                lifecycleCounts={workFacet.lifecycleStatuses}
                terminationCounts={workFacet.terminationKinds}
                onChange={({ lifecycleStatuses, workStatuses }) =>
                  patchCriteria({ lifecycleStatuses, workStatuses })
                }
              />
              <ApplicantUnitFilter
                applicantUnits={
                  (criteria as WorkCriteria)?.applicantUnits ?? []
                }
                unitCounts={workFacet.applicantUnits}
                onChange={(applicantUnits) => patchCriteria({ applicantUnits })}
              />
            </>
          ) : (
            <>
              <Select
                {...selectProps}
                placeholder="全部报警类型"
                value={(criteria as AlarmCriteria)?.alarmTypes}
                options={facetOptions(ALARM_TYPES, alarmFacet.alarmTypes, '条')}
                onChange={(alarmTypes) => patchCriteria({ alarmTypes })}
              />
              <Select
                {...selectProps}
                placeholder="全部报警优先级"
                value={(criteria as AlarmCriteria)?.priorities}
                options={facetOptions(
                  ALARM_PRIORITIES,
                  alarmFacet.priorities,
                  '条',
                  priorityLabel,
                )}
                onChange={(priorities) => patchCriteria({ priorities })}
              />
              <Select
                {...selectProps}
                placeholder="全部作业区域"
                value={(criteria as AlarmCriteria)?.areas}
                options={facetOptions(config.areas, alarmFacet.areas, '条')}
                onChange={(areas) => patchCriteria({ areas })}
              />
              <Select
                {...selectProps}
                placeholder="全部责任部门"
                value={(criteria as AlarmCriteria)?.responseDepts}
                options={facetOptions(
                  config.responseDepts,
                  alarmFacet.responseDepts,
                  '条',
                )}
                onChange={(responseDepts) => patchCriteria({ responseDepts })}
              />
              <Select
                {...selectProps}
                placeholder="全部报警状态"
                value={(criteria as AlarmCriteria)?.statuses}
                options={facetOptions(
                  ALARM_STATUSES,
                  alarmFacet.statuses,
                  '条',
                )}
                onChange={(statuses) => patchCriteria({ statuses })}
              />
            </>
          )}
        </Space>
        {/*
          条件只在这里的控件上表达（与人员定位看板一致）：被点出来的那个对象
          已经填进对应下拉，清空或改选都会立刻重算列表；条数在分页里显示一次。
        */}
        <Space
          size={8}
          style={{
            marginBottom: 8,
            width: '100%',
            justifyContent: isWork ? 'space-between' : 'flex-end',
          }}
        >
          {isWork ? (
            <Space size={8}>
              <Typography.Text type="secondary">列表视图</Typography.Text>
              <Segmented
                value={workView}
                options={[...WORK_VIEWS]}
                onChange={setWorkView}
              />
            </Space>
          ) : null}
          <Space size={8}>
            <Button onClick={reset}>重置筛选条件</Button>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={handleExport}
            >
              导出明细
            </Button>
          </Space>
        </Space>

        {isWork ? (
          <Table<WorkTreeRow>
            key={workView}
            className={styles.workTable}
            size="small"
            rowKey="id"
            columns={workTableColumns}
            dataSource={workView === DEFAULT_WORK_VIEW ? treeRows : workRows}
            rowClassName={(row) =>
              workView === '票据视图'
                ? 'work-flat-row'
                : row.ticketKind === '任务票'
                  ? 'work-task-row'
                  : row.ticketKind === '子票'
                    ? 'work-child-row'
                    : 'work-single-row'
            }
            tableLayout="fixed"
            scroll={{
              x: 'max-content',
              y: 'max(240px, calc(100vh - 500px))',
            }}
            pagination={{
              defaultPageSize: 100,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showQuickJumper: true,
              showTotal: () => `共 ${workRows.length} 张作业票（单票 + 子票）`,
            }}
            expandable={
              workView === DEFAULT_WORK_VIEW
                ? {
                    childrenColumnName: 'children',
                    defaultExpandAllRows: true,
                    fixed: 'left',
                    indentSize: 20,
                  }
                : undefined
            }
            locale={{
              emptyText: <Empty description="当前条件下没有匹配的作业票" />,
            }}
          />
        ) : (
          <Table<AlarmRecord>
            size="small"
            rowKey="id"
            columns={toTableColumns(alarmColumns)}
            dataSource={alarmRows}
            tableLayout="fixed"
            scroll={{ y: 'max(240px, calc(100vh - 500px))' }}
            pagination={{
              defaultPageSize: 100,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showQuickJumper: true,
              showTotal: (total) => `共 ${total} 条`,
            }}
            expandable={{
              expandedRowRender: (row) => (
                /*
                  缩进到「报警时间」列的内容起点，与人员定位看板同一处理：
                  展开块原本贴着表格左缘，确认 / 处理 / 消警 会落在展开图标的槽里，
                  读起来像图标的标签而不是这一行的下一层内容。
                  48 = 展开列宽（antd Table 默认 48）；用逻辑属性，方向翻转也不会错。
                */
                <div style={{ paddingInlineStart: 48 }}>
                  <ExpandGroups groups={alarmExpandGroups(row)} />
                </div>
              ),
            }}
            locale={{
              emptyText: <Empty description="当前条件下没有匹配的报警" />,
            }}
          />
        )}
      </Modal>
      <Drawer
        open={selectedWork !== null}
        placement="right"
        size="min(640px, 92vw)"
        title={
          selectedWork
            ? `${selectedWork.ticketKind === '任务票' ? '任务详情' : '票据详情'} · ${selectedWork.code}`
            : undefined
        }
        onClose={() => setSelectedWork(null)}
        destroyOnHidden
        zIndex={1100}
      >
        {selectedWork ? <ExpandGroups groups={selectedWorkGroups} /> : null}
      </Drawer>
    </drilldownContext.Provider>
  );
};
