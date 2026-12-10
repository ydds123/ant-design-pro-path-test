# W3 审查结论（T04、T07）

审查人：Claude　对象：`ydds123/lowcode-T04` @ `ea332f3`、`ydds123/lowcode-T07` @ `5e89fea`
结论：**两个任务均通过，不返工。** 合并时有 1 处文本冲突，按下文解决；合并后追加 1 个种子数据小修。

## 合并冲突

`engine/rules/draftValidation.ts` 两边各改了一行，都是把 `input` 传给自己负责的子校验：

- T04：`validateFormForSave()` → `validateFormForSave(input)`
- T07：`validateListForSave()` → `validateListForSave(input)`

解决方式：两行都保留，最终为：

```ts
  return [
    ...validateMenuForSave(input),
    ...validateFormForSave(input),
    ...validateListForSave(input),
  ];
```

其余文件 `git merge-tree` 检查无冲突。T04 新增了 `@dnd-kit/core`、`@dnd-kit/sortable`、`@dnd-kit/utilities`（规格已批准），合并后需要 `npm install`。

## T04 待确认项

1. 规格里 L1 画布节点数写错：以种子为准，5 个自定义字段 + 系统默认字段「最近更新时间」共 6 个节点，实现正确。
2. `draftValidation.ts` 改了一行：接受，冲突按上文解决。
3. 有错误的字段卡片，错误红框优先于选中态：接受。

## T07 待确认项

1. L2「点检项目」种子列状态为 `pending`，列表配置里显示为「无列」不可加入：符合规则。T04 合并后，保存一次 L2 草稿会补建列，之后即可加入列表。纳入本轮冒烟检查，种子不改。
2. 「单据编号」不进列表候选：接受。
3. 「版本」列只能是副标题，但 L1 种子写成了 `hidden`：**改种子**，`seed.ts` 中 `l1Columns` 的 `version` 列 `appStyle` 改为 `'subtitle'`。不另加自动纠正逻辑。由 DeepSeek 在合并后单独提交（`fix(lowcode): 版本列 APP 样式种子值改为副标题（W3）`）。本机已有 localStorage 数据的，冒烟前用演示面板重置数据。
4. 列宽保持数字、空的操作区可保存、不改契约：接受。
5. 保存时的列表警告先用 `message.warning` 提示：接受。发布前检查（T09）会统一展示警告，届时再调整。

## 留到后续任务的事项

- T05（字段属性面板）直接在 T04 的选中态和 `fieldFactory` 初始值上扩展，不重写画布。
- T10（业务端列表）复用 T07 的 `shared/filters/filterSpec.ts` 和 `FilterControl.tsx`。

## 合并结果（补记）

DeepSeek 已在本机完成合并、校验和推送，集成分支最新为 `f1a8388`：

- `8a47475` 合并 T04 → `f537c9f` 合并 T07（冲突按上文解决）→ `6d5561d` 种子修复 → `f1a8388` 替换 antd 弃用属性。
- `verify --full` 三次全部通过，最终 19 个套件、96 个用例，生产构建通过。冒烟 a–e 通过。
- 冒烟 f（控制台无报错）的判定：无运行时异常即通过。`[React Intl] Missing message: menu.…` 是仓库原有的问题，不计入。本轮代码里的两条 antd 弃用告警（Drawer `width`、Modal `maskClosable`）已在 `f1a8388` 修复。
- `npx antd lint src/pages/lowcode-engine` 剩 7 条弃用项，分给 W4 处理：`form-designer/CanvasField.tsx` 的 `addonAfter` 由 T05 修复；`shared/filters/FilterControl.tsx` 的 5 条和 `menu/MenuConfigTab.tsx` 的 1 条由 T08 修复。
- 从 W4 起，冒烟标准改为：无运行时异常，本任务改动的文件没有 antd 弃用告警，原有的 i18n 报错不计入。
- T04、T07 工作区已移除，远程分支保留。
