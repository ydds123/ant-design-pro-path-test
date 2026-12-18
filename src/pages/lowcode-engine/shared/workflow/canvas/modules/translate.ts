/**
 * 中文翻译模块（移植自现有系统 src/bpmnhdt/assets/module/Translate/index.ts 与 lang/zh.ts，
 * 只保留本 demo 用到的 bpmn-js 界面文案）。
 */
const ZH: Record<string, string> = {
  'Activate hand tool': '启动手动工具',
  'Activate lasso tool': '启动 Lasso 工具',
  'Activate create/remove space tool': '启动创建/删除空间工具',
  'Activate global connect tool': '启动全局连接工具',
  'Append end event': '追加结束节点',
  'Append gateway': '追加条件节点',
  'Append task': '追加任务节点',
  'Append user task': '追加审批节点',
  'Append intermediate/boundary event': '追加中间事件',
  'Change element': '更改元素',
  'Close minimap': '收起鸟瞰图',
  'Connect using sequence/message flow or association': '连接',
  'Create end event': '创建结束节点',
  'Create endEvent': '结束节点',
  'Create exclusiveGateway': '条件节点',
  'Create group': '创建分组',
  'Create start event': '创建开始节点',
  'Create startEvent': '开始节点',
  'Create task': '审批节点',
  'Create userTask': '审批节点',
  Delete: '删除',
  'End event': '结束节点',
  'Exclusive gateway': '条件节点',
  'Open minimap': '展开鸟瞰图',
  Remove: '移除',
  'Select all': '全选',
  'Start event': '开始节点',
  'User task': '审批节点',
  'flow elements must be children of pools/participants':
    '流程元素必须是池/参与者的子元素',
};

export function customTranslate(
  template: string,
  replacements?: Record<string, string>,
): string {
  const translated = ZH[template] ?? template;
  if (!replacements) {
    return translated;
  }
  return translated.replace(/\{([^}]+)\}/g, (match, key: string) => {
    return replacements[key] ?? match;
  });
}

export default {
  translate: ['value', customTranslate],
};
