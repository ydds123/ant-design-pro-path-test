// 说明：@utoo/pack 1.4.2-alpha.0 与 @tailwindcss/postcss v4 不兼容。
// 一旦在 postcss 配置中启用 @tailwindcss/postcss，Umi dev（utoopack）编译任意 CSS
// 都会报 `TypeError: Cannot read properties of undefined (reading 'map')`，
// 并导致 dev server 在启动后约 10 秒退出（端口 8000 先短暂可访问，随后连接被拒绝）。
// 当前处理：暂不启用 Tailwind，Welcome 页用到的工具类已改写为本地 CSS（src/pages/Welcome.css）。
// 恢复方式：升级 @utoo/pack / Umi 到已修复的版本后，再把插件加回来并恢复 src/global.tsx 的 tailwind.css 导入。
module.exports = {
  plugins: {},
};
