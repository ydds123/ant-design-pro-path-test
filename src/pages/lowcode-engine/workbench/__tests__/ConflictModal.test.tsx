import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import ConflictModal from '../ConflictModal';

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

function renderModal(onContinue = jest.fn(), onLoadLatest = jest.fn()) {
  render(
    <ConflictModal
      open
      message="草稿已被其他配置人员更新，请载入最新草稿后再编辑"
      onContinue={onContinue}
      onLoadLatest={onLoadLatest}
    />,
  );
  return { onContinue, onLoadLatest };
}

describe('保存 / 发布冲突确认框（W-01）', () => {
  it('点「载入最新草稿」先出现二次确认，取消不会载入', async () => {
    const { onLoadLatest, onContinue } = renderModal();

    expect(screen.getByText('草稿已更新')).toBeTruthy();
    expect(screen.getByText(/草稿已被其他配置人员更新/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /载入最新草稿/ }));
    expect(
      await screen.findByText('载入后将丢弃本地未保存的修改，是否继续？'),
    ).toBeTruthy();
    expect(onLoadLatest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    expect(onLoadLatest).not.toHaveBeenCalled();
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('二次确认点「载入」才真正载入最新草稿', async () => {
    const { onLoadLatest } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: /载入最新草稿/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('载入') }),
    );
    await waitFor(() => {
      expect(onLoadLatest).toHaveBeenCalledTimes(1);
    });
  });

  it('「继续编辑」默认按钮只关闭弹窗，不触发载入', () => {
    const { onContinue, onLoadLatest } = renderModal();
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('继续编辑') }),
    );
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onLoadLatest).not.toHaveBeenCalled();
  });
});
