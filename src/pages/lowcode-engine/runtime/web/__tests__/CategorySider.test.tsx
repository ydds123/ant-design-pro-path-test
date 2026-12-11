import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { ResolvedCategory } from '../../../engine/rules/category';
import { ServiceError } from '../../../engine/serviceContract';
import CategorySider from '../CategorySider';

const RESOLVED: ResolvedCategory = {
  sourceKey: 'src-area',
  fieldId: 'fld-l1-area',
  hierarchical: true,
  nodes: [
    { id: 'oi-area-lng', label: 'LNG罐区', parentId: null, order: 1 },
    { id: 'oi-area-gas', label: '气化区', parentId: null, order: 2 },
  ],
};

const COUNTS = [
  { key: 'all', count: 25 },
  { key: 'oi-area-lng', count: 5 },
  { key: 'oi-area-gas', count: 3 },
  { key: 'uncategorized', count: 5 },
];

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

function renderSider(options: {
  error?: ServiceError;
  loading?: boolean;
  onReload?: () => void;
}) {
  const onSelect = jest.fn();
  render(
    <CategorySider
      resolved={RESOLVED}
      selected="all"
      counts={COUNTS}
      loading={options.loading ?? false}
      error={options.error}
      onReload={options.onReload}
      showCount
      onSelect={onSelect}
    />,
  );
  return { onSelect };
}

describe('CategorySider 计数三态（PRD 2.5）', () => {
  it('读取成功时显示计数', () => {
    renderSider({});
    expect(screen.getByText('25')).toBeTruthy();
    expect(screen.getAllByText('5')).toHaveLength(2);
    expect(screen.queryByText('加载失败，请重新加载')).toBeNull();
  });

  it('读取失败时显示失败提示与重新加载，不把失败显示成 0', () => {
    const onReload = jest.fn();
    renderSider({
      error: new ServiceError('FAILED', '模拟统计失败'),
      onReload,
    });
    expect(screen.getByText('加载失败，请重新加载')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByText('25')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('重新加载') }),
    );
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('读取失败时分类树仍可点选', () => {
    const { onSelect } = renderSider({
      error: new ServiceError('FAILED', '模拟统计失败'),
    });
    fireEvent.click(screen.getByText('LNG罐区'));
    expect(onSelect).toHaveBeenCalledWith('oi-area-lng');
  });

  it('加载中不显示计数', () => {
    renderSider({ loading: true });
    expect(screen.queryByText('25')).toBeNull();
    expect(screen.queryByText('0')).toBeNull();
  });
});
