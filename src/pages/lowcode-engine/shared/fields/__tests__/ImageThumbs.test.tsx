import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { AttachmentValue } from '../../../engine/types';

type ImageThumbsComponent = typeof import('../ImageThumbs').default;
let ImageThumbs: ImageThumbsComponent;
let isImageOnlyAccept: typeof import('../attachmentContent').isImageOnlyAccept;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ImageThumbs = jest.requireActual<{ default: ImageThumbsComponent }>(
    '../ImageThumbs',
  ).default;
  isImageOnlyAccept = jest.requireActual<typeof import('../attachmentContent')>(
    '../attachmentContent',
  ).isImageOnlyAccept;
});

function item(index: number): AttachmentValue {
  return {
    id: `att-${index}`,
    fileName: `整改照片${index}.jpg`,
    ext: 'JPG',
    size: 1024,
  };
}

describe('ImageThumbs（缩略图 + 预览）', () => {
  it('最多显示 3 张缩略图并折叠为「+N」，没有会话内容时用占位图', () => {
    const { container } = render(
      <ImageThumbs items={[item(1), item(2), item(3), item(4), item(5)]} />,
    );
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(3);
    expect(images[0].getAttribute('alt')).toBe('整改照片1.jpg');
    expect(images[0].getAttribute('src')).toContain('data:image/svg+xml');
    expect(decodeURIComponent(images[0].getAttribute('src') ?? '')).toContain(
      '整改照片1.jpg',
    );
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('点击缩略图用 antd Image 预览，并可切换到下一张', async () => {
    const { container } = render(
      <ImageThumbs items={[item(1), item(2), item(3), item(4)]} />,
    );
    const first = container.querySelector('img') as HTMLImageElement;
    fireEvent.click(first);
    const preview = await screen.findByText('1 / 4');
    expect(preview).toBeTruthy();
    const next = document.querySelector(
      '.ant-image-preview-switch-next',
    ) as HTMLElement | null;
    expect(next).not.toBeNull();
    if (next) {
      fireEvent.click(next);
    }
    expect(await screen.findByText('2 / 4')).toBeTruthy();
  });

  it('maxVisible=null 时显示全部缩略图', () => {
    const { container } = render(
      <ImageThumbs
        items={[item(1), item(2), item(3), item(4)]}
        maxVisible={null}
      />,
    );
    expect(container.querySelectorAll('img')).toHaveLength(4);
    expect(screen.queryByText(/^\+\d+$/)).toBeNull();
  });

  it('只允许图片类型的判定', () => {
    expect(isImageOnlyAccept(['JPG', 'PNG', 'JPEG'])).toBe(true);
    expect(isImageOnlyAccept(['PNG', 'PDF'])).toBe(false);
    expect(isImageOnlyAccept([])).toBe(false);
  });
});
