/**
 * 特殊作业数据看板
 *
 * 页面结构：口径说明（页头）→ 筛选区 → 4 张指标卡 → 8 张图。
 * 所有数字来自 data/ 下的 JSON 明细，聚合口径在 model.ts，明细列在 detail.ts。
 *
 * 与人员定位看板的关系：只共用图表与卡片这些通用基础件（chart.tsx / components.tsx /
 * palette.ts / xlsx.ts 各自一份副本），领域代码完全独立——改这里不会影响人员定位看板。
 */
import {
  DownloadOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Button,
  Card,
  Col,
  ConfigProvider,
  DatePicker,
  message,
  Row,
  Segmented,
  Select,
  Space,
  Tooltip,
  TreeSelect,
  Typography,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import { type FC, useMemo, useState } from 'react';
import { PanelHint, type PanelHintContent } from './components';
import { downloadDataXlsx } from './data-export';
import { DrilldownProvider } from './drilldown';
import {
  ApplicantUnitFilter,
  FACET_SELECT,
  facetOptions,
  kindTreeData,
  LifecycleStatusFilter,
  renderFacetOption,
  renderKindTag,
  renderKindTreeTitle,
} from './facets';
import {
  alarmFacetCounts,
  autoTrendBucket,
  buildDashboardData,
  config,
  DATA_MIN_DATE,
  DEFAULT_FILTER,
  TODAY,
  type TrendBucket,
  workFacetCounts,
} from './model';
import {
  AlarmClosurePanel,
  AlarmTrendPanel,
  ApplicantUnitPanel,
  AreaRankPanel,
  LifecyclePanel,
  MetricsRow,
  TerminationPanel,
  ViolationPanel,
  WorkTypePanel,
} from './panels';
import {
  ALARM_PRIORITIES,
  ALARM_TYPES,
  type DashboardFilter,
  kindKey,
  parseKindKey,
  priorityLabel,
  WORK_DATE_FIELDS,
  type WorkDateField,
  workDateFieldLabel,
} from './types';

/** 与人员定位看板一致：宽屏三列、中屏两列、手机单列。 */
const CHART_COL = { xs: 24, md: 12, xl: 8 } as const;

/**
 * 草稿 / 已应用条件是不是同一份（重置按钮用它判断还有没有可回退的东西）。
 * 数组按**集合**比：勾上又取消、只是顺序变了，查询结果完全一致，就该算没变；
 * 时间范围讲顺序；票种先按 kindKey 归一化再比（对象数组没法直接排序）。
 */
const sameFilter = (a: DashboardFilter, b: DashboardFilter) => {
  const norm = (filter: DashboardFilter) =>
    JSON.stringify({
      ...filter,
      dateRange: filter.dateRange,
      kinds: filter.kinds.map(kindKey).sort(),
      areas: [...filter.areas].sort(),
      lifecycleStatuses: [...filter.lifecycleStatuses].sort(),
      workStatuses: [...filter.workStatuses].sort(),
      applicantUnits: [...filter.applicantUnits].sort(),
      alarmTypes: [...filter.alarmTypes].sort(),
      alarmPriorities: [...filter.alarmPriorities].sort(),
      responseDepts: [...filter.responseDepts].sort(),
    });
  return norm(a) === norm(b);
};

const FILTER_ROW: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '12px 16px',
};

const FilterLabel: FC<{ children: React.ReactNode }> = ({ children }) => (
  <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
    {children}
  </Typography.Text>
);

/** 与人员定位筛选区一致的作用范围说明。 */
const ScopeHint: FC<{ text: string }> = ({ text }) => {
  const { token } = theme.useToken();
  return (
    <Tooltip
      title={text}
      trigger={['hover', 'focus']}
      styles={{ root: { maxWidth: 380 } }}
    >
      <InfoCircleOutlined
        tabIndex={0}
        aria-label="筛选范围说明"
        style={{
          color: token.colorTextTertiary,
          cursor: 'help',
          fontSize: 13,
          margin: -6,
          padding: 6,
        }}
      />
    </Tooltip>
  );
};

type RangeMode = '日' | '周' | '月' | '年' | '自定义';

/** 趋势粒度选择：auto = 跟着统计区间自动推（与人员定位看板同款） */
type BucketChoice = TrendBucket | 'auto';

const BUCKET_OPTIONS: { value: BucketChoice; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
];

/** 趋势图标题左侧的粒度下拉：只管报警时段分析这一张图 */
const BucketSelect: FC<{
  value: BucketChoice;
  onChange: (value: BucketChoice) => void;
}> = ({ value, onChange }) => (
  <Select
    size="small"
    variant="borderless"
    style={{ width: 68 }}
    value={value}
    onChange={onChange}
    options={BUCKET_OPTIONS}
    popupMatchSelectWidth={false}
    aria-label="时间粒度"
  />
);

const RANGE_BY_MODE: Record<Exclude<RangeMode, '自定义'>, [string, string]> = {
  日: [TODAY, TODAY],
  周: [
    dayjs(TODAY)
      .subtract((dayjs(TODAY).day() + 6) % 7, 'day')
      .format('YYYY-MM-DD'),
    TODAY,
  ],
  月: [dayjs(TODAY).startOf('month').format('YYYY-MM-DD'), TODAY],
  年: [dayjs(TODAY).startOf('year').format('YYYY-MM-DD'), TODAY],
};

const INITIAL_FILTER: DashboardFilter = {
  ...DEFAULT_FILTER,
  dateRange: RANGE_BY_MODE.周,
};

/** 多选下拉：选项后面带上当前范围内的条数，免得选了个空维度 */
const multiProps = {
  ...FACET_SELECT,
  optionRender: renderFacetOption,
  style: { minWidth: 168 },
};

const Dashboard: FC = () => {
  const { token } = theme.useToken();
  /** draft = 表单里正在编辑的条件，applied = 图表与明细真正用的条件 */
  const [draft, setDraft] = useState<DashboardFilter>(INITIAL_FILTER);
  const [applied, setApplied] = useState<DashboardFilter>(INITIAL_FILTER);
  const [rangeMode, setRangeMode] = useState<RangeMode>('周');
  /** 报警时段分析的粒度：自动档跟着统计区间推（见 autoTrendBucket） */
  const [alarmBucket, setAlarmBucket] = useState<BucketChoice>('auto');
  const [exporting, setExporting] = useState(false);

  const data = useMemo(() => buildDashboardData(applied), [applied]);

  /**
   * 分面计数：算某一维的选项条数时先把这一维清空，
   * 否则已经选中的项会把没选的项压成 0，看起来像「这个选项没有数据」。
   */
  const workScope = (patch: Partial<DashboardFilter>) =>
    workFacetCounts({ ...draft, ...patch });
  const alarmScope = (patch: Partial<DashboardFilter>) =>
    alarmFacetCounts({ ...draft, ...patch });
  const applicantUnitCounts = workScope({ applicantUnits: [] }).applicantUnits;
  /**
   * 作业状态是两级维度（已终止 → 手动终止 / 自动终止），
   * 算这一维的选项条数时把两级条件一起摘掉，否则选了子集后父级与其它状态会被压成 0。
   */
  const statusScope = workScope({
    lifecycleStatuses: [],
    workStatuses: [],
  });
  const lifecycleCounts = statusScope.lifecycleStatuses;
  const terminationCounts = statusScope.terminationKinds;

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(applied),
    [draft, applied],
  );

  const patch = (next: Partial<DashboardFilter>) =>
    setDraft((prev) => ({ ...prev, ...next }));

  const trendBucket: TrendBucket =
    alarmBucket === 'auto'
      ? autoTrendBucket(rangeMode, applied.dateRange)
      : alarmBucket;

  const query = () => {
    setApplied(draft);
    message.success('已按当前条件刷新');
  };

  /**
   * 重置 = 回到初始条件。草稿和已应用条件**都比一次**：
   * 两边都是初始值时给一句提示（条件没变，图不会动，静默返回会被当成按钮坏了），
   * 否则把草稿里的未提交改动一起抹掉——控件看得见地回退，那种情况不该提示。
   * 与人员定位看板同一套判断。
   */
  const reset = () => {
    if (
      sameFilter(draft, INITIAL_FILTER) &&
      sameFilter(applied, INITIAL_FILTER)
    ) {
      message.info('当前已是初始筛选条件，无需重置');
      return;
    }
    setDraft(INITIAL_FILTER);
    setApplied(INITIAL_FILTER);
    setRangeMode('周');
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      /**
       * 导出的是**当前筛选条件下的数据**：作业票 + 报警记录两张表，行数跟页面上的数字同一口径，
       * 列用数据文件的全量业务字段（只去掉记录 ID、来源主键这类内部字段）。
       */
      const { workCount, alarmCount } = await downloadDataXlsx(applied);
      message.success(
        `已按当前条件导出：作业票 ${workCount} 张、报警记录 ${alarmCount} 条`,
      );
    } catch {
      // 导出失败要说出来：按钮转完圈什么都不发生，比报错更难查
      message.error('导出失败，请重试');
    } finally {
      setExporting(false);
    }
  };

  const boardHint: PanelHintContent = {
    what: '看八大特殊作业的规模、流程分布、区域集中度，以及作业过程报警的处置闭环。',
    read: config.calibers.map((item) => `${item.label}：${item.text}`),
    actions: [
      ['点击指标卡 / 图元', '打开对应的作业或报警明细列表'],
      ['明细里的筛选下拉', '被点中的条件已经填好，可以直接改选或清空'],
      [
        '导出',
        '按当前筛选条件导出作业票与报警记录，字段用数据文件的全量业务字段',
      ],
    ],
  };

  return (
    /**
     * 只在这个看板里把「辅助文字」抬到 AA 线以上，与人员定位看板同一处理：
     * antd 默认的 colorTextDescription / colorTextTertiary 是 α=0.45（对白底 3.35:1）、
     * colorTextPlaceholder 是 α=0.25（1.83:1），都低于正文要求的 4.5:1。
     * 受影响的是筛选行字段名、卡片副信息与角标、下拉框的「全部…」占位——
     * 都是 12–14px 的小字。用页面级 ConfigProvider 而不是改全局 theme token：
     * 同一个值在其他页面用得很广，改全站会顺手改掉一堆没人评审过的界面。
     * 0.55 对白底 ≈4.76:1：既过线，又比正文的 0.65 浅，层级没被压平。
     */
    <ConfigProvider
      theme={{
        token: {
          colorTextDescription: 'rgba(0, 0, 0, 0.55)',
          colorTextTertiary: 'rgba(0, 0, 0, 0.55)',
          colorTextPlaceholder: 'rgba(0, 0, 0, 0.55)',
        },
      }}
    >
      <DrilldownProvider filter={applied}>
        <PageContainer
          header={{
            title: (
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                特殊作业数据看板
                <PanelHint
                  content={boardHint}
                  whatLabel="这个看板看什么"
                  ariaLabel="看板说明"
                  maxWidth={380}
                />
              </span>
            ),
            subTitle: '作业流程 / 申请单位 / 区域集中度 / 报警处置闭环',
            extra: (
              <Tooltip title="按当前筛选条件导出作业票与报警记录；字段用数据文件的全量业务字段，不含记录 ID、来源主键等内部字段">
                <Button
                  icon={<DownloadOutlined />}
                  loading={exporting}
                  onClick={handleExport}
                >
                  导出数据
                </Button>
              </Tooltip>
            ),
          }}
        >
          <Card
            variant="borderless"
            style={{ marginBottom: 16 }}
            styles={{ body: { padding: 16 } }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={FILTER_ROW}>
                <ScopeHint text="所选时间字段用于作业指标和作业类图表；报警指标及报警类图表仍按报警时间统计。作业区域与申请单位会同步收窄报警类图表。" />
                <FilterLabel>统计区间</FilterLabel>
                <Segmented<RangeMode>
                  value={rangeMode}
                  options={['日', '周', '月', '年', '自定义']}
                  onChange={(value) => {
                    setRangeMode(value);
                    if (value !== '自定义')
                      patch({ dateRange: RANGE_BY_MODE[value] });
                  }}
                />
                <Space.Compact>
                  <Select<WorkDateField>
                    aria-label="作业统计时间字段"
                    value={draft.dateField}
                    style={{ width: 132 }}
                    options={WORK_DATE_FIELDS.map((field) => ({
                      value: field,
                      label: workDateFieldLabel(field),
                    }))}
                    onChange={(dateField) => patch({ dateField })}
                  />
                  <DatePicker.RangePicker
                    style={{ width: 240 }}
                    allowClear={false}
                    disabled={rangeMode !== '自定义'}
                    value={[
                      dayjs(draft.dateRange[0]),
                      dayjs(draft.dateRange[1]),
                    ]}
                    disabledDate={(current) =>
                      current.isBefore(dayjs(DATA_MIN_DATE), 'day') ||
                      current.isAfter(dayjs(TODAY), 'day')
                    }
                    onChange={(value) => {
                      if (!value?.[0] || !value?.[1]) return;
                      patch({
                        dateRange: [
                          value[0].format('YYYY-MM-DD'),
                          value[1].format('YYYY-MM-DD'),
                        ],
                      });
                    }}
                  />
                </Space.Compact>
                {/*
                作业票类型是一个**父子两级**的条件：类型是父级，级别是子级。
                所以这里只留一个控件（原来拆成「作业类型」+「作业级别」两个下拉）——
                拆开之后「动火全部级别 + 高处Ⅰ级」这种组合表达不出来：
                两个数组之间是 AND，等于同时要求「级别=全部」和「级别=Ⅰ级」。
              */}
                <FilterLabel>作业票类型</FilterLabel>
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
                  value={draft.kinds.map(kindKey)}
                  treeData={kindTreeData(workScope({ kinds: [] }).kinds)}
                  treeTitleRender={renderKindTreeTitle}
                  tagRender={renderKindTag}
                  onChange={(keys: string[]) =>
                    patch({ kinds: keys.map(parseKindKey) })
                  }
                />
                <FilterLabel>作业区域</FilterLabel>
                <Select
                  {...multiProps}
                  placeholder="全部区域"
                  value={draft.areas}
                  options={facetOptions(
                    config.areas,
                    workScope({ areas: [] }).areas,
                    '张',
                  )}
                  onChange={(value) => patch({ areas: value })}
                />
                <FilterLabel>作业状态</FilterLabel>
                <LifecycleStatusFilter
                  lifecycleStatuses={draft.lifecycleStatuses}
                  workStatuses={draft.workStatuses}
                  lifecycleCounts={lifecycleCounts}
                  terminationCounts={terminationCounts}
                  onChange={({ lifecycleStatuses, workStatuses }) =>
                    patch({ lifecycleStatuses, workStatuses })
                  }
                />
                <FilterLabel>申请单位</FilterLabel>
                <ApplicantUnitFilter
                  applicantUnits={draft.applicantUnits}
                  unitCounts={applicantUnitCounts}
                  onChange={(applicantUnits) => patch({ applicantUnits })}
                />
              </div>

              <div style={FILTER_ROW}>
                <ScopeHint text="报警类型、报警优先级与责任部门只影响报警指标和报警类图表，不改变作业票统计。" />
                <FilterLabel>报警类型</FilterLabel>
                <Select
                  {...multiProps}
                  placeholder="全部报警类型"
                  value={draft.alarmTypes}
                  options={facetOptions(
                    ALARM_TYPES,
                    alarmScope({ alarmTypes: [] }).alarmTypes,
                    '条',
                  )}
                  onChange={(value) => patch({ alarmTypes: value })}
                />
                <FilterLabel>报警优先级</FilterLabel>
                <Select
                  {...multiProps}
                  placeholder="全部优先级"
                  value={draft.alarmPriorities}
                  options={facetOptions(
                    ALARM_PRIORITIES,
                    alarmScope({ alarmPriorities: [] }).alarmPriorities,
                    '条',
                    // 与人员定位看板同一套叫法：一级紧急 / 二级重要 / 三级一般
                    priorityLabel,
                  )}
                  onChange={(value) => patch({ alarmPriorities: value })}
                />
                <FilterLabel>责任部门</FilterLabel>
                <Select
                  {...multiProps}
                  placeholder="全部责任部门"
                  value={draft.responseDepts}
                  options={facetOptions(
                    config.responseDepts,
                    alarmScope({ responseDepts: [] }).responseDepts,
                    '条',
                  )}
                  onChange={(value) => patch({ responseDepts: value })}
                />
                <Space size={8} style={{ marginLeft: 'auto' }}>
                  <Button
                    type="primary"
                    icon={<SearchOutlined />}
                    disabled={!dirty}
                    onClick={query}
                  >
                    查询
                  </Button>
                  <Button icon={<ReloadOutlined />} onClick={reset}>
                    重置
                  </Button>
                </Space>
              </div>
            </div>
          </Card>

          <MetricsRow data={data} />

          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            <Col {...CHART_COL}>
              <WorkTypePanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <ApplicantUnitPanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <LifecyclePanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <AreaRankPanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <TerminationPanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <AlarmTrendPanel
                data={data}
                bucket={trendBucket}
                bucketControl={
                  <BucketSelect value={alarmBucket} onChange={setAlarmBucket} />
                }
              />
            </Col>
            <Col {...CHART_COL}>
              <AlarmClosurePanel data={data} />
            </Col>
            <Col {...CHART_COL}>
              <ViolationPanel data={data} />
            </Col>
          </Row>

          <Typography.Text
            type="secondary"
            style={{ display: 'block', marginTop: 12, fontSize: 12 }}
          >
            数据来源：{config.source}｜范围：{config.scope}｜字段边界：
            <Tooltip title="只使用系统默认字段与系统内部字段，field_source=2 的自定义字段不进列表、筛选与导出">
              <span style={{ color: token.colorLink, cursor: 'help' }}>
                <InfoCircleOutlined /> 系统默认字段
              </span>
            </Tooltip>
          </Typography.Text>
        </PageContainer>
      </DrilldownProvider>
    </ConfigProvider>
  );
};

export default Dashboard;
