/**
 * 提示内容 / 富文本字段值（富文本 HTML）的清洗与判空。
 * 用 DOMParser 实现：只保留白名单标签，去掉全部属性与其他标签（保留其文字）。
 * 富文本字段值额外允许只带 src 的本地图片（data URL）。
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

/** 富文本字段值只接受本地图片（PRD 3.3「支持文字和图片」）。 */
const ALLOWED_IMAGE_SRC_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
];

interface SanitizeOptions {
  /** true 时允许 img（只留 src 且必须是本地 png/jpeg data URL） */
  allowImage: boolean;
}

function isAllowedImageSrc(src: string | null): boolean {
  if (src === null) {
    return false;
  }
  const lower = src.toLowerCase();
  return ALLOWED_IMAGE_SRC_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function copySanitized(
  source: Node,
  target: Node,
  doc: Document,
  options: SanitizeOptions,
): void {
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
    if (options.allowImage && tag === 'img') {
      const src = element.getAttribute('src');
      if (src !== null && isAllowedImageSrc(src)) {
        const image = doc.createElement('img');
        image.setAttribute('src', src);
        target.appendChild(image);
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      copySanitized(element, target, doc, options);
      continue;
    }
    const clone = doc.createElement(tag);
    copySanitized(element, clone, doc, options);
    target.appendChild(clone);
  }
}

function sanitize(html: string, options: SanitizeOptions): string {
  if (html.trim().length === 0) {
    return '';
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const container = doc.createElement('div');
  copySanitized(doc.body, container, doc, options);
  return container.innerHTML;
}

/** 只保留 p、br、b、strong、i、em、u、ol、ul、li、div、span，去掉全部属性。 */
export function sanitizeTipHtml(html: string): string {
  return sanitize(html, { allowImage: false });
}

/**
 * 富文本字段值的清洗：在 sanitizeTipHtml 的白名单上再允许 img，
 * img 只保留 src，且 src 必须以 png / jpeg 的 data URL 开头，否则整个 img 去掉。
 */
export function sanitizeRichTextValue(html: string): string {
  return sanitize(html, { allowImage: true });
}

/** 去掉标签和 &nbsp; 后只剩空白（或什么都不剩）→ true；含图片时不算空。 */
export function isRichTextEmpty(html: string): boolean {
  if (/<img\b[^>]*>/i.test(html)) {
    return false;
  }
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/g, ' ');
  return text.trim().length === 0;
}
