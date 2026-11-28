import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';
import GasAnalysisLibraryPage from './index';

jest.mock('./useGasLibrary', () => {
  const saveGas = jest.fn().mockResolvedValue(undefined);
  const removeGas = jest.fn().mockResolvedValue(undefined);
  return {
    useGasLibrary: () => ({
      items: require('./seed').seedGases,
      loading: false,
      localOnly: false,
      saveGas,
      removeGas,
      reload: jest.fn(),
    }),
    __handlers: { saveGas, removeGas },
  };
});

const handlers = (
  jest.requireMock('./useGasLibrary') as {
    __handlers: { saveGas: jest.Mock; removeGas: jest.Mock };
  }
).__handlers;

const renderPage = () =>
  render(
    React.createElement(
      IntlProvider,
      { locale: 'zh-CN', messages: {} },
      React.createElement(GasAnalysisLibraryPage),
    ),
  );

const buttonName = (text: string) => new RegExp(text.split('').join('\\s*'));

describe('气体分析库列表页', () => {
  beforeEach(() => {
    handlers.saveGas.mockClear();
    handlers.removeGas.mockClear();
    // 检测单位配置落在 localStorage，逐条用例之间要互不影响
    window.localStorage.clear();
  });

  it('列与设备管理一致：名称 / CAS号 / 类型 / 判定依据 / 最近更新时间 / 操作', () => {
    renderPage();

    // 页面不再单独放标题栏（与「企业设备管理」一致），直接进筛选与表格
    expect(screen.getByPlaceholderText('请输入')).toBeTruthy();
    expect(screen.getByText('硫化氢')).toBeTruthy();
    // 可燃：LEL / UEL 组成的判定区间，单位取「检测单位配置」（默认可燃用 ppm）
    expect(screen.getByText('5≤数值≤15 ppm')).toBeTruthy();
    // 氧气：判定区间用数学写法，富氧并入同一行
    expect(
      screen.getByText('19.5≤数值≤21 %VOL（富氧环境 数值≤23.5 %VOL）'),
    ).toBeTruthy();
    // 有毒：三类限值一行展示
    expect(
      screen.getByText('MAC 6.57 · PC-TWA 26 · PC-STEL 53 ppm'),
    ).toBeTruthy();

    // 列头
    ['气体名称', 'CAS号', '气体类型', '最近更新时间', '操作'].forEach(
      (title) => {
        expect(screen.getAllByText(title).length).toBeGreaterThan(0);
      },
    );
    expect(screen.getAllByText('判定依据配置').length).toBeGreaterThan(0);
    // CAS 号单独成列
    expect(screen.getByText('7783-06-4')).toBeTruthy();
    // 工具栏：新增 / 导入 / 导出 / 检测单位配置
    expect(
      screen.getByRole('button', { name: buttonName('新增气体') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('导入') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('导出') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('检测单位配置') }),
    ).toBeTruthy();
  });

  it('筛选按名称命中后再查询', async () => {
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('请输入'), {
      target: { value: '硫化' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('查询') }));

    await waitFor(() => {
      expect(screen.queryByText('甲烷')).toBeNull();
    });
    expect(screen.getByText('硫化氢')).toBeTruthy();
  });

  it('新增与编辑共用同一个弹窗，编辑时回填已有配置', async () => {
    renderPage();

    fireEvent.click(
      screen.getByRole('button', { name: buttonName('新增气体') }),
    );
    expect(screen.getByText('新增气体分析库')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));

    const row = screen.getByText('硫化氢').closest('tr') as HTMLTableRowElement;
    // 操作列按设备管理的写法用文字链接
    fireEvent.click(within(row).getByText('编辑'));

    expect(screen.getByText('编辑气体分析库')).toBeTruthy();
    await waitFor(() => {
      expect(
        (screen.getByLabelText('气体名称') as HTMLInputElement).value,
      ).toBe('硫化氢');
    });
  });

  it('「查看」打开只读弹窗，不给保存按钮', async () => {
    renderPage();

    const row = screen.getByText('硫化氢').closest('tr') as HTMLTableRowElement;
    fireEvent.click(within(row).getByText('查看'));

    expect(screen.getByText('查看气体分析库')).toBeTruthy();
    await waitFor(() => {
      expect(
        (screen.getByLabelText('气体名称') as HTMLInputElement).value,
      ).toBe('硫化氢');
    });
    expect(
      (screen.getByLabelText('气体名称') as HTMLInputElement).disabled,
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: buttonName('关闭') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('保存') }),
    ).toBeNull();
  });

  it('保存时补上更新时间并回写数据源', async () => {
    renderPage();

    const row = screen.getByText('硫化氢').closest('tr') as HTMLTableRowElement;
    fireEvent.click(within(row).getByText('编辑'));
    await waitFor(() => {
      expect(
        (screen.getByLabelText('气体名称') as HTMLInputElement).value,
      ).toBe('硫化氢');
    });

    fireEvent.click(screen.getByRole('button', { name: buttonName('保存') }));

    await waitFor(() => {
      expect(handlers.saveGas).toHaveBeenCalledTimes(1);
    });
    const [saved, isNew] = handlers.saveGas.mock.calls[0];
    expect(isNew).toBe(false);
    expect(saved.id).toBe('gas-h2s');
    expect(saved.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(saved.types).toEqual(['toxic']);
  });

  it('「检测单位配置」改完立即应用到列表摘要', async () => {
    renderPage();

    fireEvent.click(
      screen.getByRole('button', { name: buttonName('检测单位配置') }),
    );
    // 小弹窗里三个单位：可燃 / 有毒 / 氧气
    await screen.findByLabelText('可燃气体检测单位');
    expect(screen.getByLabelText('有毒气体检测单位')).toBeTruthy();
    expect(screen.getByLabelText('氧含量检测单位')).toBeTruthy();

    // 把可燃单位从默认 ppm 改成 %VOL
    fireEvent.mouseDown(screen.getByLabelText('可燃气体检测单位'));
    const dropdown = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(
        '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
      );
      if (!el) {
        throw new Error('单位下拉未展开');
      }
      return el;
    });
    fireEvent.click(within(dropdown).getByTitle('%VOL（体积分数）'));

    fireEvent.click(screen.getByRole('button', { name: buttonName('保存') }));

    await waitFor(() => {
      expect(screen.getByText('5≤数值≤15 %VOL')).toBeTruthy();
    });
    expect(screen.queryByText('5≤数值≤15 ppm')).toBeNull();
  });
});
