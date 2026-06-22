# ant-design-pro-path-test 页面设计规范

> 自动提取自 E:/claude-code/ant-design-pro-path-test
> 提取日期: 2026-05-19
> 来源: pm-page-design Step 0 扫描

## 技术栈
| 包 | 版本 |
|---|------|
| antd | ^6.3.7 |
| @ant-design/pro-components | ^3.1.12-0 |
| @umijs/max | ^4.6.49 |
| react | ^19.2.5 |
| antd-style | ^4.1.0 |

## 组件选用规则
| 场景 | 使用 | 不使用 |
|------|------|--------|
| 列表表格 | `CommonTable`（`@/components/CommonTable`），`search={false}`，`dataSource` 模式 | 裸 `ProTable` + `request` |
| 表单弹窗（新增/编辑） | `Modal + ProForm` 分离模式 | `ModalForm` |
| 表单弹窗（只读详情） | `Modal + ProForm` readonly | `DrawerForm` |
| 筛选区域 | 内联 `FilterBar`/`Row/Col/Select/Input` + "查询"/"重置" | ProTable 内置 search |
| 删除确认-单条 | `Popconfirm`（操作列内） | `Modal.confirm` |
| 删除确认-级联 | `Modal.confirm` + 引用计数提示 | — |
| 批量操作 | `FooterToolbar`（浮动底部栏） | — |
| 表单布局 | `ProForm layout="vertical"` + `Row gutter={16}` + `Col span={12}` | 水平布局 |
| 条件字段 | `ProFormDependency` | — |
| 分区标题 | `styles.section`（`@/styles/section.style.ts`） | — |
| 开关列 | `Switch` 组件 `render: (_, r) => <Switch />` | `valueType: 'switch'` |
| 空态 | `CommonTable` 内置 `locale.emptyText` | — |
| 加载态 | `CommonTable` 内置 loading | 手动 `Spin` |

## 文件组织
| 文件 | 用途 | 规则 |
|------|------|------|
| `index.tsx` | 主页面组件 | 必须 |
| `data.ts` | 合并：类型 + 常量 + 模拟数据 | 不再使用 `_mock.ts` 或 `service.ts` |
| `components/` | 页面专用子组件（Modal、Drawer 等） | 按需 |
| 不使用 | `_mock.ts`、单独的 `service.ts`、`data.d.ts` | 新业务页面已废弃 |

## 类型定义
- 字符串字面量联合类型（`type Priority = '高' | '中' | '低'`），不使用 `enum`
- 选项映射：`Record<string, string>` → `Object.entries()` → `{ label, value }[]`

## 表单模式
- 容器: `Modal + ProForm` 分离模式
- `useEffect` 中 `form.setFieldsValue(editingRecord)` 填充编辑数据
- `onOk` 时 `formRef.current?.submit()`
- `ProForm layout="vertical"` + `Row gutter={16}` + `Col span={12}`
- 条件字段用 `ProFormDependency`

## 筛选模式
- `FilterBar` 容器 + `Row/Col/Select/Input`
- 两个镜像状态对象：`filterValues`（控件绑定）+ `filters`（已提交值）
- "查询"按钮触发 `setFilters({...filterValues})`
- "重置"按钮清空 `filterValues` 和 `filters`

## 数据层
- `data.ts` 中导出 `initialMockData` 数组
- `useState` + `useCallback` 做 CRUD
- 上线切换为 `useFileCrud` hook 或 `@umijs/max` 的 `request`

## 布局与导航
- 布局模式: `mix`（混合顶部导航 + 侧边栏）
- 页面容器: `PageContainer`
- 路由命名: kebab-case（如 `/risk-response-config`）
- 菜单图标: `@ant-design/icons`
