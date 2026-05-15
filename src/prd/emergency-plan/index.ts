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
    { scope: '本期包含', desc: '预案列表查看（按类型/级别筛选）；预案新增/编辑（富文本编辑器）；预案提交审批（二级审批流程）；预案发布/撤销；预案版本历史查看' },
    { scope: '本期不包含', desc: '预案演练管理模块；预案与应急资源的自动匹配调度；移动端预案编辑；预案模板市场/模板导入导出；预案之间的关联引用' },
  ],
};

const roleTable: PrdTableData = {
  columns: [
    { title: '角色', dataIndex: 'role', width: '140px' },
    { title: '职责', dataIndex: 'duty' },
    { title: '使用频率', dataIndex: 'frequency', width: '160px' },
  ],
  rows: [
    { role: '应急管理人员', duty: '编制和修订应急预案，提交审批，查看版本历史', frequency: '中频' },
    { role: '部门负责人', duty: '一级审批：审核预案内容的完整性和可行性', frequency: '低频' },
    { role: '分管领导', duty: '二级审批：批准预案正式发布', frequency: '低频' },
    { role: '一线响应人员', duty: '查看已发布预案内容，按预案执行响应', frequency: '中频' },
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
    { step: '1', role: '应急管理人员', action: '登录 Web 端 → 点击「应急预案」→ 点击「新增预案」', expected: '弹出预案编辑弹窗，含标题、类型、级别、正文（富文本编辑器）' },
    { step: '2', role: '应急管理人员', action: '填写预案信息 → 上传附件（如有）→ 点击「提交审批」', expected: '预案状态变更为「审核中」，推送审批通知给部门负责人' },
    { step: '3', role: '部门负责人', action: '在待办中打开预案 → 审核内容 → 填写审核意见 → 点击「通过」', expected: '预案流转至分管领导，状态为「复审中」' },
    { step: '4', role: '分管领导', action: '在待办中打开预案 → 审核 → 点击「批准发布」', expected: '预案状态变更为「已生效」，一线人员可查看' },
    { step: '5', role: '一线响应人员', action: '打开大屏或 Web 端 → 查看已发布预案列表 → 点击预案名称', expected: '查看预案完整内容（正文 + 附件）' },
  ],
};

const termsTable: PrdTableData = {
  columns: [
    { title: '术语', dataIndex: 'term', width: '120px' },
    { title: '定义', dataIndex: 'definition' },
  ],
  rows: [
    { term: '预案', definition: '针对可能发生的突发事件预先制定的行动方案，包含响应流程、资源调度、人员分工' },
    { term: '预案类型', definition: '自然灾害 / 事故灾难 / 公共卫生 / 社会安全 四类' },
    { term: '预案级别', definition: '国家级 / 省级 / 市级 / 县级 / 企业级 五级' },
    { term: '预案状态', definition: '草稿 → 审核中 → 复审中 → 已生效 → 已撤销' },
    { term: '富文本编辑器', definition: '预案正文编辑工具，支持格式化文本、表格、图片插入' },
    { term: '修订', definition: '对已生效预案发起修改流程，修订期间原版本继续生效' },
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
    { name: '预案名称', defaultValue: '—', type: '文本', note: '支持模糊搜索' },
    { name: '预案类型', defaultValue: '全部', type: '下拉单选', note: '自然灾害 / 事故灾难 / 公共卫生 / 社会安全' },
    { name: '预案级别', defaultValue: '全部', type: '下拉单选', note: '国家级 / 省级 / 市级 / 县级 / 企业级' },
    { name: '预案状态', defaultValue: '全部', type: '下拉多选', note: '草稿 / 审核中 / 复审中 / 已生效 / 已撤销' },
  ],
};

const listFields: PrdTableData = {
  columns: [
    { title: '字段名称', dataIndex: 'name', width: '100px' },
    { title: '字段类型', dataIndex: 'type', width: '100px' },
    { title: '备注', dataIndex: 'note' },
  ],
  rows: [
    { name: '预案名称', type: '文本', note: '点击可查看详情' },
    { name: '预案编号', type: '文本', note: '系统自动生成，格式 YA-[年份]-[序号]' },
    { name: '预案类型', type: '标签', note: '自然灾害 / 事故灾难 / 公共卫生 / 社会安全' },
    { name: '预案级别', type: '标签', note: '五级' },
    { name: '编制人', type: '文本', note: '创建预案的用户' },
    { name: '生效日期', type: '日期', note: '批准发布后自动填入' },
    { name: '状态', type: '标签', note: '草稿=灰 / 审核中=蓝 / 复审中=橙 / 已生效=绿 / 已撤销=红' },
  ],
};

const buttonsTable: PrdTableData = {
  columns: [
    { title: '按钮名称', dataIndex: 'name', width: '90px' },
    { title: '操作说明', dataIndex: 'action' },
    { title: '触发条件', dataIndex: 'condition', width: '260px' },
    { title: '权限', dataIndex: 'permission', width: '130px' },
  ],
  rows: [
    { name: '新增预案', action: '打开预案编辑弹窗', condition: '始终可用', permission: '应急管理人员' },
    { name: '提交审批', action: '将草稿状态预案提交审核', condition: '预案状态=草稿', permission: '应急管理人员' },
    { name: '审核通过', action: '批准当前审批节点', condition: '预案状态=审核中/复审中 且 当前用户为审批人', permission: '部门负责人/分管领导' },
    { name: '驳回', action: '退回预案给编制人修改', condition: '预案状态=审核中/复审中 且 当前用户为审批人', permission: '部门负责人/分管领导' },
    { name: '发布', action: '预案正式生效', condition: '预案状态=复审通过', permission: '分管领导' },
    { name: '撤销', action: '停用已生效预案', condition: '预案状态=已生效', permission: '分管领导' },
    { name: '修订', action: '发起新版本修订流程', condition: '预案状态=已生效', permission: '应急管理人员' },
  ],
};

const businessRules: PrdTableData = {
  columns: [
    { title: '编号', dataIndex: 'id', width: '50px' },
    { title: '规则类型', dataIndex: 'type', width: '80px' },
    { title: '规则描述', dataIndex: 'desc' },
  ],
  rows: [
    { id: 'R1', type: '约束', desc: '预案编号唯一，格式 YA-[年份]-[序号]，系统自动生成不可编辑' },
    { id: 'R2', type: '触发条件', desc: '预案审批通过后状态变更为「已生效」，同步通知编制人和关联部门' },
    { id: 'R3', type: '约束', desc: '已生效预案不可直接修改正文，需发起「修订」流程，修订期间原版本继续生效' },
    { id: 'R4', type: '事实', desc: '预案版本历史完整保留，每次修订生成新版本号（v1.0 → v1.1 → v2.0），重大变更升级主版本号' },
    { id: 'R5', type: '约束', desc: '驳回操作必须填写驳回理由，不少于 10 个字符' },
  ],
};

const exceptions: PrdTableData = {
  columns: [
    { title: '异常类型', dataIndex: 'type', width: '90px' },
    { title: '异常场景', dataIndex: 'scenario' },
    { title: '处理方案', dataIndex: 'solution' },
  ],
  rows: [
    { type: '审批超时', scenario: '审批人超过 48 小时未处理', solution: '系统自动提醒审批人 → 72 小时后升级提醒至上级领导' },
    { type: '并发编辑', scenario: '两人同时编辑同一预案', solution: '后保存者提示「预案已被他人修改，请刷新后重试」' },
    { type: '审批人不存在', scenario: '部门负责人岗位空缺', solution: '提示「审批人不存在，请联系系统管理员配置」，阻止提交' },
    { type: '误操作', scenario: '误撤销已生效预案', solution: '撤销操作需二次确认弹窗，撤销后预案可被重新发布' },
  ],
};

// ── 自检清单 Tab 表格 ──

const checklistPlan: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '1', priority: 'P0', item: '预案列表加载', expected: '进入页面后正确展示预案列表，支持按类型/级别/状态筛选' },
    { step: '2', priority: 'P0', item: '新增预案', expected: '点击新增 → 填写信息 → 保存草稿，列表中出现新预案，状态为「草稿」' },
    { step: '3', priority: 'P0', item: '预案编辑', expected: '草稿状态预案可编辑所有字段（含富文本正文），保存后内容更新' },
  ],
};

const checklistApproval: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '4', priority: 'P0', item: '提交审批', expected: '草稿提交后状态变更为「审核中」，部门负责人收到审批通知' },
    { step: '5', priority: 'P0', item: '一级审批', expected: '部门负责人审核通过后状态流转至「复审中」' },
    { step: '6', priority: 'P0', item: '二级审批', expected: '分管领导批准后预案发布，状态变更为「已生效」' },
    { step: '7', priority: 'P1', item: '驳回流转', expected: '审批人驳回时填写理由，预案退回至编制人，状态变更为「草稿」' },
  ],
};

const checklistVersion: PrdTableData = {
  columns: [
    { title: '#', dataIndex: 'step', width: '40px' },
    { title: '优先级', dataIndex: 'priority', width: '60px' },
    { title: '验收项', dataIndex: 'item' },
    { title: '预期结果', dataIndex: 'expected' },
  ],
  rows: [
    { step: '8', priority: 'P1', item: '版本历史', expected: '已生效预案发起修订后生成新版本，历史版本可追溯' },
    { step: '9', priority: 'P1', item: '撤销预案', expected: '已生效预案撤销后状态变更为「已撤销」，需二次确认' },
    { step: '10', priority: 'P2', item: '审批超时', expected: '审批超时 48h 后系统自动提醒，72h 后升级提醒' },
  ],
};

// ═══════════════════════════════════════
// PRD Entry
// ═══════════════════════════════════════

const prd: PrdEntry = {
  title: '应急预案',
  containers: [
    {
      anchorId: 'list-area',
      label: '列表区域',
      sections: [
        { type: 'html', html: functionsIntro },
        { type: 'html', html: '<h3>10.2 查询条件</h3>' },
        { type: 'table', table: filterFields, anchor: 'filter-bar' },
        { type: 'html', html: '<h3>10.3 列表字段</h3>' },
        { type: 'table', table: listFields, anchor: 'plan-table' },
        { type: 'html', html: '<h3>10.4 操作按钮</h3>' },
        { type: 'table', table: buttonsTable, anchor: 'action-buttons' },
        { type: 'html', html: '<h3>10.5 业务规则</h3>' },
        { type: 'table', table: businessRules, anchor: 'business-rules' },
        { type: 'html', html: '<h3>10.6 异常情况处理</h3>' },
        { type: 'table', table: exceptions, anchor: 'exceptions' },
      ],
    },
    {
      anchorId: 'modal-form',
      label: '浮层表单',
      sections: [],
    },
    {
      anchorId: 'overview',
      label: '概览',
      sections: [
        { type: 'html', html: overviewIntro },
        { type: 'html', html: scopeTitle },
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
      anchorId: 'checklist',
      label: '自检清单',
      sections: [
        { type: 'html', html: selfcheckTitle },
        { type: 'html', html: '<h3>预案管理</h3>' },
        { type: 'table', table: checklistPlan },
        { type: 'html', html: '<h3>审批流程</h3>' },
        { type: 'table', table: checklistApproval },
        { type: 'html', html: '<h3>版本与异常</h3>' },
        { type: 'table', table: checklistVersion },
      ],
    },
  ],
  tabs: [
    {
      label: '概览',
      sections: [
        { type: 'html', html: overviewIntro },
        { type: 'html', html: scopeTitle },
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
        { type: 'table', table: filterFields, anchor: 'filter-bar' },
        { type: 'html', html: '<h3>10.3 列表字段</h3>' },
        { type: 'table', table: listFields, anchor: 'plan-table' },
        { type: 'html', html: '<h3>10.4 操作按钮</h3>' },
        { type: 'table', table: buttonsTable, anchor: 'action-buttons' },
        { type: 'html', html: '<h3>10.5 业务规则</h3>' },
        { type: 'table', table: businessRules, anchor: 'business-rules' },
        { type: 'html', html: '<h3>10.6 异常情况处理</h3>' },
        { type: 'table', table: exceptions, anchor: 'exceptions' },
      ],
    },
    {
      label: '自检清单',
      sections: [
        { type: 'html', html: selfcheckTitle },
        { type: 'html', html: '<h3>预案管理</h3>' },
        { type: 'table', table: checklistPlan },
        { type: 'html', html: '<h3>审批流程</h3>' },
        { type: 'table', table: checklistApproval },
        { type: 'html', html: '<h3>版本与异常</h3>' },
        { type: 'table', table: checklistVersion },
      ],
    },
  ],
};

export default prd;
