import type { ModuleDeclaration } from 'didi';
import WorkflowContextPadProvider from './contextPad';
import WorkflowEdgeContext from './edgeContext';
import EmptyPaletteProvider from './palette';
import CustomRenderer from './renderer';
import WorkflowRulesProvider from './rules';
import translateModule from './translate';

/**
 * 附加到 bpmn-js Modeler / NavigatedViewer 的自定义模块：
 * 绘制样式、中文翻译；编辑模式再加节点快捷菜单、连线规则，并关闭内置 Palette
 * （左栏「流程组件库」是 React 面板，拖拽调用 create.start）。
 */
export function getWorkflowCanvasModules(
  mode: 'edit' | 'view',
): ModuleDeclaration[] {
  const rendererModule: ModuleDeclaration = {
    __init__: ['customRenderer', 'workflowEdgeContext'],
    customRenderer: ['type', CustomRenderer],
    workflowEdgeContext: ['type', WorkflowEdgeContext],
  };
  const base: ModuleDeclaration[] = [
    rendererModule,
    translateModule as unknown as ModuleDeclaration,
  ];
  if (mode === 'view') {
    return base;
  }
  const editModules: ModuleDeclaration = {
    __init__: ['workflowRulesProvider'],
    contextPadProvider: ['type', WorkflowContextPadProvider],
    workflowRulesProvider: ['type', WorkflowRulesProvider],
    paletteProvider: ['type', EmptyPaletteProvider],
  };
  return [
    rendererModule,
    editModules,
    translateModule as unknown as ModuleDeclaration,
  ];
}

export default getWorkflowCanvasModules;
