# Findings

## 参考模式：应急预案 PlanEditModal
- 应急预案使用单页 ProTable + 大 Modal 编辑模式
- Modal 内顶部为基础信息表单（ProForm 字段）
- Modal 内下方为 Tabs，每个 Tab 含内嵌 Table + 新增/编辑/删除 按钮
- 子数据操作通过独立的 sub-modal 完成（如 StructureModal, MeasureModal）
- 分组标题样式：`background: '#e6f4ff', borderLeft: '3px solid #1677ff'`

## 现有结构
- team: 6 Tabs（队伍基础信息 / 队伍人员 / 个体防护装备 / 救援装备 / 训练记录 / 参与救援记录）
- center: 3 Tabs（企业应急中心 / 消防车辆 / 消防装备）
- supply: 4 Tabs，新增物资 ModalForm 使用默认单列布局
