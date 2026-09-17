/**
 * CSV 下载。带 BOM——不带的话 Excel 打开中文是乱码。
 * 看板的聚合导出和明细导出都用它，两份文件的编码行为必须一致。
 */
export function downloadCsv(filename: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
