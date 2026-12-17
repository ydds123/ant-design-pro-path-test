/**
 * bpmn-auto-layout@1.3.0 未随包发布类型声明，这里只声明本 demo 用到的入口。
 * 库本身为 bpmn.io 官方提供的 BPMN 自动排版（浏览器与 Node 通用）。
 */
declare module 'bpmn-auto-layout' {
  /** 读取 BPMN XML 并生成（补齐）全部元素的 DI，返回排版后的完整 XML。 */
  export function layoutProcess(xml: string): Promise<string>;
}
