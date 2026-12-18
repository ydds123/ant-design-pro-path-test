import type { AttachmentValue } from '../../engine/types';

/**
 * 本次会话内选择的文件内容（attachmentId → object URL）。
 * 不进状态、不持久化：刷新或他人上传的附件只保留文件信息（PRD 3.3、5.1）。
 */
const SESSION_FILE_URLS = new Map<string, string>();

/** 可在线预览的图片扩展名。 */
export const IMAGE_EXTS: readonly string[] = [
  'PNG',
  'JPG',
  'JPEG',
  'GIF',
  'WEBP',
  'BMP',
  'SVG',
];

export function rememberFileContent(id: string, file: File): void {
  const current = SESSION_FILE_URLS.get(id);
  if (current) {
    URL.revokeObjectURL(current);
  }
  SESSION_FILE_URLS.set(id, URL.createObjectURL(file));
}

export function forgetFileContent(id: string): void {
  const current = SESSION_FILE_URLS.get(id);
  if (current) {
    URL.revokeObjectURL(current);
    SESSION_FILE_URLS.delete(id);
  }
}

export function getSessionFileUrl(id: string): string | undefined {
  return SESSION_FILE_URLS.get(id);
}

export function hasSessionFileContent(id: string): boolean {
  return SESSION_FILE_URLS.has(id);
}

export function isImageExt(ext: string): boolean {
  return IMAGE_EXTS.includes(ext.toUpperCase());
}

/** 是否只允许图片类型（attachment.accept 非空且全部是图片扩展名）。 */
export function isImageOnlyAccept(accept: readonly string[]): boolean {
  return accept.length > 0 && accept.every((ext) => isImageExt(ext));
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * 演示环境不会持久化文件内容：为没有会话内容的图片附件生成一张占位缩略图，
 * 让列表/详情能展示缩略图并点开预览（预览图里显示文件名）。
 */
export function attachmentPlaceholderSrc(item: AttachmentValue): string {
  const name = escapeXml(item.fileName);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">',
    `<rect width="160" height="120" rx="8" fill="gainsboro" stroke="darkgray"/>`,
    '<circle cx="52" cy="42" r="12" fill="darkgray"/>',
    '<path d="M24 96 L68 58 L92 80 L112 64 L140 96 Z" fill="darkgray"/>',
    `<text x="80" y="112" text-anchor="middle" font-size="10" font-family="sans-serif" fill="dimgray">${name}</text>`,
    `<!--${escapeXml(item.id)}-->`,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * 图片附件的预览地址：本会话上传过内容用 object URL，否则（演示种子数据）
 * 用按文件信息生成的占位图，保证缩略图和预览都能显示。
 */
export function attachmentImageSrc(item: AttachmentValue): string {
  return SESSION_FILE_URLS.get(item.id) ?? attachmentPlaceholderSrc(item);
}
