import type { AttachmentField as AttachmentFieldConfig } from '../../engine/types';

/**
 * 审批附件类型：对齐现有系统审批弹窗（welleyao-hse-web submitVerify.vue 的
 * file-type：doc、xls、ppt、txt、pdf、xlsx、docx、zip）与 20 MB 单件上限。
 * 字段附件（ATTACHMENT_EXTS）的类型列表保持不变。
 */
export const APPROVAL_ATTACHMENT_EXTS = [
  'DOC',
  'DOCX',
  'XLS',
  'XLSX',
  'PPT',
  'TXT',
  'PDF',
  'ZIP',
] as const;

export const APPROVAL_ATTACHMENT_FIELD: AttachmentFieldConfig = {
  id: 'workflow-approval-attachments',
  type: 'attachment',
  name: '附件',
  status: 'enabled',
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 100,
  tipHtml: '',
  createdAt: '',
  binding: { kind: 'none' },
  maxCount: 10,
  accept: [...APPROVAL_ATTACHMENT_EXTS],
  forcePhoto: false,
};
