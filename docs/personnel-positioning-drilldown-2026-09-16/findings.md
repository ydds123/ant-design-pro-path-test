# 发现与决策

## 需求（用户原话要点）

- 点击图表内容 → 弹出弹窗（不是抽屉、不是跳页）。
- 条件继承：当前统计区间、人员类型、区域、报警类型，再叠加被点对象。
- 弹窗内可进一步筛选，列表支持导出。
- 人员快照只选「哪一天」→ 最终确认**锁死**在看板快照日。
- 报警明细列：区域 / 时间 / 类型 / 人员 / 人员类型 / 状态 / 确认时长 / 处理时长 / 消警时长。
- 人员快照列：快照日 / 区域 / 人员 / 人员类型 / 在线状态 / 最后上报。

## 代码事实

### 数据与配置（`data/dashboard-config.json`）

- `periodDates` 57 天（2024-03-01 ~ 2024-04-26）；`snapshotDates` 只有 4 天（03-31 / 04-19 / 04-25 / 04-26）。
- `areas` 11、`alarmTypes` 12、`alarmStatuses` 5、`personTypes` 3；报警 882 条、人员快照 4884 条。
- 近 7 天（04-20 ~ 04-26）：报警总数 128，其中待处理 18、已处理未消警 24、已消警 52。

### 聚合口径（`aggregate.ts`）

- `resolveSnapshotPair` 由筛选区间推导当前快照日 → 下钻传 `data.online.snapshotDate` 就等于继承筛选。
- `computeAreaPopulation` 用当前快照那一天的数据；`filterPositions` 恒等过滤 `online`。

### 下钻相关文件

| 文件 | 内容 |
|------|------|
| `detail.ts` | `DetailFilter` / `DrilldownScope` / `translate` / `initialDetailFilter` / `queryAlarms` / `queryPositions` / 列定义 / `buildDetailCsv` |
| `csv.ts` | `downloadCsv`（BOM），看板导出与明细导出共用 |
| `drilldown.tsx` | `DrilldownProvider` / `useDrilldown` / 弹窗 UI（只保留 React 部分） |
| `chart.tsx` | `Chart` 的 `scope` + `chart.on('click')` |
| `panels.tsx` | 8 个 `PanelCard` 挂 `scope`；8 张指标卡挂 `onClick` |
| `detail.test.ts` | 22 项验收断言 |

## 技术决策

| 决策 | 理由 |
|------|------|
| 条件翻译与初始条件计算放 `detail.ts`（纯逻辑） | 面板只声明 scope，口径只有一份；且不依赖 React 即可单测 |
| 人员快照 `range` 两端填同一天 | 快照是时点观测，区间求和无意义 |
| 人员快照日期锁死 | 4 个快照日之外必然是 0 条，做成可改控件等于提供假选项 |
| 列定义由 `alarmColumns` / `positionColumns` 统一提供 | 表格与导出共用，避免列漂移 |

## 浏览器实测结论（2026-09-16）

| 操作 | 结果 |
|------|------|
| 点「总厂区人数」指标卡 | 弹窗「明细 · 当前在线人数 · 总厂区人数」，**共 1268 条** = 卡片 1,268 ✓ |
| 弹窗内选人员类型「内部员工」 | **共 682 条** = 卡片 682 ✓ |
| 点「回到看板条件」 | 回到 **共 1268 条** ✓ |
| 快照日文案 | 「快照日 2024-04-26（与看板一致，不可改）」✓ |
| 分页 | 1268 条 → 26 页，每页 50 ✓ |
| 点饼图「已消警」扇区 | 弹窗「明细 · 报警闭环状态 · 已消警」，**共 52 条** = 40.63% × 128 ✓ |

### 折线默认窗口跟随数据（追加功能点）

| 粒度 | 区间 | 报警趋势 | 聚集风险趋势 | 说明 |
|------|------|---------|-------------|------|
| 年 | 01-01 ~ 12-31 | 03-01 ~ 04-30 | 03-01 ~ 04-30 | 两张一致；数据段 03-01~04-26 整段罩住（改之前是 01-01~01-10，全空） |
| 月 | 04-01 ~ 04-30 | 04-01 ~ 04-28 | 04-01 ~ 04-28 | 两张一致；整月一屏 |
| 周 | 04-20 ~ 04-26 | 04-20 ~ 04-26 | 04-20 ~ 04-26 | 无窗口（本来就不溢出） |
| 日 | 04-26 | 单点 | 单点 | 无窗口 |

**踩过的坑**：第一版把窗口宽度按「数据区段占区间的比例」分档（< 一半就整段铺开）。
两张图的 `readable`（每图按自己的绘图区宽度算）本来就差一格，加上 HMR 期间
`keepWindow` 会给其中一张保留旧窗口，结果同一区间下并排的两张折线图显示了
不同的日期段（上面整月、下面 04-01~04-11）。改为「宽度只看 count」后消失。

### 滑块轨道的数据色带

`SliderZoomView` 内部的绘制层级（由源码里的 z2 决定）：

| z2 | 元素 | 配置项 |
|----|------|--------|
| −40 | 灰色背景轨 | `backgroundColor` |
| −20 | 数据阴影面积 | `dataBackground.areaStyle` / 窗口内 `selectedDataBackground.areaStyle` |
| −19 | 数据阴影轮廓 | 同上 `.lineStyle` |
| 0 | 选中窗口蒙版 | `fillerColor` |
| 5 / 10 | 手柄 / 手柄标签 | 已设成透明 |

所以要「窗口不盖住颜色」，光调色带没用——必须同时压淡 `fillerColor`。

浏览器实测（年区间）：两条折线图的滑块上都出现蓝色带，窗口内 0.45、窗口外 0.2，
`fill-opacity` 与设定值一致；条形图的滑块不带色带、蒙版仍是 0.4。

### 下拉框的中文筛选（筛选区 + 下钻弹窗）

**现象**：区域下拉输中文一个都搜不到。

**根因**：`rc-select` 的默认过滤是拿 **option.value** 去匹配——
`useFilterOptions.js` 里，平铺选项走 `includes(option[fieldValue], search)`，
只有分组选项才匹配 label。我们的 value 是编码（`AREA_PROD` / `out_of_bounds`），
所以输「生产」搜不到、输「AREA」反而能搜出一串（已实测确认）。

**修法**：给 Select 加 `optionFilterProp="label"`，改按显示名做子串匹配。
筛选区三个（人员类型 / 区域 / 报警类型）与下钻弹窗四个（区域 / 人员类型 /
报警类型 / 状态）都加上——同一个根因，一起修。

**未做**：拼音 / 首字母（输 `scq` 找「生产区」）。那要引拼音库，先不动。

### 下钻弹窗的可拖拽标题栏

- antd 6.4.3 的 `Modal` **没有** `draggable`：`@rc-component/dialog/lib/IDialogPropTypes.d.ts`
  里没有这个字段，antd 的 Modal 类型里也没有（`rg draggable node_modules/antd/lib` 只命中
  Avatar 和 Tree）。antd 5 的 `draggable` 在换底层时丢了。
- 面板 DOM 层级：`.ant-modal-title` → `.ant-modal-header` → **`.ant-modal-container`**（面板，
  `position: relative`）→ `.ant-modal` → `.ant-modal-wrap`（fixed）。位移写在 container 上。
- `.ant-modal-container` 的 `transition` 是 `all`（时长为 0，本来就不会有补间），
  拖拽时仍显式写 `transition: none` 兜底。
- 自动化验收用的是 `tab.drag([x1,y1],[x2,y2])`——参数必须是数组形式的两个点，
  传 `{x,y}` 对象会报「requires an element index or point」。

### 「每页条数」点了没反应

**根因**：给 Table 的 pagination 传了 `pageSize: 50`。antd 的
`table/hooks/usePagination.js` 里是

```js
const mergedPagination = mergeProps(innerPagination, paginationObj, { total });
```

传入的配置覆盖内部状态 ⇒ `pageSize` 变成受控值，用户选完条数被这个常量按回去，
表现就是「点了没反应」（实测选 10 条/页后表格仍是 50 行）。

**修法**：用 `defaultPageSize: 50`（非受控），默认值不变、用户可改。

**实测**：50 → 50 行/26 页；选 10 → 10 行/127 页；选 20 → 20 行/64 页。

### 明细表格的高度：scroll.y 是 max-height 而不是固定高度

`@rc-component/table/lib/Table.js` 里：

```js
if (fixHeader) {
  scrollYStyle = { overflowY: hasData ? 'scroll' : 'auto', maxHeight: scroll.y };
}
```

所以给一个大的 `scroll.y` 不会把短表格撑高——数据少时表格按内容自然收短。
「行多才变长」不需要额外逻辑，只要把上限从写死的 380 放开成视口相关值。

高度常量推导（1280 高视口的实测值）：

- 弹窗顶部留白 100 + 底部同样留 100 = 200
- 弹窗里除表格外的部分 = 263（标题 24 / 筛选行 32 / 按钮行 + 边距 / 分页 24 / 内边距）
- 行高 39、表头 39

分档阈值取「数据区段跨度 < 区间的一半」。理由：月区间里如果也整段铺开，
一个月的点会被压到每点十几个像素，日间起伏反而看不出来；而年区间里不铺开，
用户得拖四五次滑块才能把 3~4 月看完。

窗口只是视图，`xAxis.data` 仍保留全部 366 格（`filterMode: 'none'`），
数值轴刻度也不会因为窗口而变——用户依旧可以用滑块平移、用 Ctrl/⌘+滚轮 缩放。

### 自动化能力边界（重要）

本次用的浏览器自动化 `locator.click({ position })` **不生效**，实际永远点击元素中心。
条形图的元素中心落在「浅灰轨道」（`showBackground` 画的非交互装饰）上，因此
**条形图/折线图的下钻无法用这套自动化点击验证**——这是工具限制，不是功能缺陷：
zrender 的命中测试对彩色条本身是有效的（`document.elementFromPoint` 返回彩色 path）。

需要人工点一次条形/折线确认；或者按下面的可选项把整行做成可点。

## 遇到的问题

| 问题 | 解决方案 |
|------|---------|
| 卡片数组 `patch` 联合类型推断失败 | `lowBattery` 补 `patch: {}`；`range` 标注元组 |
| 开发服务器冷启动偶发在 CSS 转换阶段崩（`@utoo/pack` 竞态） | 直接重试即可启动 |
| 带 `MOCK=none` 启动会让登录 mock 失效 | 用 `cross-env UMI_ENV=dev max dev` |

## 资源

- 页面：`http://localhost:8000/personnel-positioning-dashboard`（演示账号 admin / ant.design）
- 数据生成：`node scripts/generate-personnel-positioning-data.mjs`
