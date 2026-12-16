import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useState } from 'react';
import { isAttachmentArray } from '../../../engine/rules/formValues';
import type { AttachmentValue } from '../../../engine/types';
import AttachmentField from '../../fields/AttachmentField';
import {
  APPROVAL_ATTACHMENT_EXTS,
  APPROVAL_ATTACHMENT_FIELD,
} from '../approvalAttachments';

function Harness() {
  const [value, setValue] = useState<AttachmentValue[]>([]);
  return (
    <>
      <AttachmentField
        field={APPROVAL_ATTACHMENT_FIELD}
        value={value}
        onChange={(next) => setValue(isAttachmentArray(next) ? next : [])}
        optionSources={[]}
      />
      <div data-testid="files">
        {value.map((item) => item.fileName).join(',')}
      </div>
    </>
  );
}

describe('FX6 验收 3：审批附件类型（对齐现有系统）', () => {
  it('审批附件只允许 8 种类型，最多 10 个，单个 20 MB', () => {
    expect([...APPROVAL_ATTACHMENT_EXTS]).toEqual([
      'DOC',
      'DOCX',
      'XLS',
      'XLSX',
      'PPT',
      'TXT',
      'PDF',
      'ZIP',
    ]);
    expect(APPROVAL_ATTACHMENT_FIELD.accept).toEqual([
      ...APPROVAL_ATTACHMENT_EXTS,
    ]);
    expect(APPROVAL_ATTACHMENT_FIELD.maxCount).toBe(10);
  });

  it('上传 .png 提示不支持的格式，上传 .pdf 通过', async () => {
    const { container } = render(<Harness />);
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(input.accept).not.toContain('.png');
    expect(input.accept).toContain('.pdf');

    fireEvent.change(input, {
      target: {
        files: [new File(['png'], '现场照片.png', { type: 'image/png' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId('files').textContent).toBe('现场照片.png');
    });
    expect(screen.getByText('不支持该文件格式，请选择支持的文件')).toBeTruthy();

    const nextInput = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(nextInput, {
      target: {
        files: [
          new File(['%PDF'], '审批材料.pdf', { type: 'application/pdf' }),
        ],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId('files').textContent).toContain('审批材料.pdf');
    });
    expect(
      screen.getAllByText('不支持该文件格式，请选择支持的文件'),
    ).toHaveLength(1);

    const start = screen.getByText(/支持 /);
    expect(start.textContent).toContain('支持 DOC、DOCX');
    expect(start.textContent).toContain('单个不超过 20 MB，最多 10 个');
  });
});
