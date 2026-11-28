import type { AuditSpec } from '../engine/types';

const spec: AuditSpec = {
  module: 'contractor-credit-evaluation',
  description: '承包商诚信评价记录字段一致性审查',
  targets: {
    table: ['src/pages/contractor/credit-evaluation/index.tsx'],
    form: ['src/pages/contractor/credit-evaluation/create.tsx'],
    detail: ['src/pages/contractor/credit-evaluation/detail.tsx'],
    types: ['src/pages/contractor/data.ts'],
  },
  sections: [
    {
      key: 'listFields',
      view: 'table',
      fields: [
        { name: 'evaluationDate', label: '评价日期' },
        { name: 'basisType', label: '依据类型' },
        { name: 'totalScore', label: '评价得分' },
        { name: 'inBlacklist', label: '黑名单状态' },
        { name: 'blacklistReason', label: '黑名单原因' },
      ],
    },
    {
      key: 'createFields',
      view: 'form',
      fields: [
        { name: 'content', label: '评价项目/内容' },
        { name: 'controlScore', label: '控制分值' },
        { name: 'deductScore', label: '扣分分值' },
        { name: 'deductReason', label: '扣分事项' },
      ],
    },
    {
      key: 'detailFields',
      view: 'detail',
      fields: [
        { name: 'contractorName', label: '单位名称' },
        { name: 'evaluationDate', label: '评价日期' },
        { name: 'basisType', label: '依据类型' },
        { name: 'totalScore', label: '本次得分' },
        { name: 'inBlacklist', label: '黑名单状态' },
        { name: 'blacklistReason', label: '黑名单原因' },
      ],
    },
  ],
  ignore: [
    'id',
    'contractorId',
    'contractorCode',
    'basisItemId',
    'evaluationId',
  ],
  derivedFields: ['basisContent'],
  virtualFields: ['content'],
  aliases: {
    content: ['basisContent'],
  },
  allowedCrossViewDifferences: [
    {
      fieldName: 'totalScore',
      labels: ['评价得分', '本次得分'],
    },
  ],
  typeInterfaces: ['CreditEvaluation', 'CreditEvaluationItem'],
  rules: [
    'missing-field',
    'label-mismatch',
    'cross-view-inconsistency',
    'type-defined-but-not-rendered',
  ],
};

export default spec;
