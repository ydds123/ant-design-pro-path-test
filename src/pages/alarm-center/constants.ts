export const priorityColorMap: Record<string, string> = {
  '1': '#FF4D4F',
  '2': '#FAAD14',
  '3': '#1677FF',
};

export const priorityNameMap: Record<string, string> = {
  '1': '一级紧急报警',
  '2': '二级重要报警',
  '3': '三级一般报警',
};

export const confirmStatusMap: Record<string, string> = {
  '1': '待确认',
  '2': '已确认',
};

export const handleStatusMap: Record<string, string> = {
  '1': '待处理',
  '2': '已处理',
  '3': '已忽略',
};

export const cancelStatusMap: Record<string, string> = {
  '1': '未消警',
  '2': '已消警',
};

export const tabMap: Record<string, string> = {
  MY_PENDING: '我的待办',
  MY_COPY: '我的抄送',
  MY_COMPLETED: '我的已办',
  ALL_ALARMS: '全部报警',
};

/** 左侧字典树 */
export const treeData = [
  {
    dictLabel: '重大危险源',
    dictValue: 'major_hazard',
    children: [
      { dictLabel: '工艺限值报警', dictValue: 'process_limit', parentLabel: '重大危险源' },
      { dictLabel: '有毒可燃气体报警', dictValue: 'toxic_gas', parentLabel: '重大危险源' },
    ],
  },
  {
    dictLabel: '人员定位',
    dictValue: 'personnel',
    children: [
      { dictLabel: '人员聚集报警', dictValue: 'crowd', parentLabel: '人员定位' },
      { dictLabel: '人员违规报警', dictValue: 'violation', parentLabel: '人员定位' },
    ],
  },
  {
    dictLabel: '设备设施',
    dictValue: 'equipment',
    children: [
      { dictLabel: '气体泄露报警', dictValue: 'gas_leak', parentLabel: '设备设施' },
      { dictLabel: '温度报警', dictValue: 'temp', parentLabel: '设备设施' },
    ],
  },
  {
    dictLabel: 'AI视频报警',
    dictValue: 'video_ai',
    children: [
      { dictLabel: '区域入侵', dictValue: 'area_intrusion', parentLabel: 'AI视频报警' },
      { dictLabel: '越界侦测', dictValue: 'line_cross', parentLabel: 'AI视频报警' },
      { dictLabel: '烟火检测', dictValue: 'fire_smoke', parentLabel: 'AI视频报警' },
      { dictLabel: '移动侦测', dictValue: 'motion_detect', parentLabel: 'AI视频报警' },
      { dictLabel: '视频遮挡', dictValue: 'video_block', parentLabel: 'AI视频报警' },
      { dictLabel: '徘徊侦测', dictValue: 'loitering', parentLabel: 'AI视频报警' },
      { dictLabel: '人员聚集', dictValue: 'crowd_ai', parentLabel: 'AI视频报警' },
      { dictLabel: '倒地', dictValue: 'fall_down', parentLabel: 'AI视频报警' },
      { dictLabel: '场景变更', dictValue: 'scene_change', parentLabel: 'AI视频报警' },
      { dictLabel: '虚焦', dictValue: 'blur', parentLabel: 'AI视频报警' },
    ],
  },
];

export const priorityList = [
  { alarmPriority: '1', alarmPriorityDesc: '一级紧急报警', colorCode: '#FF4D4F' },
  { alarmPriority: '2', alarmPriorityDesc: '二级重要报警', colorCode: '#FAAD14' },
  { alarmPriority: '3', alarmPriorityDesc: '三级一般报警', colorCode: '#1677FF' },
];
