import { parseMarkdown, type TabConfig } from '../parser';
import mdRaw from './PRD.md';

const config: TabConfig = {
  title: 'AI视频报警规则',
  tabs: [
    {
      label: '概览',
      match: ['文档信息', '一句话定位', '用户与场景', '核心决策', '术语定义', '角色权限矩阵'],
    },
    {
      label: '功能需求（AI视频报警规则）',
      match: ['M1：', 'M2：', 'M3：', 'M4：', '查询条件', '异常情况处理'],
    },
    {
      label: '功能需求（报警中心）',
      match: ['M5：', 'M6：'],
    },
    {
      label: '自检清单',
      match: ['操作审计', '数据备份', '项目风险', '待决事项', '自检清单'],
    },
  ],
  anchors: {
    '查询条件': 'filter-bar',
    '列表字段': 'rule-table',
    '操作按钮': 'action-buttons',
    '业务规则': 'business-rules',
    '异常情况处理': 'exceptions',
    '编辑弹窗': 'edit-modal',
    '消息模板配置': 'template-modal',
    '预置数据': 'preset-events',
    '功能规则类型覆盖': 'rule-types',
    '核心字段': 'core-fields',
    '同步时机': 'sync-timing',
    'Alert 警告条': 'alert-interaction',
    '外部接口': 'api-design',
    '基础服务复用': 'service-reuse',
    '报警生命周期': 'alarm-lifecycle',
    '报警列表展示': 'alarm-list',
    '报警详情扩展': 'alarm-detail',
    '消息通知体系': 'alarm-notification',
    '字段映射': 'field-mapping',
    '图片附件': 'image-storage',
  },
};

const prd = parseMarkdown(mdRaw as unknown as string, config);

export default prd;
