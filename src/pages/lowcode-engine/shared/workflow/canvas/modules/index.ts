import minimapModule from 'diagram-js-minimap';
import type { ModuleDeclaration } from 'didi';
import WorkflowContextPadProvider from './contextPad';
import WorkflowEdgeContext from './edgeContext';
import WorkflowLabelBehavior from './labelBehavior';
import EmptyPaletteProvider from './palette';
import CustomRenderer from './renderer';
import WorkflowRulesProvider from './rules';
import translateModule from './translate';

export interface WorkflowCanvasModuleOptions {
  /** 是否挂载鸟瞰图（默认挂载；APP 窄屏查看时关闭） */
  minimap?: boolean;
}

/**
 * 附加到 bpmn-js Modeler / NavigatedViewer 的自定义模块：
 * 绘制样式、中文翻译、鸟瞰图；编辑模式再加节点快捷菜单、连线规则、标签交互，并关闭内置 Palette
 * （左栏「流程组件库」是 React 面板，拖拽调用 create.start）。
 */
export function getWorkflowCanvasModules(
  mode: 'edit' | 'view',
  options: WorkflowCanvasModuleOptions = {},
): ModuleDeclaration[] {
  const { minimap = true } = options;
  const minimapModules: ModuleDeclaration[] = minimap ? [minimapModule] : [];
  const rendererModule: ModuleDeclaration = {
    __init__: ['customRenderer', 'workflowEdgeContext'],
    customRenderer: ['type', CustomRenderer],
    workflowEdgeContext: ['type', WorkflowEdgeContext],
  };
  const base: ModuleDeclaration[] = [
    rendererModule,
    translateModule as unknown as ModuleDeclaration,
    ...minimapModules,
  ];
  if (mode === 'view') {
    return base;
  }
  const editModules: ModuleDeclaration = {
    __init__: ['workflowRulesProvider', 'workflowLabelBehavior'],
    contextPadProvider: ['type', WorkflowContextPadProvider],
    workflowRulesProvider: ['type', WorkflowRulesProvider],
    workflowLabelBehavior: ['type', WorkflowLabelBehavior],
    paletteProvider: ['type', EmptyPaletteProvider],
  };
  return [
    rendererModule,
    editModules,
    translateModule as unknown as ModuleDeclaration,
    ...minimapModules,
  ];
}

export default getWorkflowCanvasModules;
