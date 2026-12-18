import { createAttachmentValue } from '../../../shared/fields/AttachmentField';
import type { AttachmentField, FormConfig } from '../../types';
import { validateFormValues } from '../formValues';

const NOW = '2026-12-10 10:00:00';

function attachmentField(
  overrides: Partial<AttachmentField> = {},
): AttachmentField {
  return {
    id: 'fld-files',
    type: 'attachment',
    name: '附件',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: NOW,
    binding: { kind: 'column', column: '', columnStatus: 'pending' },
    maxCount: 2,
    accept: ['PDF', 'JPG'],
    forcePhoto: false,
    displayImages: true,
    ...overrides,
  };
}

function formOf(fields: AttachmentField[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-basic',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

describe('附件上传（PRD 3.3、4.1、5.1）', () => {
  it('4. 同名两个文件得到两个不同 id，可以并存', () => {
    const first = createAttachmentValue({
      name: '消防泵检验报告.pdf',
      size: 1024,
    });
    const second = createAttachmentValue({
      name: '消防泵检验报告.pdf',
      size: 2048,
    });
    expect(first.fileName).toBe(second.fileName);
    expect(first.id).not.toBe(second.id);
    expect(first.ext).toBe('PDF');
    expect(first.size).toBe(1024);
    const ids = [first.id, second.id];
    expect(new Set(ids).size).toBe(2);
  });

  it('4. 格式不符、超过单件大小、超过数量上限返回 4.1 原文', () => {
    const errors = validateFormValues(
      formOf([
        attachmentField({ id: 'fld-ext' }),
        attachmentField({ id: 'fld-size' }),
        attachmentField({ id: 'fld-count' }),
      ]),
      {
        'fld-ext': [
          { id: 'att-png', fileName: '照片.png', ext: 'PNG', size: 1024 },
        ],
        'fld-size': [
          {
            id: 'att-big',
            fileName: '大文件.pdf',
            ext: 'PDF',
            size: 20 * 1024 * 1024 + 1,
          },
        ],
        'fld-count': [
          { id: 'att-1', fileName: 'a.pdf', ext: 'PDF', size: 1024 },
          { id: 'att-2', fileName: 'a.pdf', ext: 'PDF', size: 1024 },
          { id: 'att-3', fileName: 'b.pdf', ext: 'PDF', size: 1024 },
        ],
      },
      { mode: 'create', optionSources: [] },
    );
    expect(errors['fld-ext']).toBe('不支持该文件格式，请选择支持的文件');
    expect(errors['fld-size']).toBe('文件超过单件大小限制，请重新选择');
    expect(errors['fld-count']).toBe('最多可上传 2 个文件，请减少后再提交');
  });

  it('4. 历史附件保留在值里，按当前规则校验（5.1 规则收紧）', () => {
    const field = attachmentField({ id: 'fld-history', maxCount: 1 });
    const values = {
      'fld-history': [
        { id: 'att-old', fileName: '旧资料.docx', ext: 'DOCX', size: 4096 },
      ],
    };
    expect(
      validateFormValues(formOf([field]), values, {
        mode: 'edit',
        optionSources: [],
      })['fld-history'],
    ).toBe('不支持该文件格式，请选择支持的文件');
  });
});
