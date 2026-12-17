import {
  APPROVAL_ATTACHMENT_EXTS,
  APPROVAL_ATTACHMENT_FORMAT_MESSAGE,
  APPROVAL_ATTACHMENT_SIZE_MESSAGE,
  checkApprovalAttachment,
} from '../approvalAttachmentRules';

describe('审批附件类型与数量限制（Q04 验收 6.1.3）', () => {
  it('允许 doc、docx、xls、xlsx、ppt、txt、pdf、zip', () => {
    expect([...APPROVAL_ATTACHMENT_EXTS]).toEqual([
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'txt',
      'pdf',
      'zip',
    ]);
    for (const ext of APPROVAL_ATTACHMENT_EXTS) {
      expect(
        checkApprovalAttachment({ name: `说明.${ext}`, size: 1024 }, 0),
      ).toEqual({ ok: true });
    }
  });

  it('png 等其他格式被拒', () => {
    expect(
      checkApprovalAttachment({ name: 'photo.PNG', size: 1024 }, 0),
    ).toEqual({ ok: false, message: APPROVAL_ATTACHMENT_FORMAT_MESSAGE });
  });

  it('超过 10 个或超过 20MB 被拒', () => {
    expect(checkApprovalAttachment({ name: 'a.pdf', size: 1024 }, 10)).toEqual({
      ok: false,
      message: expect.stringContaining('最多'),
    });
    expect(
      checkApprovalAttachment({ name: 'a.pdf', size: 20 * 1024 * 1024 + 1 }, 0),
    ).toEqual({ ok: false, message: APPROVAL_ATTACHMENT_SIZE_MESSAGE });
  });
});
