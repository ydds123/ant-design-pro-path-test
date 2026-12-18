import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import PhoneFrame, {
  PULL_THRESHOLD,
  PULL_TRIGGER_DISTANCE,
} from '../PhoneFrame';

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
});

function pointerEvent(type: string, clientY: number, button = 0): MouseEvent {
  return new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientY,
    button,
  });
}

describe('UX9 APP 模拟器 pointer 下拉刷新', () => {
  it('阈值按下拉 64px 与阻尼 0.5 推算为 32px', () => {
    expect(PULL_TRIGGER_DISTANCE).toBe(64);
    expect(PULL_THRESHOLD).toBe(32);
  });

  it('鼠标/指针下拉 64px 触发刷新，不足阈值不触发；滚动区带 overscroll-behavior: contain', () => {
    const onRefresh = jest.fn();
    const { container, rerender } = render(
      <PhoneFrame
        title="任务列表"
        pullRefresh={{ refreshing: false, onRefresh }}
      >
        <div>列表内容</div>
      </PhoneFrame>,
    );
    const screenEl = container.querySelector('.lc-app-screen');
    expect(screenEl).toBeTruthy();
    if (!screenEl) {
      return;
    }
    expect((screenEl as HTMLElement).style.overscrollBehavior).toBe('contain');

    // 拖动 60px：阻尼后 30px，未到阈值，松手不刷新
    fireEvent(screenEl, pointerEvent('pointerdown', 100));
    fireEvent(screenEl, pointerEvent('pointermove', 160));
    expect(screen.getByText('下拉刷新')).toBeTruthy();
    fireEvent(screenEl, pointerEvent('pointerup', 160));
    expect(onRefresh).not.toHaveBeenCalled();

    // 拖动 64px：阻尼后 32px，提示松开刷新，松手触发回调
    fireEvent(screenEl, pointerEvent('pointerdown', 100));
    fireEvent(screenEl, pointerEvent('pointermove', 164));
    expect(screen.getByText('松开刷新')).toBeTruthy();
    fireEvent(screenEl, pointerEvent('pointerup', 164));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // 刷新中再次下拉不重复触发
    rerender(
      <PhoneFrame
        title="任务列表"
        pullRefresh={{ refreshing: true, onRefresh }}
      >
        <div>列表内容</div>
      </PhoneFrame>,
    );
    fireEvent(screenEl, pointerEvent('pointerdown', 100));
    fireEvent(screenEl, pointerEvent('pointermove', 180));
    fireEvent(screenEl, pointerEvent('pointerup', 180));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('刷新中显示「正在刷新…」', async () => {
    render(
      <PhoneFrame
        title="任务列表"
        pullRefresh={{ refreshing: true, onRefresh: jest.fn() }}
      >
        <div>列表内容</div>
      </PhoneFrame>,
    );
    await waitFor(() => {
      expect(screen.getByText('正在刷新…')).toBeTruthy();
    });
  });
});
