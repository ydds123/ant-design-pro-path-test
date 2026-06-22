import type { PrdEntry, PrdTableData } from '../types';
import overviewIntro from './overview/01-background.html';
import scopeTitle from './overview/02-basic-info.html';
import termsTitle from './overview/08-terms.html';
import functionsIntro from './functions.html';
import selfcheckTitle from './selfcheck.html';

// ── 概览 Tab 表格 ──

const scopeTable: PrdTableData = {
  columns: [
    { title: '范围', dataIndex: 'scope', width: '160px' },
    { title: '说明', dataIndex: 'desc' },
  ],
  rows: [
    { scope: '本期包含', desc: '规则列表查看（按模块分组）、是否响应开关、风险等级下拉选择、批量保存配置、按模块/面向对象/是否响应筛选' },
    { scope: '本期不包含', desc: '新增/删除自定义数据项；规则生效时间窗口（定时启用/停用）；配置导入/导出；配置版本回滚；移动端配置操作' },
  ],
};

const roleTable: PrdTableData = {
  columns: [
    { title: '角色', dataIndex: 'role', width: '140px' },
    { title: '职责', dataIndex: 'duty' },
    { title: '使用频率', dataIndex: 'frequency', width: '160px' },
  ],
  rows: [
    { role: '安全管理员', duty: '配置各模块数据项的风险响应规则，维护配置数据', frequency: '低频（仅配置变更时）' },
    { role: '大屏查看人员', duty: '在大屏上查看风险态势和实体标签颜色', frequency: '高频（日常监控）' },
  ],
};

const scenarioTable: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '角色', dataIndex: 'role', width: '100px' },
    { title: '操作步骤', dataIndex: 'action' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '1', role: '安全管理员', action: '登录 Web 端 → 点击侧边栏「风险响应配置」', expected: '进入配置页面，展示全部内置数据项规则列表，按模块分组' },
    { step: '2', role: '安全管理员', action: '在筛选栏选择模块「双重预防机制」→ 点击查询', expected: '列表仅展示「双重预防机制」模块下的数据项' },
    { step: '3', role: '安全管理员', action: '找到「一般隐患整改逾期」→ 打开「是否响应」开关 → 选择风险等级「一般风险」', expected: '该行规则更新为「响应 + 一般风险」' },
    { step: '4', role: '安全管理员', action: '继续配置多条规则 → 点击「保存配置」', expected: 'Toast 提示「保存成功」，大屏立即按新规则展示' },
    { step: '5', role: '大屏查看人员', action: '打开大屏查看风险态势', expected: '已配置响应的数据项按对应颜色展示，未配置响应的数据项无风险标记' },
  ],
};

const termsTable: PrdTableData = {
  columns: [
    { title: '术语', dataIndex: 'term', width: '120px' },
    { title: '定义', dataIndex: 'definition' },
  ],
  rows: [
    { term: '模块', definition: '大屏数据来源的业务系统分类，如「双重预防机制」「特殊作业」「人员定位」' },
    { term: '数据项', definition: '模块下的具体监控指标，如「一般隐患整改逾期」「人员脱岗/不在场」' },
    { term: '面向对象', definition: '规则适用的目标类型：面向区域 or 面向人员' },
    { term: '是否响应', definition: '开关，开启后大屏对该数据项展示风险标记；关闭后不展示' },
    { term: '风险等级', definition: '一般风险 / 较大风险 / 重大风险，映射大屏上的标签颜色' },
    { term: '大屏实体', definition: '大屏展示的应急资源、风险点等可视化对象' },
  ],
};

// ── 功能需求 Tab 表格 ──

const filterFields: PrdTableData = {
  columns: [
    { title: '字段名称', dataIndex: 'name', width: '100px' },
    { title: '默认值', dataIndex: 'defaultValue', width: '80px' },
    { title: '字段类型', dataIndex: 'type', width: '100px' },
    { title: '备注', dataIndex: 'note' },
  ],
  rows: [
    { name: '数据项', defaultValue: '—', type: '文本', note: '支持模糊搜索' },
    { name: '模块', defaultValue: '全部', type: '下拉单选', note: '数据来源：内置模块列表' },
    { name: '面向对象', defaultValue: '全部', type: '下拉单选', note: '选项：全部 / 面向区域 / 面向人员' },
    { name: '是否响应', defaultValue: '全部', type: '下拉单选', note: '选项：全部 / 是 / 否' },
  ],
};

const listFields: PrdTableData = {
  columns: [
    { title: '字段名称', dataIndex: 'name', width: '100px' },
    { title: '字段类型', dataIndex: 'type', width: '120px' },
    { title: '备注', dataIndex: 'note' },
  ],
  rows: [
    { name: '模块', type: '文本', note: '只读，内置数据' },
    { name: '数据项', type: '文本', note: '只读，内置数据' },
    { name: '面向对象', type: '文本', note: '只读，内置数据' },
    { name: '是否响应', type: '开关 (Switch)', note: '可编辑，开启后显示风险等级选择器' },
    { name: '风险等级', type: '下拉单选', note: '是否响应开启后可选；选项：一般风险 / 较大风险 / 重大风险' },
  ],
};

const buttonsTable: PrdTableData = {
  columns: [
    { title: '按钮名称', dataIndex: 'name', width: '90px' },
    { title: '操作说明', dataIndex: 'action' },
    { title: '触发条件', dataIndex: 'condition', width: '180px' },
    { title: '权限', dataIndex: 'permission', width: '100px' },
  ],
  rows: [
    { name: '重置', action: '清空所有筛选条件，恢复默认', condition: '始终可用', permission: '安全管理员' },
    { name: '查询', action: '按当前筛选条件刷新列表', condition: '始终可用', permission: '安全管理员' },
    { name: '保存配置', action: '将当前页面所有规则变更持久化', condition: '存在未保存的变更时高亮提示', permission: '安全管理员' },
  ],
};

const businessRules: PrdTableData = {
  columns: [
    { title: '编号', dataIndex: 'id', width: '50px' },
    { title: '规则类型', dataIndex: 'type', width: '80px' },
    { title: '规则描述', dataIndex: 'desc' },
  ],
  rows: [
    { id: 'R1', type: '约束', desc: '同一数据项的「是否响应」和「风险等级」为关联字段：关闭开关时风险等级置灰不可选，保存时以空值存储' },
    { id: 'R2', type: '触发条件', desc: '保存配置后大屏实时刷新，已配置响应的实体按风险等级展示对应标签颜色' },
    { id: 'R3', type: '事实', desc: '模块和数据项为系统内置，不支持前端新增或删除' },
    { id: 'R4', type: '约束', desc: '风险等级仅在选择「是否响应 = 是」时可配置' },
    { id: 'R5', type: '计算', desc: '大屏标签颜色映射：一般风险 → 黄色(#FAAD14)，较大风险 → 橙色(#FA8C16)，重大风险 → 红色(#F5222D)' },
  ],
};

const exceptions: PrdTableData = {
  columns: [
    { title: '异常类型', dataIndex: 'type', width: '90px' },
    { title: '异常场景', dataIndex: 'scenario' },
    { title: '处理方案', dataIndex: 'solution' },
  ],
  rows: [
    { type: '保存失败', scenario: '网络中断导致保存请求失败', solution: 'Toast 提示「保存失败，请检查网络后重试」，未保存的变更保留在页面上' },
    { type: '并发冲突', scenario: '两个管理员同时修改同一条规则并保存', solution: '后保存者按最后一次保存为准覆盖（无乐观锁）' },
    { type: '数据异常', scenario: '风险等级下拉数据为空', solution: '前端兜底展示「一般风险 / 较大风险 / 重大风险」三个选项' },
    { type: '误操作', scenario: '误操作修改了多条规则但未保存就离开', solution: '页面关闭/跳转前检测未保存变更，弹窗提醒「有未保存的配置，确定离开吗？」' },
  ],
};

// ── 自检清单 Tab 表格 ──

const checklistConfig: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '1', priority: 'P0', item: '页面加载', expected: '进入页面后展示全部内置数据项规则，按模块分组展示' },
    { step: '2', priority: 'P0', item: '筛选功能', expected: '按模块/面向对象/是否响应筛选后，列表正确过滤；重置后恢复全部' },
    { step: '3', priority: 'P0', item: '数据项搜索', expected: '输入关键字后正确模糊匹配数据项名称' },
  ],
};

const checklistEdit: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '4', priority: 'P0', item: '是否响应开关', expected: '开启/关闭开关响应正常，关闭后风险等级选择器置灰' },
    { step: '5', priority: 'P0', item: '风险等级选择', expected: '开启响应后可选风险等级，下拉展示三个选项' },
    { step: '6', priority: 'P0', item: '保存配置', expected: '点击保存后 Toast 提示「保存成功」，刷新页面后配置不丢失' },
    { step: '7', priority: 'P1', item: '未保存提醒', expected: '有未保存变更时离开页面，弹窗提醒确认' },
  ],
};

const checklistException: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '8', priority: 'P1', item: '网络异常', expected: '保存时断网，Toast 提示「保存失败，请检查网络后重试」' },
    { step: '9', priority: 'P2', item: '空数据', expected: '初次进入页面（无历史配置）时，所有开关默认关闭，风险等级为空' },
    { step: '10', priority: 'P2', item: '权限控制', expected: '非安全管理员角色看不到「保存配置」按钮' },
  ],
};

const selftestSection = (title: string) => ({ type: 'html' as const, html: `<h3>${title}</h3>` });

// ═══════════════════════════════════════
// PRD Entry
// ═══════════════════════════════════════

const prd: PrdEntry = {
  title: '风险响应配置',
  tabs: [
    {
      label: '概览',
      sections: [
        { type: 'html', html: overviewIntro },
        { type: 'table', table: scopeTable },
        { type: 'html', html: '<h2>3、用户角色</h2>' },
        { type: 'table', table: roleTable },
        { type: 'html', html: '<h2>4、核心场景（正常路径）</h2>' },
        { type: 'table', table: scenarioTable },
        { type: 'html', html: termsTitle },
        { type: 'table', table: termsTable },
      ],
    },
    {
      label: '功能需求',
      sections: [
        { type: 'html', html: functionsIntro },
        { type: 'html', html: '<h3>10.2 查询条件</h3>' },
        { type: 'table', table: filterFields },
        { type: 'html', html: '<h3>10.3 列表字段</h3>' },
        { type: 'table', table: listFields },
        { type: 'html', html: '<h3>10.4 操作按钮</h3>' },
        { type: 'table', table: buttonsTable },
        { type: 'html', html: '<h3>10.5 业务规则</h3>' },
        { type: 'table', table: businessRules },
        { type: 'html', html: '<h3>10.6 异常情况处理</h3>' },
        { type: 'table', table: exceptions },
      ],
    },
    {
      label: '自检清单',
      sections: [
        { type: 'html', html: selfcheckTitle },
        selftestSection('配置列表'),
        { type: 'table', table: checklistConfig },
        selftestSection('规则编辑'),
        { type: 'table', table: checklistEdit },
        selftestSection('异常与边界'),
        { type: 'table', table: checklistException },
      ],
    },
  ],
};

export default prd;
