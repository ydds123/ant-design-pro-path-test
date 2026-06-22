# Findings & Decisions

## Requirements
- 应急资源数据共 17 张表，分布在 4 个一级业务域（应急物资、应急救援队伍、应急专家、应急中心）+ 1 张被引用基础表（人员信息表）
- 每条接口都需要 ER 梳理（实体、字段、外键关系）
- 后续需构建可运行原型

## Research Findings

### Excel 源数据结构
- 源文件：`项目开发/上虞数据对接_前后端功能整理/02_ER图/2026-04-27 上虞园区数据对接.xlsx`
- 结构：模块类别(A) → 业务模块(B) → 一级接口(C) → 二级接口(D) → … → 字段名(J) / 标识(K) / 类型(L) / 长度(M) / 必填(N) / 说明(O)
- 应急资源数据在列 B（业务模块）中筛选，共 291 行

### 第一版 ER 文档问题（已修正）
- **应急物资基础信息表**: 自编 16 字段，实际 Excel 有 28 字段。字段名完全错误（supplyName→materialName, supplyType→materialType/materialcentralized 等）
- **应急救援队伍**: 队伍分级枚举值错误（自编 7 类应急队伍类型 vs 实际 3 类：公司/车间/班组）
- **企业应急中心**: 错误拆分为 center_repo + center 两张表，实际为单表 + 消防车辆/消防装备子表
- **个体防护装备**: 枚举值从自编错误 7 类修正为 Excel 12 类
- **专家信息表**: 6 字段→23 字段（遗漏性别/出生年月/学历/专长领域/经纬度等）
- **人员信息表**: 5 字段→29 字段（遗漏 11 个角色标识布尔字段）

### 表结构（修正后）
- **应急物资**域 4 表：基础信息(28字段) + 检验检定(11) + 可用性评估(11) + 完备性评估(13)
- **应急救援队伍**域 6 表：队伍信息(17) + 人员(11) + 个体防护(12) + 救援装备(10) + 训练(10) + 参与救援(12)
- **应急专家**域 3 表：专家信息(23) + 任务执行(11) + 参与救援调查(10)
- **应急中心**域 3 表：企业应急中心(25) + 消防车辆(12) + 消防装备(12)
- **企业人员**: 1 表 29 字段（引用源，不建独立页面）

### 外键关系
- 物资子表 → materialId → emergency_supply_base.id（Excel 确认）
- 队伍子表 → unitId → emergency_rescue_team_base.id（Excel 确认）
- 专家子表 → expertId → emergency_expert_base.id（Excel 确认）
- 消防车辆/装备 → centerId → emergency_center.id
- 人员引用：supply_base.directorId, inspection.manageUserId, team_base.directorId, team_personnel.personnelId → enterprise_personnel.id

## Technical Decisions
| Decision | Rationale |
|----------|-----------|
| 字段名/标识/类型/长度/必填/枚举 均以 Excel 为准 | Excel 是权威数据源，不可自编 |
| 企业应急中心不拆分 | Excel 为单表定义，消防车辆/装备为子表 |
| 人员信息表从企业基础信息模块引入 | 5+ 表 FK 引用，且 Excel 有完整定义 |
| 人员信息表不建独立页面 | 用户确认仅作 FK 引用源，无需 CRUD 页面 |

## Issues Encountered
| Issue | Resolution |
|-------|------------|
| pm-workflow 首次路由建议跳过 ER 直接做流程设计 | 用户纠正后回退到 ER 梳理阶段 |
| 文档外键标记不完整 | ER 审查时补充了 3 处隐含外键 |
| 第一版 ER 未核对 Excel 源 | 用户提供 Excel 路径后全量 Python 提取并修正 |

### Phase 3 原型实现发现
- **并行 Agent 模式有效**: 4 个页面 agent 在 ~2 分钟内全部生成完成，远快于串行
- **ProFormDependency 条件字段**: supply 页的物资归口→应急功能和 isValidity→有效期是两个关键联动点
- **Cascader 存储值差异**: center 的 vehicleType/equipmentType 存大类编码(char 1)，team 的 equipmentType 存小类编码(char 20)，来自附录 M/L 的不同层级定义
- **权限控制统一模式**: 所有 4 页使用相同 `useModel('@@initialState')` 模式，admin=只读 disabled，非 admin=完整 CRUD
- **ModalForm vs Modal+ProForm**: 所有表单字段 ≤28（在分组后 ≤8/组），选用 ModalForm 符合规范

### Phase 4 验证交付发现
- **16 表全覆盖**: Explore 子代理扫描确认所有 Tab/ProTable/ModalForm 均正确实现
- **列宽安全**: 所有表列宽合计 < 1200px，无横向滚动条风险
- **接口文档需补充主表记录**: 原缺功能接口整理仅含 13 条子表接口，缺少 5 条主表基础信息接口记录
- **skill 增强**: pm-build-prototype 从 v1.0.0 重写为 v2.0.0，集成 codex-plugin-cc(执行引擎) + subagent-driven-development(编排方法) + karpathy-guidelines(编码原则)，新增 Phase 0 环境前置检查

## Resources
- 源 Excel：`项目开发/上虞数据对接_前后端功能整理/02_ER图/2026-04-27 上虞园区数据对接.xlsx`
- ER 数据模型规范：`session/pm-assets/03-功能设计/2026-05-05_应急资源数据_ER数据模型规范.md`
- 页面设计：`session/pm-assets/05-页面设计/2026-05-05_应急资源数据_页面设计.md`
- 目标项目：`E:\claude-code\ant-design-pro-path-test`
- 已有原型参考：`src/pages/emergency-plan/`
