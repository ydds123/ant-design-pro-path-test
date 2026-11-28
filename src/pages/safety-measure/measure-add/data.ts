export const states = [
  '选择分组',
  '未配置模板',
  '无可见分组',
  '模板读取失败',
  '分组读取失败',
  '模板无效',
  '打开后锁定',
  '处理中',
  '结果未知',
  '已保存回读失败',
] as const;
export type AddState = (typeof states)[number];
export const onsiteGroup = '现场新增措施';
