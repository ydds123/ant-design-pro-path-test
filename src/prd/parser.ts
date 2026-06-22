import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js';
import type { PrdEntry, PrdSection, PrdTableData } from './types';

// ═══════════════════════════════════════════════════════════════
// Markdown-it → PrdEntry 解析器（所有 PRD 功能模块共用）
// ═══════════════════════════════════════════════════════════════

export interface TabConfig {
  title?: string;
  tabs: {
    label: string;
    match: string[];
  }[];
  anchors: Record<string, string>;
}

const md = new MarkdownIt('default', {
  html: false,
  breaks: true,
  linkify: true,
  typographer: true,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try { return '<pre class="hljs"><code>' + hljs.highlight(str, { language: lang, ignoreIllegals: true }).value + '</code></pre>'; }
      catch {}
    }
    return '<pre class="hljs"><code>' + md.utils.escapeHtml(str) + '</code></pre>';
  },
});

// ── 工具函数 ──

/** 从 markdown heading 文本中提取纯文本（去除 `#` 和 HTML tag） */
function stripTags(text: string): string {
  return text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** 将 inline tokens 渲染为 HTML */
function renderInline(src: string): string {
  return md.renderInline(src);
}

/** 从 h3 文本中匹配 anchor */
function matchAnchor(h3Text: string, anchors: Record<string, string>): string | undefined {
  const plain = stripTags(h3Text);
  for (const [key, anchor] of Object.entries(anchors)) {
    if (plain.includes(key)) return anchor;
  }
  return undefined;
}

// ── 表格解析 ──

function parseTableFromTokens(rawLines: string[]): PrdTableData | null {
  // markdown-it 已经验证了表格语法，这里只需解析数据
  if (rawLines.length < 3) return null;
  const splitRow = (row: string) =>
    row.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const headers = splitRow(rawLines[0]);
  const columns = headers.map((h, i) => ({
    title: h,
    dataIndex: `col${i}`,
    ...(i === 0 ? { width: '120px' } : {}),
  }));
  const rows = rawLines.slice(2).map(line => {
    const cells = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((_, i) => { obj[`col${i}`] = cells[i] ?? ''; });
    return obj;
  });
  return { columns, rows };
}

// ── 按 ## 切分内容块 ──

interface ContentBlock {
  h2: string;      // ## 标题
  rawBody: string; // 标题之后的原始 markdown
}

function splitByH2(rawMd: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const parts = rawMd.split(/^## /m);
  // parts[0] = # 标题之前及 # 标题的内容, parts[1..] = 各个 ## 块
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const nl = part.indexOf('\n');
    const h2 = nl >= 0 ? part.slice(0, nl).trim() : part.trim();
    const body = nl >= 0 ? part.slice(nl + 1) : '';
    blocks.push({ h2, rawBody: body });
  }
  return blocks;
}

// ── rawBody → PrdSection[] ──

function parseBody(mdText: string, anchors: Record<string, string>): PrdSection[] {
  const tokens = md.parse(mdText, {});
  const sections: PrdSection[] = [];
  let i = 0;
  const len = tokens.length;

  while (i < len) {
    const t = tokens[i];

    // h3 / h4 — 保留 .md 原文，通过 renderInline 处理粗体等内联格式
    if (t.type === 'heading_open' && (t.tag === 'h3' || t.tag === 'h4')) {
      const inlineToken = tokens[i + 1];
      const rendered = renderInline(inlineToken?.content || '');
      const html = `<${t.tag}>${rendered}</${t.tag}>`;
      const anchor = t.tag === 'h3' ? matchAnchor(stripTags(rendered), anchors) : undefined;
      sections.push({ type: 'html', html, ...(anchor ? { anchor } : {}) });
      i += 3;
      continue;
    }

    // 表格: table_open → thead_open → tr_open → ... → table_close
    if (t.type === 'table_open') {
      const startIdx = i;
      let j = i + 1;
      let depth = 1;
      while (j < len && depth > 0) {
        if (tokens[j].type === 'table_open') depth++;
        if (tokens[j].type === 'table_close') depth--;
        j++;
      }
      // 提取原始 markdown 文本行，用 parseTableFromTokens 解析
      // 表格 token 内的 inline 包含原文
      const tableLines: string[] = [];
      for (let k = startIdx + 1; k < j - 1; k++) {
        if (tokens[k].type === 'tr_open') {
          const cells: string[] = [];
          let m = k + 1;
          while (m < j && tokens[m].type !== 'tr_close') {
                    if (tokens[m].type === 'th_open' || tokens[m].type === 'td_open') {
              const rawText = tokens[m + 1]?.content || '';
              cells.push(renderInline(rawText));
              m += 3; // skip th/td_open, inline, th/td_close
            } else { m++; }
          }
          tableLines.push('| ' + cells.join(' | ') + ' |');
          k = m;
        }
      }
      // 补分隔行
      if (tableLines.length >= 1) {
        const cellCount = tableLines[0].split('|').length - 2;
        tableLines.splice(1, 0, '|' + Array(cellCount).fill('---').join('|') + '|');
      }
      const table = parseTableFromTokens(tableLines);
      if (table) sections.push({ type: 'table', table });
      i = j;
      continue;
    }

    // 代码块 (fence)
    if (t.type === 'fence') {
      const code = t.content;
      const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      sections.push({ type: 'html', html: `<pre>${escaped}</pre>` });
      i++;
      continue;
    }

    // 水平线
    if (t.type === 'hr') { i++; continue; }

    // 段落
    if (t.type === 'paragraph_open') {
      const inlineToken = tokens[i + 1];
      const rawInline = inlineToken?.content || '';
      const html = renderInline(rawInline);
      if (html.trim()) sections.push({ type: 'html', html: `<p>${html}</p>` });
      i += 3;
      continue;
    }

    // 无序列表
    if (t.type === 'bullet_list_open') {
      let j = i + 1;
      const items: string[] = [];
      while (j < len && tokens[j].type !== 'bullet_list_close') {
        if (tokens[j].type === 'list_item_open') {
          const inlineToken = tokens[j + 2]; // list_item_open → paragraph_open → inline
          items.push(renderInline(inlineToken?.content || ''));
          j += 4; // skip to next
        } else { j++; }
      }
      sections.push({ type: 'html', html: '<ul>' + items.map(x => `<li>${x}</li>`).join('') + '</ul>' });
      i = j + 1;
      continue;
    }

    // 有序列表
    if (t.type === 'ordered_list_open') {
      let j = i + 1;
      const items: string[] = [];
      while (j < len && tokens[j].type !== 'ordered_list_close') {
        if (tokens[j].type === 'list_item_open') {
          const inlineToken = tokens[j + 2];
          items.push(renderInline(inlineToken?.content || ''));
          j += 4;
        } else { j++; }
      }
      sections.push({ type: 'html', html: '<ol>' + items.map(x => `<li>${x}</li>`).join('') + '</ol>' });
      i = j + 1;
      continue;
    }

    // 引用块
    if (t.type === 'blockquote_open') {
      let j = i + 1;
      let depth = 1;
      const parts: string[] = [];
      while (j < len && depth > 0) {
        if (tokens[j].type === 'blockquote_open') depth++;
        if (tokens[j].type === 'blockquote_close') depth--;
        if (depth > 0 && tokens[j].type === 'inline') {
          parts.push(renderInline(tokens[j].content));
        }
        j++;
      }
      sections.push({ type: 'html', html: `<blockquote>${parts.join('<br/>')}</blockquote>` });
      i = j;
      continue;
    }

    // HTML 块（内联 HTML）
    if (t.type === 'html_block') {
      sections.push({ type: 'html', html: t.content });
      i++;
      continue;
    }

    // 其他 token → 跳过
    i++;
  }

  return sections;
}

// ── 主解析函数 ──

export function parseMarkdown(rawMd: string, config: TabConfig): PrdEntry {
  const blocks = splitByH2(rawMd);

  // 提取 # 标题
  const h1Match = rawMd.match(/^#\s+(.+)/m);
  const title = config.title || h1Match?.[1]?.replace(/\s*—\s*产品需求文档.*/, '') || '';

  // 初始化各 Tab section 数组
  const tabSections: PrdSection[][] = config.tabs.map(() => []);

  for (const block of blocks) {
    // 分配 Tab
    let tabIdx = config.tabs.findIndex(tab =>
      tab.match.some(k => block.h2.includes(k))
    );
    if (tabIdx < 0) tabIdx = 0; // 未匹配归入第一个 Tab

    // h2 标题
    tabSections[tabIdx].push({ type: 'html', html: `<h2>${renderInline(block.h2)}</h2>` });

    // 解析正文
    tabSections[tabIdx].push(...parseBody(block.rawBody, config.anchors));
  }

  // 构建 tabs 和 containers
  const tabs = tabSections.map((sections, i) => ({
    label: config.tabs[i].label,
    sections,
  }));

  const findByLabel = (label: string) => tabs.find(t => t.label === label)?.sections ?? [];
  const findByPrefix = (prefix: string) => tabs.find(t => t.label.startsWith(prefix))?.sections ?? [];

  return {
    title,
    tabs,
    containers: [
      { anchorId: 'overview', label: '概览', sections: findByLabel('概览') },
      { anchorId: 'list-area', label: '规则配置', sections: findByPrefix('功能需求（AI视频') },
      { anchorId: 'alarm-area', label: '报警中心', sections: findByPrefix('功能需求（报警') },
      { anchorId: 'checklist', label: '自检清单', sections: findByLabel('自检清单') },
    ],
  };
}
