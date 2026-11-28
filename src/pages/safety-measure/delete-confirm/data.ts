export const states = [
  '待删除确认',
  '读取失败',
  '删除失权',
  '删除失败',
  '处理中',
  '取消返回',
  '成功返回',
] as const;

export const deletionQuestion = (text: string) =>
  `确定删除「${text}」吗？删除只影响之后新建的票。`;
