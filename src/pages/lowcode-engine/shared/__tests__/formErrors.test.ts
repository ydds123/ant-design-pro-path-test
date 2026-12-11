import {
  firstErrorFieldId,
  revealField,
  validationCountText,
} from '../formErrors';

describe('表单错误定位（R2-C R-16）', () => {
  it('按字段顺序取第一个校验失败的字段', () => {
    expect(firstErrorFieldId({})).toBeUndefined();
    expect(
      firstErrorFieldId({ 'fld-a': '', 'fld-b': '请输入巡检点名称' }),
    ).toBe('fld-b');
    expect(firstErrorFieldId({ 'fld-a': '超长', 'fld-b': '必填' })).toBe(
      'fld-a',
    );
  });

  it('错误数量提示文案带条数', () => {
    expect(validationCountText(1)).toContain('1');
    expect(validationCountText(3)).toContain('3');
    expect(validationCountText(3)).toContain('未通过校验');
  });

  it('把焦点移到指定字段的第一个可编辑控件', () => {
    const container = document.createElement('div');
    container.innerHTML = [
      '<div data-field-id="fld-b"><input id="input-b" /></div>',
      '<div data-field-id="fld-a"><input id="input-a" disabled />',
      '<textarea id="input-a2"></textarea></div>',
    ].join('');
    document.body.appendChild(container);
    try {
      expect(revealField(container, 'fld-a')).toBe(true);
      expect(document.activeElement?.id).toBe('input-a2');
      expect(revealField(container, 'fld-b')).toBe(true);
      expect(document.activeElement?.id).toBe('input-b');
    } finally {
      container.remove();
    }
  });

  it('字段不存在或容器缺失时返回 false，不抛异常', () => {
    const container = document.createElement('div');
    container.innerHTML = '<div data-field-id="fld-a"><input /></div>';
    expect(revealField(container, 'fld-missing')).toBe(false);
    expect(revealField(null, 'fld-a')).toBe(false);
  });
});
