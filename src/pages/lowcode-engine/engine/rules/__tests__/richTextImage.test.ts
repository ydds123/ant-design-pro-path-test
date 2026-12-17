import {
  isRichTextEmpty,
  sanitizeRichTextValue,
  sanitizeTipHtml,
} from '../richText';

const PNG = 'data:image/png;base64,AAA';
const JPEG = 'data:image/jpeg;base64,BBB';

describe('富文本字段值：支持文字和图片（PRD 3.3）', () => {
  it('1. 保留 png、jpeg 的 data URL 图片', () => {
    expect(sanitizeRichTextValue(`<p>巡检<img src="${PNG}"></p>`)).toBe(
      `<p>巡检<img src="${PNG}"></p>`,
    );
    expect(sanitizeRichTextValue(`<img src="${JPEG}">`)).toBe(
      `<img src="${JPEG}">`,
    );
  });

  it('1. 去掉 http:// 图片、javascript: 图片与不在允许前缀内的 data URL', () => {
    expect(sanitizeRichTextValue('<img src="http://a.example/b.png">')).toBe(
      '',
    );
    expect(
      sanitizeRichTextValue('<p>a<img src="javascript:alert(1)">b</p>'),
    ).toBe('<p>ab</p>');
    expect(sanitizeRichTextValue('<img src="data:image/gif;base64,AAA">')).toBe(
      '',
    );
  });

  it('1. img 只保留 src，其他属性全部去掉', () => {
    expect(
      sanitizeRichTextValue(
        `<img src="${PNG}" onerror="alert(1)" width="10" style="color:red">`,
      ),
    ).toBe(`<img src="${PNG}">`);
  });

  it('1. 文字标签与 sanitizeTipHtml 一致；sanitizeTipHtml 仍然去掉 img', () => {
    const html = `<p onclick="x"><b>b</b><img src="${PNG}"><script>c</script></p>`;
    expect(sanitizeTipHtml(html)).toBe('<p><b>b</b>c</p>');
    expect(sanitizeRichTextValue(html)).toBe(
      `<p><b>b</b><img src="${PNG}">c</p>`,
    );
  });

  it('2. 含 img 时 isRichTextEmpty 为 false', () => {
    expect(
      isRichTextEmpty('<p><img src="data:image/png;base64,AAA"></p>'),
    ).toBe(false);
    expect(isRichTextEmpty('<p>&nbsp;</p>')).toBe(true);
    expect(isRichTextEmpty('')).toBe(true);
  });

  it('2. 提示内容（R1-A）：含 png 图片时不算空，保留本地图片并去掉非 data URL 图片', () => {
    const tip = `<p>巡检说明</p><img src="${PNG}"><img src="https://a.example/b.png">`;
    const cleaned = sanitizeRichTextValue(tip);
    expect(cleaned).toBe(`<p>巡检说明</p><img src="${PNG}">`);
    expect(isRichTextEmpty(cleaned)).toBe(false);
  });
});
