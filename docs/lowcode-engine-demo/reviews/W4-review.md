# W4 审查结论（T05、T08）

审查人：Claude　对象：`ydds123/lowcode-T05` @ `25a4496`、`ydds123/lowcode-T08` @ `7f044cd`
结论：**两个任务均通过，不返工。** 两个分支改动的文件无交集，`git merge-tree` 检查无冲突，均未改 `package.json`。

## T05 待确认项

1. `CanvasField` 里 `stopPropagation`，修复 T04 遗留的「点字段却选中分组」：接受。
2. 提示内容用 `ref` + `innerHTML` 写入清洗后的 HTML，代替 `dangerouslySetInnerHTML`：接受。前提是写入前一律经过 `sanitizeTipHtml`。后续任务（T06 表单渲染、T10 详情）展示提示内容时沿用同一写法。
3. `FieldProperties` 多传 `snapshot`：接受。
4. `formatSerialNo` 的位数（年 4 位、月日 2 位、序号 3 位）：接受。取号细节归 T12。
5. 分类树默认选项可以选任意层级（含父节点）：接受。PRD 5.5 的「直接归入本节点」说明父节点本身也可以作为归属。

偏差 4（画布标红实时跟随属性校验）、偏差 5（「0 至 99.99」）、偏差 6、偏差 7：接受。
偏差 8（工作区 `node_modules` 带低完整性标签，esbuild 写不了缓存）：记录在案。合并在集成分支工作区进行，不受影响；如果后续新建的工作区再出现，再单独处理 `orca-setup.mjs`。

## T08 待确认项

1. 预览异常 Alert 标题「分类配置需要修正」：接受。
2. 字段或来源缺失、停用、为空统一报「分类来源已失效…」，多选单独报；`fieldId` 为空只由保存校验报一次：接受。
3. 自定义来源的 `resolveCategoryNodes` 没过滤孤儿节点：接受现状。T05 的节点操作不会产生孤儿（删除时连同下级一起删）。T10 规格会要求 `resolveCategoryNodes` 丢弃孤儿，让计数与树一致。
4. 走查数据留在了本机 localStorage：冒烟前重置即可。

## 合并

顺序：先 T05，再 T08，都用 `--no-ff --no-edit`。合并后要验证两边的配合：表单里的分类树组件，在列表侧选「自定义新增分类」后，属性面板的「必填」开关显示锁定；改回引用来源后解锁。

## 记入后续

- T10：`resolveCategoryNodes` 丢弃孤儿节点；正式列表的分类侧栏复用 `rules/category.ts` 的 `countCategories`、`matchCategory`。
- T09：组合 `validateFormFieldsForPublish`（T05）、`validateCategoryForPublish`、`categoryTightening`（T08）、`findDepthConflicts`、`findDuplicateConflicts`（T05）。
- 画布在三栏布局下偏窄，50% 字段的标题会折行，T06 做桌面预览时一并看。

## 合并结果（补记）

DeepSeek 已在本机完成合并和推送，集成分支最新为 `adb1c71`：`79248b0` 合并 T05 → `adb1c71` 合并 T08，都没有冲突。两次 `verify --full` 通过，最终 27 个套件、143 个用例，生产构建通过。冒烟 a–f 全部通过，其中 d、e 验证了「分类树组件必填锁定」的跨任务联动。`npx antd lint` 弃用项清零。T05、T08 工作区已移除，远程分支保留。
