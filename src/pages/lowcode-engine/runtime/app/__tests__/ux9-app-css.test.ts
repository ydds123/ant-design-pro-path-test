import { readFileSync } from 'node:fs';
import path from 'node:path';

function appCss(): string {
  return readFileSync(
    path.join(process.cwd(), 'src/pages/lowcode-engine/runtime/app/app.css'),
    'utf-8',
  );
}

describe('UX9 APP 样式约定', () => {
  it('页签触控高度至少 44px，页签栏可横向滚动并隐藏原生滚动条', () => {
    const css = appCss();
    expect(css).toMatch(/\.ant-tabs-tab\s*\{[^}]*min-height:\s*44px;/s);
    expect(css).toMatch(
      /\.ant-tabs-nav-wrap\s*\{[^}]*overflow-x:\s*auto;[^}]*scrollbar-width:\s*none;/s,
    );
    expect(css).toMatch(/\.lc-app-screen\s*\{[^}]*scrollbar-width:\s*none;/s);
    expect(css).toMatch(
      /\.lc-app-screen::-webkit-scrollbar\s*\{[^}]*display:\s*none;/s,
    );
  });

  it('筛选抽屉控件高度 44px、输入字号 16px、清空图标可点区域 44×44', () => {
    const css = appCss();
    expect(css).toMatch(
      /#lowcode-app-phone-screen \.ant-drawer \.ant-input,[\s\S]*?\.ant-select,[\s\S]*?min-height:\s*44px\s*!important;[\s\S]*?font-size:\s*16px;/,
    );
    expect(css).toMatch(
      /#lowcode-app-phone-screen \.ant-drawer \.ant-input-clear-icon\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s,
    );
    expect(css).toMatch(
      /#lowcode-app-phone-screen \.ant-drawer \.ant-select-clear,\s*#lowcode-app-phone-screen \.ant-drawer \.ant-picker-clear\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s,
    );
  });

  it('app.css 不再包含写死的十六进制或 rgb/rgba 颜色（全部走 token 变量）', () => {
    const css = appCss();
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
