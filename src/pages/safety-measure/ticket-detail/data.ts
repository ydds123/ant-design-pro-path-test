export const states = [
  '本票详情',
  '未签留白',
  '有效签字',
  '换版前在办票',
  '历史票',
  '任务票汇总',
  '读取失败',
  '模型无法识别',
  '无查看权限',
] as const;

// The legacy example carries its own columns and saved cells.
export const legacyRows = [
  {
    id: 'old-A',
    group: '现场准备',
    text: '清理作业区可燃物',
    applicability: '涉及',
    confirmed: '演示制定员甲',
    custom: '演示落实员乙',
    time: '2026-11-28T09:01:00',
  },
  {
    id: 'old-B',
    group: '应急准备',
    text: '准备灭火器（　）具',
    applicability: '',
    confirmed: '',
    custom: '',
    time: '',
  },
];
