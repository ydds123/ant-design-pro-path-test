import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { AttachmentField } from '../../../../engine/types';

type AttachmentPropsComponent = typeof import('../AttachmentProps').default;
let AttachmentProps: AttachmentPropsComponent;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  AttachmentProps = jest.requireActual<{
    default: AttachmentPropsComponent;
  }>('../AttachmentProps').default;
});

function attachmentField(
  accept: string[],
  displayImages = true,
): AttachmentField {
  return {
    id: 'fld-photo',
    type: 'attachment',
    name: '整改前照片',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-18 09:00:00',
    binding: { kind: 'column', column: 'f_photo', columnStatus: 'ready' },
    maxCount: 10,
    accept,
    forcePhoto: false,
    displayImages,
  };
}

describe('附件「列表、详情直接显示图片」开关（契约 v3.0）', () => {
  it('只允许图片类型时显示开关，默认打开，可切换', () => {
    const field = attachmentField(['JPG', 'PNG', 'JPEG']);
    const onUpdateField = jest.fn();
    render(<AttachmentProps field={field} onUpdateField={onUpdateField} />);
    const switchButton = screen.getByRole('switch', {
      name: '列表、详情直接显示图片',
    }) as HTMLButtonElement;
    expect(switchButton.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(switchButton);
    expect(onUpdateField).toHaveBeenCalledTimes(1);
    const [fieldId, mutator] = onUpdateField.mock.calls[0] as [
      string,
      (target: AttachmentField) => void,
    ];
    expect(fieldId).toBe(field.id);
    const next = { ...field };
    mutator(next);
    expect(next.displayImages).toBe(false);
  });

  it('支持类型包含非图片时不显示该开关', () => {
    render(
      <AttachmentProps
        field={attachmentField(['PNG', 'PDF'])}
        onUpdateField={jest.fn()}
      />,
    );
    expect(screen.queryByText('列表、详情直接显示图片')).toBeNull();
  });
});
