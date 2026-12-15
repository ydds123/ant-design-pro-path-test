import { createSeedState } from '../../../engine/seed';
import type { TodoItem } from '../../../engine/serviceContract';
import type { LedgerOpKey, User } from '../../../engine/types';
import {
  appCardRecordOps,
  appDetailOps,
  buildAppFilterEntries,
  isStatusColumnRef,
  todoCardView,
} from '../appWorkflow';

const ALL_OPS: LedgerOpKey[] = [
  'add',
  'batchEdit',
  'view',
  'edit',
  'delete',
  'submit',
  'approve',
  'approvalRecord',
];

const seed = createSeedState();
const l4 = seed.ledgers.find((ledger) => ledger.code === 'LDG0004');
const l4Snapshot = l4?.versions[0]?.snapshot;
if (!l4 || !l4Snapshot) {
  throw new Error('种子数据缺少 LDG0004');
}

describe('APP 审批规则（P06）', () => {
  it('筛选抽屉按列表配置组装字段条件，包含状态、节点名称、办理人三个系统字段', () => {
    const entries = buildAppFilterEntries(l4Snapshot);
    const byKey = new Map(entries.map((entry) => [entry.key, entry.spec]));
    expect(entries.map((entry) => entry.key)).toEqual([
      'sys:status',
      'sys:taskNodeName',
      'sys:taskAssignee',
    ]);
    expect(byKey.get('sys:status')?.kind).toBe('enum');
    expect(byKey.get('sys:taskNodeName')?.kind).toBe('containsText');
    expect(byKey.get('sys:taskAssignee')?.kind).toBe('user');
    expect(byKey.get('sys:status')?.label).toBe('状态');
    expect(byKey.get('sys:taskAssignee')?.label).toBe('当前任务节点办理人');
  });

  it('详情底部操作栏按状态与权限显示提交、审批、审批记录、撤回', () => {
    // 草稿/已退回/已撤回/否→是：可提交 + 审批记录
    for (const status of [null, 'draft', 'back', 'cancel'] as const) {
      expect(
        appDetailOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
          isInitiator: true,
        }),
      ).toEqual(['submit', 'approvalRecord']);
    }
    // 审批中且当前用户是办理人：审批 + 审批记录，无编辑删除
    expect(
      appDetailOps({
        involveApproval: true,
        status: 'waiting',
        allowedOps: ALL_OPS,
        hasTodo: true,
        isAssignee: true,
      }),
    ).toEqual(['approve', 'approvalRecord']);
    // 审批中发起人可撤回
    expect(
      appDetailOps({
        involveApproval: true,
        status: 'waiting',
        allowedOps: ALL_OPS,
        isInitiator: true,
      }),
    ).toEqual(['approvalRecord', 'withdraw']);
    // 已通过/已终止只读
    for (const status of ['finish', 'termination'] as const) {
      expect(
        appDetailOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
          isInitiator: true,
          hasTodo: true,
        }),
      ).toEqual(['approvalRecord']);
    }
    // 不涉及审批时没有流程操作
    expect(
      appDetailOps({
        involveApproval: false,
        status: null,
        allowedOps: ALL_OPS,
        isInitiator: true,
      }),
    ).toEqual([]);
  });

  it('审批中、已办结的卡片不显示编辑与删除入口', () => {
    for (const status of ['waiting', 'finish', 'termination'] as const) {
      expect(
        appCardRecordOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
        }),
      ).toEqual({ edit: false, delete: false });
    }
    for (const status of [null, 'draft', 'back', 'cancel'] as const) {
      expect(
        appCardRecordOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
        }),
      ).toEqual({ edit: true, delete: true });
    }
    expect(
      appCardRecordOps({
        involveApproval: true,
        status: 'draft',
        allowedOps: ALL_OPS,
        configuredRowOps: ['view', 'edit'],
      }),
    ).toEqual({ edit: true, delete: false });
  });

  it('待办卡片展示台账名、记录摘要、当前节点、发起人、提交时间', () => {
    const users: User[] = [
      {
        id: 'u-zhangsan',
        name: '张三',
        deptId: 'd-it',
        roleIds: ['r-config'],
        enabled: true,
      },
    ];
    const item: TodoItem = {
      task: {
        id: 't-1',
        instanceId: 'i-1',
        nodeId: 'n-1',
        nodeName: '部门负责人审批',
        status: 'pending',
        assigneeIds: ['u-sunqi'],
        mode: 'any',
        ratio: null,
        approvedByIds: [],
        createdAt: '2026-12-15 09:10:00',
        completedAt: null,
      },
      instance: {
        id: 'i-1',
        ledgerId: 'L4',
        recordId: '10027',
        definitionVersion: 1,
        status: 'running',
        currentNodeId: 'n-1',
        startedBy: 'u-zhangsan',
        startedAt: '2026-12-15 09:10:05',
        endedAt: null,
        selectedAssignees: {},
      },
      ledgerId: 'L4',
      ledgerName: '设备检修申请',
      ledgerCode: 'LDG0004',
      recordId: '10027',
      recordLabel: '2号空压机',
    };
    expect(todoCardView(item, users)).toEqual({
      ledgerName: '设备检修申请',
      recordLabel: '2号空压机',
      nodeName: '部门负责人审批',
      initiatorName: '张三',
      submittedAt: '2026-12-15 09:10',
    });
    // 找不到发起人时显示「—」
    expect(todoCardView(item, []).initiatorName).toBe('—');
  });

  it('仅状态系统字段使用 StatusTag 渲染', () => {
    expect(isStatusColumnRef({ kind: 'system', key: 'status' })).toBe(true);
    expect(isStatusColumnRef({ kind: 'system', key: 'taskNodeName' })).toBe(
      false,
    );
    expect(isStatusColumnRef({ kind: 'field', fieldId: 'f-1' })).toBe(false);
  });
});
