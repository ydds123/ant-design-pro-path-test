# W2 审查结论（T02、T03）

审查人：Claude　对象：`ydds123/lowcode-T02` @ `fc02c78`、`ydds123/lowcode-T03` @ `c1d09b4`
结论：**两个任务均通过，直接合并，不返工。** 两个分支一起合并无冲突。

## T02 待确认项

1. 草稿行不显示图标：接受。草稿行图标需要扩充 `ConsoleRow` 契约，收益小，暂不做。
2. 删除 `placeholders.test.ts` 中 T02 的占位断言：接受。实现一个领域后删除该领域的占位断言，是后续任务的标准做法。
3. `listPublishHistory` 台账不存在的提示：由 Claude 在合并时统一为「该台账已删除，请返回控制台重新选择」，与工作台一致。

## T03 待确认项

1. 分支 reset 到 `feat/lowcode-engine`：接受。根因是编排的 `new-child` 工作区从 `master` 拉出，不是任务方的问题；W3 起改为手动新建工作区并指定 Branch from。
2. 删除 `placeholders.test.ts` 中 `openWorkbench` 断言：接受（同 T02 第 2 条）。
3. 规格与种子不一致（L2 草稿的 Web 上级是 `w-equip-mgr`「设备管理」）：以种子为准，已更正 T01、T02、T03 规格中的相关描述。
4. `validateDraftForSave` 的可选 `icons` 入参：接受。
5. 已关闭。
6. 页签内容用 `display: none` 保持挂载：接受。后续 T04、T07 的页签组件需注意：隐藏时不要做重的计算或定时请求。

## 审查中发现、留到后续任务处理的事项

- 控制台页面里有一份图标 key → 组件的映射，菜单配置页签里也需要同样的映射。W3 规格会要求抽到 `shared/` 统一维护，不在本轮返工。
