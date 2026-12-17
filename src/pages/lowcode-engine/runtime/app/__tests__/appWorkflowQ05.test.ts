import type { DisplayCtx } from '../../../engine/rules/fieldDisplay';
import { createSeedState } from '../../../engine/seed';
import type { WorkflowDocRow } from '../../../engine/serviceContract';
import type { ConfigSnapshot } from '../../../engine/types';
import {
  APP_NODE_STATE_LABELS,
  appNodeModeLabel,
  buildAppWorkflowDocQuery,
  candidateSubtitle,
  EMPTY_APP_WORKFLOW_FILTERS,
  mergeCandidateRows,
  normalizeWorkflowTab,
  signatureKeyOf,
  surnameOf,
  workflowCardFields,
} from '../appWorkflow';

const seed = createSeedState();
const l4 = seed.ledgers.find((ledger) => ledger.code === 'LDG0004');
const l4Snapshot = l4?.versions[0]?.snapshot;
if (!l4 || !l4Snapshot) {
  throw new Error('种子数据缺少 LDG0004');
}
const record10028 = seed.records.find(
  (record) => record.ledgerId === l4.id && record.id === '10028',
);
if (!record10028) {
  throw new Error('种子数据缺少记录 10028');
}

const ROW: WorkflowDocRow = {
  ledgerId: 'L4',
  ledgerCode: 'LDG0004',
  ledgerName: '设备检修申请',
  recordId: '10028',
  instanceId: 'wfi-l4-01',
  taskId: 'wft-l4-01-dept',
  title: '3号装车泵',
  code: null,
  initiatorId: 'u-zhangsan',
  initiatorName: '张三',
  deptName: '信息部',
  currentNodeName: '部门负责人审批',
  status: { optionId: 'oi-wf-pending', label: '待审批', color: 'warning' },
  startedAt: '2026-12-15 09:25:00',
  updatedAt: '2026-12-15 09:25:00',
  ops: ['view', 'approve', 'progress'],
  pendingOperationKey: null,
};

function ctxOf(snapshot: ConfigSnapshot): DisplayCtx {
  return {
    users: seed.platform.users,
    depts: seed.platform.depts,
    currentVersion: 1,
    optionSources: seed.platform.optionSources,
    statusSourceId: snapshot.workflow.statusSourceId,
  };
}

describe('APP 任务列表参数与卡片字段（Q05）', () => {
  it('页签参数 ?tab= 缺省或非法时回落到我的待办，合法值原样返回', () => {
    expect(normalizeWorkflowTab(null)).toBe('todo');
    expect(normalizeWorkflowTab('unknown')).toBe('todo');
    for (const tab of ['draft', 'started', 'todo', 'done', 'all'] as const) {
      expect(normalizeWorkflowTab(tab)).toBe(tab);
    }
  });

  it('按页签与筛选条件构造终端为 app 的查询参数', () => {
    expect(
      buildAppWorkflowDocQuery({
        tab: 'done',
        page: 2,
        pageSize: 10,
        filters: EMPTY_APP_WORKFLOW_FILTERS,
      }),
    ).toEqual({
      tab: 'done',
      terminal: 'app',
      keyword: undefined,
      initiatorIds: undefined,
      nodeNames: undefined,
      statusOptionIds: undefined,
      page: 2,
      pageSize: 10,
    });

    const query = buildAppWorkflowDocQuery({
      tab: 'all',
      page: 1,
      pageSize: 10,
      filters: {
        keyword: '  检修 ',
        initiatorId: 'u-zhangsan',
        nodeName: '部门负责人审批',
        statusOptionIds: ['oi-wf-pending', 'oi-wf-processing'],
      },
    });
    expect(query.keyword).toBe('检修');
    expect(query.initiatorIds).toEqual(['u-zhangsan']);
    expect(query.nodeNames).toEqual(['部门负责人审批']);
    expect(query.statusOptionIds).toEqual([
      'oi-wf-pending',
      'oi-wf-processing',
    ]);
  });

  it('卡片字段取 APP 端列配置的前 4 列，排除主标题列和「状态」列（Q05-1）', () => {
    const fields = workflowCardFields({
      row: ROW,
      snapshot: l4Snapshot,
      record: record10028,
      ctx: ctxOf(l4Snapshot),
    });
    // FX8 调整种子 L4 的 APP 列：副标题依次为检修等级、计划日期、创建部门、创建人。
    expect(fields.map((field) => field.label)).toEqual([
      '检修等级',
      '计划日期',
      '创建部门',
      '创建人',
    ]);
    expect(fields[0].value).toBe('一般');
    expect(fields.some((field) => field.label === '检修设备')).toBe(false);
    expect(fields.some((field) => field.label === '状态')).toBe(false);
  });

  it('APP 列超过 4 个时只取前 4 列（已排除的标题列、状态列不占名额）', () => {
    const extra = l4Snapshot.list.columns[1];
    const snapshot: ConfigSnapshot = {
      ...l4Snapshot,
      list: {
        ...l4Snapshot.list,
        columns: [
          ...l4Snapshot.list.columns,
          { ...extra, ref: { kind: 'system', key: 'taskNodeName' } },
          { ...extra, ref: { kind: 'system', key: 'taskAssignee' } },
          { ...extra, ref: { kind: 'system', key: 'updateTime' } },
        ],
      },
    };
    const fields = workflowCardFields({
      row: ROW,
      snapshot,
      record: record10028,
      ctx: ctxOf(snapshot),
    });
    expect(fields).toHaveLength(4);
    expect(fields.map((field) => field.label)).not.toContain('状态');
    expect(fields.map((field) => field.label)).not.toContain('检修设备');
  });

  it('APP 端只有主标题列和状态列时回退默认 4 个字段', () => {
    const snapshot: ConfigSnapshot = {
      ...l4Snapshot,
      list: {
        ...l4Snapshot.list,
        columns: l4Snapshot.list.columns.map((column) => ({
          ...column,
          appStyle:
            column.ref.kind === 'system' && column.ref.key === 'status'
              ? 'subtitle'
              : column.appStyle === 'title'
                ? 'title'
                : 'hidden',
        })),
      },
    };
    const fields = workflowCardFields({
      row: ROW,
      snapshot,
      record: record10028,
      ctx: ctxOf(snapshot),
    });
    expect(fields.map((field) => field.label)).toEqual([
      '单据编号',
      '发起人',
      '所属部门',
      '更新时间',
    ]);
  });

  it('没有 APP 列（或没有台账配置）时回退为编号、发起人、部门、更新时间', () => {
    const hiddenSnapshot: ConfigSnapshot = {
      ...l4Snapshot,
      list: {
        ...l4Snapshot.list,
        columns: l4Snapshot.list.columns.map((column) => ({
          ...column,
          appStyle: 'hidden',
        })),
      },
    };
    for (const snapshot of [hiddenSnapshot, null]) {
      const fields = workflowCardFields({
        row: ROW,
        snapshot,
        record: null,
        ctx: null,
      });
      expect(fields.map((field) => field.label)).toEqual([
        '单据编号',
        '发起人',
        '所属部门',
        '更新时间',
      ]);
      expect(fields[1].value).toBe('张三');
      expect(fields[2].value).toBe('信息部');
    }
  });

  it('记录值缺失时仍按文档行回显可用的配置列值', () => {
    const fields = workflowCardFields({
      row: ROW,
      snapshot: l4Snapshot,
      record: null,
      ctx: null,
    });
    expect(fields.map((field) => field.label)).toEqual([
      '检修等级',
      '计划日期',
      '创建部门',
      '创建人',
    ]);
    expect(fields[0].value).toBe('—');
  });

  it('可参与审批人员按 userId 去重追加', () => {
    const first = mergeCandidateRows(
      [],
      [
        {
          userId: 'u-1',
          name: '张三',
          deptName: '信息部',
          postNames: ['部门负责人'],
        },
        {
          userId: 'u-2',
          name: '李四',
          deptName: '设备部',
          postNames: ['设备主管'],
        },
      ],
    );
    const next = mergeCandidateRows(first, [
      {
        userId: 'u-2',
        name: '李四',
        deptName: '设备部',
        postNames: ['设备主管'],
      },
      {
        userId: 'u-3',
        name: '王五',
        deptName: '动力部',
        postNames: ['班长'],
      },
    ]);
    expect(next.map((row) => row.userId)).toEqual(['u-1', 'u-2', 'u-3']);
  });

  it('审批进度文案：四态标签、审批方式、部门岗位与姓氏圆标', () => {
    expect(APP_NODE_STATE_LABELS).toEqual({
      done: '已完成',
      active: '办理中',
      pending: '待办理',
      skipped: '未经过',
    });
    expect(appNodeModeLabel('任意一人通过')).toBe('任意一人通过');
    expect(appNodeModeLabel('比例 60%')).toBe('按比例 60%');
    expect(appNodeModeLabel(null)).toBe('—');
    expect(candidateSubtitle('设备部', ['设备主管'])).toBe('设备部 · 设备主管');
    expect(candidateSubtitle('设备部', [])).toBe('设备部');
    expect(surnameOf('孙七')).toBe('孙');
    expect(surnameOf('')).toBe('?');
    expect(signatureKeyOf('u-1', 'data:image/png;base64,abc')).not.toBe(
      signatureKeyOf('u-2', 'data:image/png;base64,abc'),
    );
  });
});
