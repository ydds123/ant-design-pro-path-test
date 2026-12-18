import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import AppWorkflowTabs from '../AppWorkflowTabs';

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
});

const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();

function overrideMetric(name: string, getter: () => number) {
  originalDescriptors.set(
    name,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
  );
  Object.defineProperty(HTMLElement.prototype, name, {
    configurable: true,
    get: getter,
  });
}

beforeEach(() => {
  overrideMetric('scrollWidth', function scrollWidth(this: HTMLElement) {
    return this.classList?.contains('ant-tabs-nav-wrap') ? 420 : 0;
  });
  overrideMetric('clientWidth', function clientWidth(this: HTMLElement) {
    return this.classList?.contains('ant-tabs-nav-wrap') ? 300 : 0;
  });
  overrideMetric('offsetWidth', function offsetWidth(this: HTMLElement) {
    return this.classList?.contains('ant-tabs-tab-active') ? 90 : 0;
  });
  overrideMetric('offsetLeft', function offsetLeft(this: HTMLElement) {
    if (!this.classList?.contains('ant-tabs-tab-active')) {
      return 0;
    }
    return (this.textContent ?? '').includes('全部') ? 350 : 40;
  });
});

afterEach(() => {
  for (const [name, descriptor] of originalDescriptors) {
    if (descriptor) {
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[
        name
      ];
    }
  }
  originalDescriptors.clear();
});

const BIG_COUNTS = {
  draft: 1000,
  started: 1000,
  todo: 1000,
  done: 1000,
  all: 1000,
};

describe('UX9 APP 页签大计数与自动滚动', () => {
  it('计数 999+ 时页签横向溢出显示右侧渐隐提示，滚到中间两侧都有提示，切换页签自动滚到可见区域', async () => {
    const { container, rerender } = render(
      <App>
        <AppWorkflowTabs
          activeKey="all"
          tabCounts={BIG_COUNTS}
          onChange={jest.fn()}
        />
      </App>,
    );

    expect(screen.getAllByText('999+')).toHaveLength(5);
    const shell = container.querySelector('.lc-app-tabs-shell');
    const wrap = container.querySelector('.ant-tabs-nav-wrap');
    expect(shell).toBeTruthy();
    expect(wrap).toBeTruthy();
    if (!shell || !wrap) {
      return;
    }

    // 初始激活「全部」在最右侧：自动滚到最大滚动位置（420 - 300 = 120），左侧出现渐隐提示
    await waitFor(() => {
      expect((wrap as HTMLElement).scrollLeft).toBe(120);
    });
    expect(shell.querySelector('.lc-app-tabs-fade-left')).toBeTruthy();
    expect(shell.querySelector('.lc-app-tabs-fade-right')).toBeNull();

    // 滚回最左侧：右侧出现渐隐提示，左侧消失
    (wrap as HTMLElement).scrollLeft = 50;
    fireEvent.scroll(wrap);
    await waitFor(() => {
      expect(shell.querySelector('.lc-app-tabs-fade-left')).toBeTruthy();
      expect(shell.querySelector('.lc-app-tabs-fade-right')).toBeTruthy();
    });
    (wrap as HTMLElement).scrollLeft = 0;
    fireEvent.scroll(wrap);
    await waitFor(() => {
      expect(shell.querySelector('.lc-app-tabs-fade-left')).toBeNull();
      expect(shell.querySelector('.lc-app-tabs-fade-right')).toBeTruthy();
    });

    // 切换到「我的待办」：自动把当前页签滚回可见区域
    rerender(
      <App>
        <AppWorkflowTabs
          activeKey="todo"
          tabCounts={BIG_COUNTS}
          onChange={jest.fn()}
        />
      </App>,
    );
    await waitFor(() => {
      expect((wrap as HTMLElement).scrollLeft).toBe(0);
    });
  });
});
