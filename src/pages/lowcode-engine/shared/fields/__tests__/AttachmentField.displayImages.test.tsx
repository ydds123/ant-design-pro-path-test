import { render, screen } from '@testing-library/react';
import React from 'react';
import type { DisplayCtx } from '../../../engine/rules/fieldDisplay';
import type {
  AttachmentField as AttachmentFieldConfig,
  AttachmentValue,
} from '../../../engine/types';

type ViewComponent = typeof import('../AttachmentField').AttachmentFieldView;
let AttachmentFieldView: ViewComponent;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  AttachmentFieldView =
    jest.requireActual<typeof import('../AttachmentField')>(
      '../AttachmentField',
    ).AttachmentFieldView;
});

const CTX: DisplayCtx = { users: [], depts: [], currentVersion: 1 };

function photoField(displayImages: boolean): AttachmentFieldConfig {
  return {
    id: 'fld-before-photo',
    name: '整改前照片',
    type: 'attachment',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-18 09:00:00',
    binding: { kind: 'column', column: 'f_photo', columnStatus: 'ready' },
    maxCount: 10,
    accept: ['JPG', 'PNG', 'JPEG'],
    forcePhoto: false,
    displayImages,
  };
}

const VALUE: AttachmentValue[] = [
  { id: 'att-1', fileName: 'before.jpg', ext: 'JPG', size: 2048 },
];

describe('附件只读态与详情直接显示图片（契约 v3.0）', () => {
  it('只允许图片且开启直接显示图片时显示缩略图', () => {
    const { container } = render(
      <AttachmentFieldView
        field={photoField(true)}
        value={VALUE}
        record={null}
        ctx={CTX}
      />,
    );
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('alt')).toBe('before.jpg');
    expect(screen.queryByRole('button', { name: /预\s*览/ })).toBeNull();
  });

  it('关闭直接显示图片时仍显示文件名与预览按钮', () => {
    render(
      <AttachmentFieldView
        field={photoField(false)}
        value={VALUE}
        record={null}
        ctx={CTX}
      />,
    );
    expect(screen.getByText('before.jpg')).toBeTruthy();
    expect(screen.getByRole('button', { name: /预\s*览/ })).toBeTruthy();
  });
});
