import { useEffect } from 'react';

/**
 * 页面返回按钮的中文可访问名称（R2-C 重点 3、跨页一致性第 6 条）。
 *
 * `@ant-design/pro-layout` 的 PageHeader 把返回按钮写死成
 * `<div role="button" aria-label="back">`（es/components/PageHeader/index.js:15-31），
 * 无法通过 props 改。这里在页面挂载后把 aria-label 与 title 改成中文，
 * 不改 node_modules，也不影响点击行为；组件升级后找不到元素时什么也不做。
 */
export function useBackButtonLabel(label = '返回'): void {
  useEffect(() => {
    const patch = () => {
      const nodes = document.querySelectorAll<HTMLElement>(
        '.ant-page-header-back-button[aria-label="back"], button[aria-label="back"]',
      );
      for (const node of Array.from(nodes)) {
        node.setAttribute('aria-label', label);
        node.setAttribute('title', label);
      }
    };
    patch();
    // PageContainer 先渲染骨架、后渲染标题时补一次。
    const timer = setTimeout(patch, 0);
    return () => clearTimeout(timer);
  }, [label]);
}
