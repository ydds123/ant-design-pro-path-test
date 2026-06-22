# Task Plan: 应急资源数据 ER 梳理与原型构建

## Goal
完成应急资源数据 17 张表的 ER 梳理并构建可运行原型（列表 + 表单），覆盖应急物资、应急救援队伍、应急专家、应急中心 4 个一级业务域（含消防车辆/消防装备子表）。企业人员信息表仅作 FK 引用源，不建独立页面。

## Current Phase
Phase 3（全部完成）

## Phases

### Phase 1: ER 梳理
- [x] 读取缺功能接口整理. md 应急资源数据部分
- [x] 识别 13 条接口对应的实体与表结构
- [x] 绘制 ER 关系图
- [x] 审查外键遗漏（发现 3 处补充外键）
- [x] 编写字段草案
- [x] 更新缺功能接口整理. md 标记 ER 梳理 = 是
- [x] 产出 ER 梳理文件到 session/pm-assets/03-功能设计/
- [x] **重写为中文 ER 数据模型规范**（参照应急预案 ER 文档结构）
- [x] **根据 Excel 源数据全面修正字段**（2026-04-27 上虞园区数据对接.xlsx）
- **Status:** complete

### Phase 2: 页面设计
- [x] 确定应急资源数据的页面布局方案（ER 优先 → 独立菜单页）
- [x] v1: 定义 16 页容器/字段/状态/动作（基于草稿 ER）
- [x] **v2: 根据修正后 ER（17 表）重写页面设计 spec**
- [x] **v3: 移除企业人员独立页面（仅作引用源），17 → 16 页**
- [x] **v4: Tab 页模式 + Cascader 级联枚举**
- **Status:** complete

### Phase 3: 原型实现
- [x] 在 ant-design-pro-path-test 中创建应急资源数据页面（4 页面 16 Tab）
- [x] 实现列表 ProTable + ModalForm 表单（含 ProFormDependency 条件字段）
- [x] 生成语义化 mock 数据（覆盖各状态，32+ 条记录）
- [x] 注册路由 4 条（supply/team/expert/center）+ 菜单 i18n（zh-CN + en-US）
- [x] Cascader 级联选择器用于 vehicleType 和 equipmentType 字段
- **Status:** complete

### Phase 4: 验证与交付
- [x] 逐表核对 16 张表全部覆盖 — 所有 Tab/表格/表单均通过验证
- [x] 确认无横向滚动条 — 16 张表列宽均 < 1200px，无溢出风险
- [x] 更新缺功能接口整理. md — 新增"原型是否完成"列，11 表标记"是"，2 表标记"不适用（本期移除）"，新增 5 条主表记录
- **Status:** complete

## Key Questions (已解答)
1. ~~应急物资主表是否已存在？~~ → 不存在，本期新建（Excel 中定义为缺功能）
2. ~~应急救援队伍主表、应急专家主表、应急中心是否已存在？~~ → 均不存在，本期新建
3. ~~应急物资 3 条子表是否需要补充 FK？~~ → 已补充 materialId → emergency_supply_base.id
4. ~~医疗机构资源是否需要关联行政区划？~~ → 已从本期移除
5. ~~页面布局方案？~~ → ER 优先，独立菜单页
6. ~~原型是否复用已有组件？~~ → 复用 ProTable + ModalForm 模式

## Decisions Made
| Decision | Rationale |
|----------|-----------|
| 字段以 Excel 源数据为准 | 第一版 ER 自编字段名与 Excel 差异巨大（如 supplyName vs materialName），必须修正 |
| 企业应急中心为单表 | Excel 中仅一张企业应急中心信息表，下设消防车辆/消防装备子表 |
| 人员信息表纳入本期 | 被 5+ 张表 FK 引用，Excel 中有完整字段定义（企业基础信息模块下） |
| 人员信息表不建独立页面 | 仅作 FK 引用源（mock 数据），各业务页面按需下拉引用，无需 CRUD 页面 |
| 移除应急避难场所 | 不在本次应急资源数据范围内 |
| ASCII ER 图 | 参照应急预案 ER 文档标准格式 |

## Errors Encountered
| Error | Attempt | Resolution |
|-------|---------|------------|
| 第一版 ER 字段名/枚举值自编，未核对 Excel 源 | 1 | 用户提供 Excel 路径后，Python 逐行提取应急资源数据全部字段，完全重写 |
| 企业应急中心错误拆分为 center_repo + center | 1 | Excel 中实为单表 + 2 子表（消防车辆/消防装备） |
| 个体防护装备枚举值完全错误 | 1 | E-08 从自编 7 类改为 Excel 的 12 类（头盔~消防腰斧） |

## Notes
- ER 数据模型规范：`session/pm-assets/03-功能设计/2026-05-05_应急资源数据_ER数据模型规范.md`
- 页面设计：`session/pm-assets/05-页面设计/2026-05-05_应急资源数据_页面设计.md`
- 源 Excel：`项目开发/上虞数据对接_前后端功能整理/02_ER图/2026-04-27 上虞园区数据对接.xlsx`
- 目标项目：`E:\claude-code\ant-design-pro-path-test`
