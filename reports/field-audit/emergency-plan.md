# emergency-plan 字段审查报告

- 说明：应急预案字段一致性审查（对照页面设计 spec）
- 问题数：6

| Rule | Field | Expected | Actual | Source | Message |
| --- | --- | --- | --- | --- | --- |
| missing-field | planName | 预案名称 | - | table | listColumns 缺少字段 planName |
| missing-field | planType | 预案类别 | - | table | listColumns 缺少字段 planType |
| missing-field | planLevel | 预案等级 | - | table | listColumns 缺少字段 planLevel |
| missing-field | planReviewedState | 评估状态 | - | table | listColumns 缺少字段 planReviewedState |
| missing-field | reviseState | 修订状态 | - | table | listColumns 缺少字段 reviseState |
| missing-field | reviewedRecentlyDate | 最近评估日期 | - | table | listColumns 缺少字段 reviewedRecentlyDate |
