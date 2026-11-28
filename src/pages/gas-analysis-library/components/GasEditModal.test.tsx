import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { DEFAULT_DETECTION_UNITS, UNIT_OPTIONS } from '../constants';
import type { GasAnalysisItem } from '../data.d';
import { seedGases } from '../seed';
import GasEditModal from './GasEditModal';

interface RenderOptions {
  gas?: GasAnalysisItem | null;
  units?: typeof DEFAULT_DETECTION_UNITS;
}

const renderModal = ({ gas = null, units }: RenderOptions = {}) => {
  const onSubmit = jest.fn();
  const onCancel = jest.fn();
  render(
    <GasEditModal
      open
      gas={gas}
      units={units}
      onCancel={onCancel}
      onSubmit={onSubmit}
    />,
  );
  return { onSubmit, onCancel };
};

const checkType = (label: RegExp) => {
  fireEvent.click(screen.getByRole('checkbox', { name: label }));
};

const setBoundValue = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

/** antd 会在两个汉字之间插入空格，按钮的可访问名是「取 消」这种形态 */
const buttonName = (text: string) => new RegExp(text.split('').join('\\s*'));

/** 按需造一条记录，用于验证「数据里已有某个判断区块」的渲染路径 */
const buildGas = (patch: Partial<GasAnalysisItem>): GasAnalysisItem => ({
  id: 'gas-test',
  name: '测试气体',
  casNo: '74-82-8',
  types: [],
  ...patch,
});

const gasWithAllDomains = buildGas({
  name: '全判断气体',
  types: ['combustible', 'toxic', 'oxygen'],
  combustible: {
    lel: { value: 4, inclusive: true },
    uel: { value: 75, inclusive: true },
  },
  toxic: { source: 'detector', limits: { mac: 6.57 } },
  oxygen: {
    min: { value: 19.5, inclusive: true },
    max: { value: 21, inclusive: true },
    enrichedMax: { value: 23.5, inclusive: true },
  },
});

describe('GasEditModal 信息架构', () => {
  it('基础信息里就能选气体类型，未选类型时不出现任何判断配置', async () => {
    renderModal();

    expect(screen.getByText('基础信息')).toBeTruthy();
    expect(screen.getByLabelText('气体名称')).toBeTruthy();
    expect(screen.getByLabelText('CAS 号')).toBeTruthy();
    expect(screen.getByText('气体类型')).toBeTruthy();
    // 说明性文案已按批注移除，页面上不再有这些辅助描述
    expect(screen.queryByText(/互不影响/)).toBeNull();

    // 未选类型：没有判断配置区块
    expect(screen.queryByText('可燃判断')).toBeNull();
    expect(screen.queryByText('氧气判断')).toBeNull();
    expect(screen.queryByText('有毒判断')).toBeNull();

    // 三个气体类型（富氧已并入氧气判断，不再是独立入口）
    const typeCheckboxes = screen
      .getAllByRole('checkbox')
      .map((item) => item.getAttribute('value'));
    expect(typeCheckboxes).toEqual(['combustible', 'toxic', 'oxygen']);
    expect(screen.queryByRole('checkbox', { name: /富氧/ })).toBeNull();
  });

  it('勾选什么类型就出现哪些判断区块，全部平铺不做 Tab', async () => {
    renderModal();

    checkType(/^可燃/);
    await waitFor(() => {
      expect(screen.getByText('可燃判断')).toBeTruthy();
    });
    expect(screen.queryByText('氧气判断')).toBeNull();

    checkType(/^有毒/);
    await waitFor(() => {
      expect(screen.getByText('有毒判断')).toBeTruthy();
    });
    expect(screen.getByLabelText('判定取数来源')).toBeTruthy();
    expect(screen.getByLabelText('最高容许浓度（MAC）')).toBeTruthy();

    // 全部平铺：没有 Tabs
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('富氧并入氧气判断：勾氧气后四行字段与判定区间预览', async () => {
    renderModal();
    checkType(/^氧气$/);

    await waitFor(() => {
      expect(screen.getByText('氧气判断')).toBeTruthy();
    });
    // 富氧不再是独立区块
    expect(screen.queryByText('富氧判断')).toBeNull();
    ['最小氧含量', '最大氧含量', '富氧环境下最大氧含量', '单位'].forEach(
      (label) => {
        expect(screen.getByLabelText(label)).toBeTruthy();
      },
    );
    expect(screen.getAllByLabelText('单位')).toHaveLength(1);

    setBoundValue('最小氧含量', '19.5');
    setBoundValue('最大氧含量', '21');
    setBoundValue('富氧环境下最大氧含量', '23.5');
    await waitFor(() => {
      expect(
        (screen.getByLabelText('判定区间预览') as HTMLInputElement).value,
      ).toBe('19.5≤数值≤21 %VOL（富氧环境 数值≤23.5 %VOL）');
    });
  });

  it('已有数据里的氧气判断（含富氧上限）照常回填', async () => {
    renderModal({ gas: gasWithAllDomains });

    await waitFor(() => {
      expect(screen.getByText('氧气判断')).toBeTruthy();
    });
    ['可燃判断', '有毒判断', '氧气判断'].forEach((title) => {
      expect(screen.getByText(title)).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('富氧环境下最大氧含量') as HTMLInputElement).value,
    ).toBe('23.50');
    // 可燃 / 氧气两处「单位」+ 有毒的「检测单位」
    expect(screen.getAllByLabelText('单位')).toHaveLength(2);
    expect(screen.getByLabelText('检测单位')).toBeTruthy();
  });

  it('可燃判断里 LEL / UEL 共用同一个单位（只读），并回显判定区间', async () => {
    renderModal();
    checkType(/^可燃/);

    await waitFor(() => {
      expect(screen.getByText('可燃判断')).toBeTruthy();
    });
    expect(screen.getByLabelText('爆炸下限 LEL')).toBeTruthy();
    expect(screen.getByLabelText('爆炸上限 UEL')).toBeTruthy();
    expect(screen.getAllByLabelText('单位')).toHaveLength(1);
    expect(screen.queryByText('LEL 单位')).toBeNull();
    expect(screen.queryByText('UEL 单位')).toBeNull();

    // 空值时的只读回显
    const preview = screen.getByLabelText('判定区间预览') as HTMLInputElement;
    expect(preview.readOnly).toBe(true);
    expect(preview.value).toBe('—');

    setBoundValue('爆炸下限 LEL', '4');
    setBoundValue('爆炸上限 UEL', '75');
    await waitFor(() => {
      expect(
        (screen.getByLabelText('判定区间预览') as HTMLInputElement).value,
      ).toBe('4≤数值≤75 ppm');
    });

    // 只有一侧时展示单边形态
    setBoundValue('爆炸上限 UEL', '');
    await waitFor(() => {
      expect(
        (screen.getByLabelText('判定区间预览') as HTMLInputElement).value,
      ).toBe('4≤数值 ppm');
    });

    // 「是否包含」控制等号：取消后变成严格小于
    setBoundValue('爆炸上限 UEL', '75');
    fireEvent.click(screen.getAllByRole('checkbox', { name: '是否包含' })[1]);
    await waitFor(() => {
      expect(
        (screen.getByLabelText('判定区间预览') as HTMLInputElement).value,
      ).toBe('4≤数值<75 ppm');
    });
  });

  it('有毒判断用限值列表而不是表格', async () => {
    renderModal();
    checkType(/^有毒/);

    await waitFor(() => {
      expect(screen.getByText('有毒判断')).toBeTruthy();
    });
    expect(screen.getByLabelText('判定取数来源')).toBeTruthy();
    expect(screen.getByLabelText('检测单位')).toBeTruthy();
    expect(screen.getByText('职业接触限值')).toBeTruthy();
    // 限值字段标签用全称，ⓘ 里才是详细口径
    expect(screen.getByLabelText('最高容许浓度（MAC）')).toBeTruthy();
    expect(
      screen.getByLabelText('时间加权平均容许浓度（PC-TWA）'),
    ).toBeTruthy();
    expect(screen.getByLabelText('短时间接触容许浓度（PC-STEL）')).toBeTruthy();
    // 判定取数来源默认「气体检测仪显示值」且不可编辑
    expect(
      (
        screen.getByRole('combobox', {
          name: /判定取数来源/,
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
    expect(screen.getByTitle('气体检测仪显示值')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('可燃 / 氧气 / 检测单位 都读「检测单位配置」，弹窗内只读且共用同一份下拉', async () => {
    const units = {
      combustible: '%LEL',
      toxic: 'mg/m³',
      oxygen: '%VOL',
    };
    renderModal({ gas: gasWithAllDomains, units });
    await waitFor(() => {
      expect(screen.getByText('氧气判断')).toBeTruthy();
    });

    const unitSelects = screen.getAllByLabelText('单位');
    // 可燃 / 氧气 两处「单位」+ 有毒的「检测单位」
    expect(unitSelects).toHaveLength(2);
    [...unitSelects, screen.getByLabelText('检测单位')].forEach((field) => {
      expect((field as HTMLInputElement).disabled).toBe(true);
    });

    // 三处单位都按传入的检测单位配置回显，标签来自同一份 UNIT_OPTIONS
    const unitFields = [
      ...unitSelects.map((field) => field.closest('.ant-form-item')),
      screen.getByLabelText('检测单位').closest('.ant-form-item'),
    ];
    const optionLabels = UNIT_OPTIONS.map((option) => option.label);
    const selectedLabels = unitFields.map(
      (item) =>
        item?.querySelector('.ant-select-content-has-value')?.textContent ?? '',
    );
    expect(selectedLabels).toEqual([
      '%LEL（爆炸下限百分比）',
      '%VOL（体积分数）',
      'mg/m³（毫克每立方米）',
    ]);
    selectedLabels.forEach((label) => {
      expect(optionLabels).toContain(label);
    });
  });

  it('界面由 antd 原生组件构成，不再使用自定义容器样式', async () => {
    renderModal();
    checkType(/^可燃/);

    await waitFor(() => {
      expect(screen.getByText('可燃判断')).toBeTruthy();
    });

    const modal = screen
      .getByText('可燃判断')
      .closest('.ant-modal') as HTMLElement;
    // 分组标题沿用企业设备管理等页面的统一分区样式
    expect(screen.getByText('可燃判断').className).toContain('acss-');
    expect(modal.querySelector('.ant-checkbox-group')).toBeTruthy();
    expect(modal.querySelector('.ant-input-filled')).toBeTruthy();

    // 曾经的自定义视觉容器全部退场
    expect(modal.querySelector('.gas-analysis-type-card')).toBeNull();
    expect(modal.querySelector('.gas-analysis-extension')).toBeNull();
    expect(modal.querySelector('.gas-analysis-subpanel')).toBeNull();
    expect(modal.querySelector('.gas-analysis-limit-list')).toBeNull();
    expect(modal.querySelector('.gas-analysis-preview')).toBeNull();
  });

  it('LEL 不得大于等于 UEL，校验失败不提交', async () => {
    const { onSubmit } = renderModal();

    fireEvent.change(screen.getByLabelText('气体名称'), {
      target: { value: '甲烷' },
    });
    checkType(/^可燃/);
    await waitFor(() => {
      expect(screen.getByLabelText('爆炸下限 LEL')).toBeTruthy();
    });
    setBoundValue('爆炸下限 LEL', '15');
    setBoundValue('爆炸上限 UEL', '5');

    fireEvent.click(screen.getByRole('button', { name: buttonName('创建') }));

    await waitFor(() => {
      expect(screen.getByText('爆炸下限必须小于爆炸上限')).toBeTruthy();
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('CAS 号必填且格式错误时不提交', async () => {
    const { onSubmit } = renderModal();

    fireEvent.change(screen.getByLabelText('气体名称'), {
      target: { value: '甲烷' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('创建') }));

    await waitFor(() => {
      expect(screen.getByText('请填写 CAS 号')).toBeTruthy();
    });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('CAS 号'), {
      target: { value: '7783064' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('创建') }));

    await waitFor(() => {
      expect(screen.getByText('CAS 号格式形如 7783-06-4')).toBeTruthy();
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('提交时只保留启用配置域，未勾选的类型不写入', async () => {
    const { onSubmit } = renderModal();

    fireEvent.change(screen.getByLabelText('气体名称'), {
      target: { value: '硫化氢' },
    });
    fireEvent.change(screen.getByLabelText('CAS 号'), {
      target: { value: '7783-06-4' },
    });
    checkType(/^可燃/);
    await waitFor(() => {
      expect(screen.getByLabelText('爆炸下限 LEL')).toBeTruthy();
    });
    setBoundValue('爆炸下限 LEL', '4');
    setBoundValue('爆炸上限 UEL', '75');
    checkType(/^有毒/);
    await waitFor(() => {
      expect(screen.getByLabelText('最高容许浓度（MAC）')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('最高容许浓度（MAC）'), {
      target: { value: '6.57' },
    });

    fireEvent.click(screen.getByRole('button', { name: buttonName('创建') }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const payload = onSubmit.mock.calls[0][0] as GasAnalysisItem;
    expect(payload.name).toBe('硫化氢');
    expect(payload.casNo).toBe('7783-06-4');
    expect(payload.types).toEqual(['combustible', 'toxic']);
    expect(payload.combustible?.lel.value).toBe(4);
    expect(payload.combustible?.lel.inclusive).toBe(true);
    // 单位是全库配置，不再落到气体记录里
    expect(payload.combustible).not.toHaveProperty('unit');
    expect(payload.toxic?.limits.mac).toBe(6.57);
    // 没有勾选氧气 → 氧气配置域整体裁掉
    expect(payload.oxygen).toBeUndefined();
  });

  it('富氧上限填了才保存，并且跟氧气判断一起落库', async () => {
    const { onSubmit } = renderModal({
      gas: buildGas({
        name: '氧气',
        types: ['oxygen'],
        oxygen: {
          min: { value: 19.5, inclusive: true },
          max: { value: 21, inclusive: true },
          enrichedMax: { inclusive: true },
        },
      }),
    });
    await waitFor(() => {
      expect(screen.getByLabelText('富氧环境下最大氧含量')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('富氧环境下最大氧含量'), {
      target: { value: '23.5' },
    });

    fireEvent.click(screen.getByRole('button', { name: buttonName('保存') }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    const payload = onSubmit.mock.calls[0][0] as GasAnalysisItem;
    expect(payload.types).toEqual(['oxygen']);
    expect(payload.oxygen).toEqual({
      min: { value: 19.5, inclusive: true },
      max: { value: 21, inclusive: true },
      enrichedMax: { value: 23.5, inclusive: true },
    });
  });

  it('编辑已有记录时回填各配置域', async () => {
    renderModal({ gas: seedGases[2] }); // 氧气：19.5~21，富氧上限 23.5

    expect((screen.getByLabelText('气体名称') as HTMLInputElement).value).toBe(
      '氧气',
    );
    expect((screen.getByLabelText('CAS 号') as HTMLInputElement).value).toBe(
      '7782-44-7',
    );
    await waitFor(() => {
      expect(screen.getByText('氧气判断')).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('最大氧含量') as HTMLInputElement).value,
    ).toBe('21.00');
    expect(
      (screen.getByLabelText('富氧环境下最大氧含量') as HTMLInputElement).value,
    ).toBe('23.50');
    expect(
      screen.getByRole('button', { name: buttonName('保存') }),
    ).toBeTruthy();
  });

  it('有毒记录回填职业接触限值（曾经因为 Space.Compact 挡住 value 而显示为空）', async () => {
    renderModal({ gas: seedGases[0] });

    await waitFor(() => {
      expect(screen.getByText('有毒判断')).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('最高容许浓度（MAC）') as HTMLInputElement).value,
    ).toBe('6.57');
    expect(
      (
        screen.getByLabelText(
          '时间加权平均容许浓度（PC-TWA）',
        ) as HTMLInputElement
      ).value,
    ).toBe('26.00');
    expect(
      (
        screen.getByLabelText(
          '短时间接触容许浓度（PC-STEL）',
        ) as HTMLInputElement
      ).value,
    ).toBe('53.00');
    // 判定取数来源与检测单位同样要回填
    expect(screen.getByTitle('气体检测仪显示值')).toBeTruthy();
    expect(screen.getByTitle('ppm（百万分之一）')).toBeTruthy();
  });

  it('可燃记录回填爆炸上下限，区间预览用检测单位配置的单位', async () => {
    renderModal({
      gas: seedGases[1],
      units: { ...DEFAULT_DETECTION_UNITS, combustible: '%VOL' },
    });

    await waitFor(() => {
      expect(screen.getByText('可燃判断')).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('爆炸下限 LEL') as HTMLInputElement).value,
    ).toBe('5.00');
    expect(
      (screen.getByLabelText('爆炸上限 UEL') as HTMLInputElement).value,
    ).toBe('15.00');
    expect(
      (screen.getByLabelText('判定区间预览') as HTMLInputElement).value,
    ).toBe('5≤数值≤15 %VOL');
  });

  it('同一弹窗切换记录时不残留上一条的值', async () => {
    const onSubmit = jest.fn();
    const { rerender } = render(
      <GasEditModal
        open
        gas={seedGases[0]}
        onCancel={() => {}}
        onSubmit={onSubmit}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText('有毒判断')).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('最高容许浓度（MAC）') as HTMLInputElement).value,
    ).toBe('6.57');

    // 换成甲烷（可燃，没有有毒配置）
    rerender(
      <GasEditModal
        open
        gas={seedGases[1]}
        onCancel={() => {}}
        onSubmit={onSubmit}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText('可燃判断')).toBeTruthy();
    });
    expect(
      (screen.getByLabelText('爆炸下限 LEL') as HTMLInputElement).value,
    ).toBe('5.00');
    expect(screen.queryByText('有毒判断')).toBeNull();
    expect(screen.queryByLabelText('最高容许浓度（MAC）')).toBeNull();
  });

  it('有未保存更改时，取消要先二次确认', async () => {
    const { onCancel } = renderModal();

    fireEvent.change(screen.getByLabelText('气体名称'), {
      target: { value: '氨' },
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));

    await waitFor(() => {
      // antd 的确认框会同时渲染 header 标题与正文标题
      expect(screen.getAllByText('放弃未保存的更改？').length).toBeGreaterThan(
        0,
      );
    });
    expect(onCancel).not.toHaveBeenCalled();

    // antd 静态 Modal.confirm 的弹层不挂在 RTL 容器里，可能残留多个，取最后一个
    const confirmButtons = screen.getAllByRole('button', {
      name: buttonName('放弃更改'),
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => {
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
  });
});
