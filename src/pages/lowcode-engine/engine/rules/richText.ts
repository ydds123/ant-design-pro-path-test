/**
 * 提示内容（富文本 HTML）的清洗与判空。
 * 用 DOMParser 实现：只保留白名单标签，去掉全部属性与其他标签（保留其文字）。
 */

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ol',
  'ul',
  'li',
  'div',
  'span',
]);

function copySanitized(source: Node, target: Node, doc: Document): void {
  for (const child of Array.from(source.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      target.appendChild(doc.createTextNode(child.textContent ?? ''));
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }
    const element = child as Element;
    const tag = element.tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      copySanitized(element, target, doc);
      continue;
    }
    const clone = doc.createElement(tag);
    copySanitized(element, clone, doc);
    target.appendChild(clone);
  }
}

/** 只保留 p、br、b、strong、i、em、u、ol、ul、li、div、span，去掉全部属性。 */
export function sanitizeTipHtml(html: string): string {
  if (html.trim().length === 0) {
    return '';
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const container = doc.createElement('div');
  copySanitized(doc.body, container, doc);
  return container.innerHTML;
}

/** 去掉标签和 &nbsp; 后只剩空白（或什么都不剩）→ true。 */
export function isRichTextEmpty(html: string): boolean {
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/g, ' ');
  return text.trim().length === 0;
}
