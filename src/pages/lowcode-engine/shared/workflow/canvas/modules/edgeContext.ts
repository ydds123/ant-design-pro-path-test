import type { FormConfig, WorkflowConfig } from '../../../../engine/types';

/**
 * 画布渲染器读取当前流程语义的快照（工作流 + 表单）。
 * FlowCanvas 在导入 / 配置变化时更新它，CustomRenderer 据此绘制连线样式与标签。
 */
export default class WorkflowEdgeContext {
  workflow: WorkflowConfig | null = null;
  form: FormConfig | null = null;

  set(workflow: WorkflowConfig | null, form: FormConfig | null): void {
    this.workflow = workflow;
    this.form = form;
  }
}
