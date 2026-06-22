---
name: 应急资源数据原型优化
description: 合并 Tab 子页面到主实体 Modal 内嵌子表，优化表单排版为双列布局
type: project
---

# Task Plan: 应急资源数据原型优化 — Tab合并 + 表单排版

## Goal
1. 将应急救援队伍管理中的 队伍人员 + 个体防护装备 合并到 队伍基础信息 tab 内（参考应急预案样式）
2. 将应急中心管理中的 消防车辆 + 消防装备 合并到 企业应急中心 tab 内
3. 优化应急物资管理的新增物资表单为双列标准布局

## Current Phase
Phase 5 (验证)

## Phases

### Phase 1: 代码分析与方案设计
- [ ] 分析 team/index.tsx 完整结构
- [ ] 分析 center/index.tsx 完整结构
- [ ] 分析 supply/index.tsx 表单部分
- [ ] 理解应急预案 PlanEditModal 内嵌子表模式
- **Status:** in_progress

### Phase 2: Team 页面改造
- [x] 在 队伍基础信息 ModalForm 中嵌入 队伍人员 内嵌子表
- [x] 在 队伍基础信息 ModalForm 中嵌入 个体防护装备 内嵌子表
- [x] 移除 队伍人员 独立 Tab
- [x] 移除 个体防护装备 独立 Tab
- [x] 验证 Tab 数量: 6 → 4
- **Status:** complete

### Phase 3: Center 页面改造
- [x] 在 企业应急中心 ModalForm 中嵌入 消防车辆 内嵌子表
- [x] 在 企业应急中心 ModalForm 中嵌入 消防装备 内嵌子表
- [x] 移除 消防车辆 独立 Tab
- [x] 移除 消防装备 独立 Tab  
- [x] 验证 Tab 数量: 3 → 1 (直接渲染，无 Tabs 包裹)
- **Status:** complete

### Phase 4: Supply 表单排版优化
- [x] 将 ModalForm 改为 Modal + ProForm 双列布局
- [x] 使用 Row/Col gutter={16} 实现两列
- [x] 长字段（TextArea）占满 24 格
- [x] 分组标题使用 section header 样式
- **Status:** complete

### Phase 5: 验证
- [x] 确认无 TypeScript 编译错误
- [x] 确认路由/i18n 无需变更
- [x] 更新 progress.md / findings.md
- [x] 更新页面设计文档
- [x] 字段一致性核对
- **Status:** complete
