export const states = [
  '选择文件',
  '已选文件',
  '表头错误',
  '逐行错误',
  '处理中',
  '导入成功',
  '读取失败',
  '结果未知',
  '已保存回读失败',
] as const;

export const demoFilename = '二级动火措施.xlsx';
export const sampleCount = 2;

export const headers = {
  text: '*安全措施内容',
  content: '*安全措施内容-类型',
  ticket: '*作业票类型',
  firstSigner: '*角色名称',
  levels: '适用作业等级',
  group: '分组',
} as const;

export const messages = {
  read: '读取失败，请重新读取。',
  saved: '已保存，但页面刷新失败，请重新读取。',
  unknown: '暂时无法确认是否已保存，请重新读取核对。',
  header: (columns: string) => `文件未导入，请检查表头：${columns}。`,
  row: (line: number, field: string, reason: string) =>
    `文件未导入。第 ${line} 行「${field}」：${reason}。`,
};

export type SheetIssue = {
  sheet: string;
  line?: number;
  field: string;
  reason: string;
};

export const demoHeaderIssue: SheetIssue = {
  sheet: '措施配置',
  field: headers.levels,
  reason: '缺少列',
};

export const demoRowIssues: SheetIssue[] = [
  {
    sheet: '措施配置',
    line: 2,
    field: headers.levels,
    reason: '未填写适用作业等级',
  },
  {
    sheet: '措施配置',
    line: 3,
    field: headers.firstSigner,
    reason: '无法匹配有效角色',
  },
];
