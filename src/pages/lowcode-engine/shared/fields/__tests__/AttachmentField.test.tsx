import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import type { DisplayCtx } from '../../../engine/rules/fieldDisplay';
import type {
  AttachmentField as AttachmentFieldConfig,
  AttachmentValue,
} from '../../../engine/types';
import AttachmentField, { AttachmentFieldView } from '../AttachmentField';

const FIELD: AttachmentFieldConfig = {
  id: 'fld-att',
  name: '现场照片',
  type: 'attachment',
  status: 'enabled',
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 100,
  tipHtml: '',
  createdAt: '2026-12-01 09:00:00',
  binding: { kind: 'column', column: 'f_att', columnStatus: 'ready' },
  maxCount: 2,
  accept: ['PNG', 'PDF', 'DOCX'],
  forcePhoto: false,
  displayImages: true,
};

const CTX: DisplayCtx = { users: [], depts: [], currentVersion: 1 };

/** 中文按钮名可能被 antd 插入空格（如「预 览」），统一用宽松正则匹配。 */
const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

const createObjectURL = URL.createObjectURL as jest.Mock;

/** 通过编辑态的选文件入口把文件放进本次会话，返回实际写入的附件值。 */
async function attach(files: File[]): Promise<AttachmentValue[]> {
  const onChange = jest.fn();
  const { container, unmount } = render(
    <AttachmentField
      field={FIELD}
      value={[]}
      onChange={onChange}
      optionSources={[]}
    />,
  );
  const input = container.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
  await waitFor(() => {
    expect(onChange).toHaveBeenCalledTimes(files.length);
  });
  const last = onChange.mock.calls[files.length - 1][0] as AttachmentValue[];
  unmount();
  return last;
}

function renderView(value: AttachmentValue[]) {
  return render(
    <AttachmentFieldView field={FIELD} value={value} record={null} ctx={CTX} />,
  );
}

beforeEach(() => {
  createObjectURL.mockReset();
});

describe('AttachmentFieldView 只读预览（FX2）', () => {
  it('PNG 在应用内用图片预览打开', async () => {
    createObjectURL.mockReturnValueOnce('blob:png-1');
    const value = await attach([
      new File(['png'], '现场.png', { type: 'image/png' }),
    ]);
    renderView(value);
    fireEvent.click(screen.getByRole('button', { name: buttonName('预览') }));
    await waitFor(() => {
      expect(document.querySelector('.ant-image-preview')).not.toBeNull();
    });
  });

  it('PDF 在弹窗内用 iframe 打开，标题为文件名', async () => {
    createObjectURL.mockReturnValueOnce('blob:pdf-1');
    const value = await attach([
      new File(['%PDF'], '检验报告.pdf', { type: 'application/pdf' }),
    ]);
    renderView(value);
    fireEvent.click(screen.getByRole('button', { name: buttonName('预览') }));
    await waitFor(() => {
      expect(document.querySelector('iframe[src="blob:pdf-1"]')).not.toBeNull();
    });
    expect(document.querySelector('.ant-modal-title')?.textContent).toBe(
      '检验报告.pdf',
    );
  });

  it('其他格式提示不支持在线预览', async () => {
    createObjectURL.mockReturnValueOnce('blob:docx-1');
    const value = await attach([
      new File(['docx'], '方案.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    ]);
    renderView(value);
    fireEvent.click(screen.getByRole('button', { name: buttonName('预览') }));
    expect(
      await screen.findByText('该格式不支持在线预览，请下载后查看'),
    ).toBeTruthy();
  });

  it('本会话没有文件内容时沿用原来未保存内容的提示', async () => {
    renderView([
      { id: 'att-expired', fileName: '旧报告.pdf', ext: 'PDF', size: 12 },
    ]);
    fireEvent.click(screen.getByRole('button', { name: buttonName('预览') }));
    expect(
      await screen.findByText('演示环境未保存文件内容，仅保留文件信息'),
    ).toBeTruthy();
  });
});

describe('附件上传按钮的 APP 触控尺寸（R2-D A-03）', () => {
  function uploadButton(terminal: 'web' | 'app'): HTMLElement {
    render(
      <AttachmentField
        field={FIELD}
        value={[]}
        onChange={jest.fn()}
        optionSources={[]}
        terminal={terminal}
      />,
    );
    return screen.getByRole('button', { name: /上传文件/ });
  }

  it('APP 端上传按钮高度 44px', () => {
    const button = uploadButton('app');
    expect(button.style.height).toBe('44px');
  });

  it('Web 端保持 antd 默认外观（不设置行内高度）', () => {
    const button = uploadButton('web');
    expect(button.style.height).toBe('');
  });
});
