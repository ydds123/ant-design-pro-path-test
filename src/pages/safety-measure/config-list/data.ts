export const states = [
  '配置列表',
  '选择排序票种',
  '调整顺序',
  '跨页勾选',
  '无编辑权限',
  '暂无配置',
  '无匹配',
  '加载中',
  '读取失败',
] as const;
export const queryTickets = [
  '作业任务',
  '动火作业',
  '高处作业',
  '临时用电作业',
  '受限空间作业',
  '盲板抽堵作业',
  '断路作业',
  '动土作业',
  '吊装作业',
];
export type ListState = (typeof states)[number];
export const blankFilter = { ticket: '', group: '' };
