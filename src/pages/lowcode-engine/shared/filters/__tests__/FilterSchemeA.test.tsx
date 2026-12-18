import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import React, { useState } from 'react';
import type { FilterValue } from '../../../engine/serviceContract';
import FilterSchemeA, { type FilterSchemeAEntry } from '../FilterSchemeA';
import { validateFilterValue } from '../filterScheme';

Object.assign(globalThis, { React });

function makeEntries(count: number): FilterSchemeAEntry[] {
  return Array.from({ length: count }, (_, index) => {
    const key = `e${index + 1}`;
    const label = `条件${index + 1}`;
    return {
      key,
      label,
      controlId: `lc-filter-${key}`,
      validate: (value) =>
        validateFilterValue(
          { kind: 'containsText', label, placeholder: '' },
          value,
        ),
      tagText: (value) => (value.kind === 'text' ? value.keyword.trim() : ''),
      renderControl: (args) => (
        <input
          id={args.controlId}
          aria-describedby={args.describedBy}
          value={args.value?.kind === 'text' ? args.value.keyword : ''}
          onChange={(event) => {
            const next = event.target.value;
            args.onChange(next ? { kind: 'text', keyword: next } : undefined);
          }}
        />
      ),
    };
  });
}

function Harness({ entries }: { entries: FilterSchemeAEntry[] }) {
  const [values, setValues] = useState<Record<string, FilterValue>>({});
  const [applied, setApplied] = useState<Record<string, FilterValue>>({});
  return (
    <FilterSchemeA
      entries={entries}
      values={values}
      applied={applied}
      onChangeValues={setValues}
      onApply={setApplied}
      onReset={() => {
        setValues({});
        setApplied({});
      }}
    />
  );
}

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

function closeTag(tagText: string) {
  const tag = screen.getByText(tagText).closest('.ant-tag');
  const close = tag?.querySelector('.ant-tag-close-icon');
  expect(close).toBeTruthy();
  fireEvent.click(close as Element);
}

describe('UX6 筛选区方案 A 组件', () => {
  it('第一行只渲染前 3 个筛选项，其余放进「更多筛选（N）」Popover，带 aria-expanded', async () => {
    render(<Harness entries={makeEntries(5)} />);
    const form = screen.getByRole('form', { name: '筛选查询' });
    expect(within(form).getByLabelText('条件1')).toBeTruthy();
    expect(within(form).getByLabelText('条件2')).toBeTruthy();
    expect(within(form).getByLabelText('条件3')).toBeTruthy();
    expect(within(form).queryByLabelText('条件4')).toBeNull();
    expect(within(form).queryByLabelText('条件5')).toBeNull();

    const moreButton = screen.getByRole('button', {
      name: buttonName('更多筛选（2）'),
    });
    expect(moreButton.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(moreButton);
    await waitFor(() => {
      expect(
        screen
          .getByRole('button', { name: buttonName('更多筛选（2）') })
          .getAttribute('aria-expanded'),
      ).toBe('true');
    });
    expect(screen.getByLabelText('条件4')).toBeTruthy();
    expect(screen.getByLabelText('条件5')).toBeTruthy();
    // 浮层内容渲染在 Card 表单之外，打开浮层不改变卡片内的筛选项数量。
    expect(within(form).queryByLabelText('条件4')).toBeNull();
  });

  it('浮层内修改点「确定」才生效；Tag 可单独移除，「清空」后全部移除', async () => {
    render(<Harness entries={makeEntries(5)} />);

    // 主筛选项点「查询」生效。
    fireEvent.change(screen.getByLabelText('条件1'), {
      target: { value: '第一个' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('查询') }));
    expect(screen.getByText('条件1：第一个')).toBeTruthy();

    // 浮层内修改不立即生效，点「确定」后出现 Tag。
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('更多筛选（2）') }),
    );
    fireEvent.change(await screen.findByLabelText('条件4'), {
      target: { value: '第四个' },
    });
    expect(screen.queryByText('条件4：第四个')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    await waitFor(() => {
      expect(screen.getByText('条件4：第四个')).toBeTruthy();
    });

    // 单独移除第一个条件，列表条件恢复，第四个条件保留。
    closeTag('条件1：第一个');
    await waitFor(() => {
      expect(screen.queryByText('条件1：第一个')).toBeNull();
    });
    expect(screen.getByText('条件4：第四个')).toBeTruthy();

    // 清空后所有条件移除，清空按钮消失。
    fireEvent.click(screen.getByRole('button', { name: buttonName('清空') }));
    await waitFor(() => {
      expect(screen.queryByText('条件4：第四个')).toBeNull();
    });
    expect(
      screen.queryByRole('button', { name: buttonName('清空') }),
    ).toBeNull();
  });

  it('浮层内「重置」只清空草稿，点「确定」后已生效条件被清除', async () => {
    render(<Harness entries={makeEntries(4)} />);
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('更多筛选（1）') }),
    );
    fireEvent.change(await screen.findByLabelText('条件4'), {
      target: { value: '临时值' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    await waitFor(() => {
      expect(screen.getByText('条件4：临时值')).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole('button', { name: buttonName('更多筛选（1）') }),
    );
    expect(
      ((await screen.findByLabelText('条件4')) as HTMLInputElement).value,
    ).toBe('临时值');
    const panel = document.getElementById('lc-filter-more-panel');
    expect(panel).toBeTruthy();
    fireEvent.click(
      within(panel as HTMLElement).getByRole('button', {
        name: buttonName('重置'),
      }),
    );
    expect((screen.getByLabelText('条件4') as HTMLInputElement).value).toBe('');
    // 点「重置」本身不生效，已生效 Tag 仍在。
    expect(screen.getByText('条件4：临时值')).toBeTruthy();
    fireEvent.click(
      within(panel as HTMLElement).getByRole('button', {
        name: buttonName('确定'),
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText('条件4：临时值')).toBeNull();
    });
  });
});
