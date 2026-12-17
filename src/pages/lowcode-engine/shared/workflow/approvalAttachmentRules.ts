/**
 * 审批附件限制（对齐现有系统 submitVerify.vue / FileUpload）：
 * 仅允许 doc、docx、xls、xlsx、ppt、txt、pdf、zip；最多 10 个；单个 20 MB。
 * 纯函数，供审批确认/退回/终止弹窗与测试共用。
 */
import { ATTACHMENT_MAX_BYTES } from '../../engine/constants';

export const APPROVAL_ATTACHMENT_EXTS = [
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'txt',
  'pdf',
  'zip',
] as const;

export const APPROVAL_ATTACHMENT_MAX = 10;

export const APPROVAL_ATTACHMENT_FORMAT_MESSAGE =
  '不支持该文件格式，请选择支持的文件';
export const APPROVAL_ATTACHMENT_SIZE_MESSAGE =
  '文件超过单件大小限制，请重新选择';
export const APPROVAL_ATTACHMENT_COUNT_MESSAGE = `最多可上传 ${APPROVAL_ATTACHMENT_MAX} 个文件，请减少后再提交`;

const ALLOWED: ReadonlySet<string> = new Set(APPROVAL_ATTACHMENT_EXTS);

export type ApprovalAttachmentCheck =
  | { ok: true }
  | { ok: false; message: string };

export function attachmentExtOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  if (index < 0 || index === fileName.length - 1) {
    return '';
  }
  return fileName
    .slice(index + 1)
    .replace(/^\./u, '')
    .toLowerCase();
}

/** 校验待加入的附件；existingCount 为确认弹窗里已有的附件数。 */
export function checkApprovalAttachment(
  file: { name: string; size: number },
  existingCount: number,
): ApprovalAttachmentCheck {
  if (existingCount >= APPROVAL_ATTACHMENT_MAX) {
    return { ok: false, message: APPROVAL_ATTACHMENT_COUNT_MESSAGE };
  }
  if (!ALLOWED.has(attachmentExtOf(file.name))) {
    return { ok: false, message: APPROVAL_ATTACHMENT_FORMAT_MESSAGE };
  }
  if (file.size > ATTACHMENT_MAX_BYTES) {
    return { ok: false, message: APPROVAL_ATTACHMENT_SIZE_MESSAGE };
  }
  return { ok: true };
}

export function formatBytes(size: number): string {
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (size >= 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${size} B`;
}
