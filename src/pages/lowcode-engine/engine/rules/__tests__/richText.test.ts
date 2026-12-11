import { isRichTextEmpty, sanitizeTipHtml } from '../richText';

describe('提示内容（富文本）清洗与判空（PRD 3.3）', () => {
  it('8. sanitizeTipHtml 去掉全部属性、非白名单标签与脚本标签，保留文字', () => {
    const cleaned = sanitizeTipHtml(
      '<p onclick="x">a<script>b</script><b style="c">d</b></p>',
    );
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('style');
    expect(cleaned.toLowerCase()).not.toContain('<script');
    expect(cleaned).toContain('a');
    expect(cleaned).toContain('d');
    expect(cleaned).toBe('<p>ab<b>d</b></p>');
  });

  it('8. sanitizeTipHtml 保留 p、br、b、strong、i、em、u、ol、ul、li、div、span', () => {
    const html =
      '<p><b>b</b><strong>s</strong><i>i</i><em>e</em><u>u</u></p>' +
      '<ol><li>1</li></ol><ul><li>2</li></ul><div><span>3</span></div><br>';
    expect(sanitizeTipHtml(html)).toBe(html);
  });

  it('8. isRichTextEmpty 把只有标签和 &nbsp; 的内容判为空', () => {
    expect(isRichTextEmpty('<p>&nbsp;</p>')).toBe(true);
    expect(isRichTextEmpty('<p><br></p>')).toBe(true);
    expect(isRichTextEmpty('')).toBe(true);
    expect(isRichTextEmpty('<p>巡检</p>')).toBe(false);
    expect(sanitizeTipHtml('   ')).toBe('');
  });
});
