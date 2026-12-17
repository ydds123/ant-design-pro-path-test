import type { LedgerOpKey } from '../../../engine/types';
import {
  batchSelectBlockReason,
  isEditBlockedStatus,
  isSubmittableStatus,
  visibleRecordOps,
} from '../operations';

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

const APPROVAL_ONLY_OPS: LedgerOpKey[] = ['view', 'approvalRecord'];

describe('记录操作按钮可见性（状态 × 权限 × 是否办理人）', () => {
  it('不涉及审批的台账只按按钮权限显示查看/编辑/删除', () => {
    expect(
      visibleRecordOps({
        involveApproval: false,
        status: null,
        allowedOps: ALL_OPS,
      }),
    ).toEqual(['view', 'edit', 'delete']);
  });

  it('启用审批后 null（否→是）、草稿、已退回、已撤回可提交、编辑、删除', () => {
    for (const status of [null, 'draft', 'back', 'cancel'] as const) {
      expect(
        visibleRecordOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
        }),
      ).toEqual(['view', 'submit', 'approvalRecord', 'edit', 'delete']);
    }
  });

  it('审批中发起人可撤回，但没有编辑、删除', () => {
    expect(
      visibleRecordOps({
        involveApproval: true,
        status: 'waiting',
        allowedOps: ALL_OPS,
        isInitiator: true,
        hasTodo: false,
      }),
    ).toEqual(['view', 'approvalRecord', 'withdraw']);
  });

  it('审批中当前办理人有待办且授权审批时显示「审批」，无编辑、删除', () => {
    expect(
      visibleRecordOps({
        involveApproval: true,
        status: 'waiting',
        allowedOps: ALL_OPS,
        isInitiator: false,
        hasTodo: true,
        isAssignee: true,
      }),
    ).toEqual(['view', 'approve', 'approvalRecord']);
  });

  it('有审批中待办但未授权「审批」按钮时不显示「审批」', () => {
    const ops = visibleRecordOps({
      involveApproval: true,
      status: 'waiting',
      allowedOps: ['view', 'approvalRecord'],
      hasTodo: true,
      isAssignee: true,
    });
    expect(ops).not.toContain('approve');
  });

  it('已通过、已终止记录只读：不显示提交、编辑、删除、撤回', () => {
    for (const status of ['finish', 'termination'] as const) {
      expect(
        visibleRecordOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
          isInitiator: true,
          hasTodo: true,
        }),
      ).toEqual(['view', 'approvalRecord']);
    }
  });

  it('「审批记录」按 approvalRecord 按钮权限判断（FX5 服务口径）', () => {
    const withoutPerm = visibleRecordOps({
      involveApproval: true,
      status: 'waiting',
      allowedOps: ['view', 'edit'],
      isAssignee: true,
      hasTodo: true,
    });
    expect(withoutPerm).not.toContain('approvalRecord');
    const withPerm = visibleRecordOps({
      involveApproval: true,
      status: 'draft',
      allowedOps: APPROVAL_ONLY_OPS,
    });
    expect(withPerm).toContain('approvalRecord');
  });

  it('未授权提交或按钮不可见时不显示「提交」', () => {
    expect(
      visibleRecordOps({
        involveApproval: true,
        status: 'draft',
        allowedOps: ['view', 'edit', 'delete'],
      }),
    ).toEqual(['view', 'edit', 'delete']);
  });

  it('列表配置停用的行操作不显示', () => {
    expect(
      visibleRecordOps({
        involveApproval: false,
        status: null,
        allowedOps: ALL_OPS,
        configuredRowOps: ['view', 'edit'],
      }),
    ).toEqual(['view', 'edit']);
  });
});

describe('流程状态对编辑/提交/批量的限制（P-通用说明决定 4）', () => {
  it('提交允许 null、草稿、已退回、已撤回', () => {
    expect(isSubmittableStatus(null)).toBe(true);
    expect(isSubmittableStatus('draft')).toBe(true);
    expect(isSubmittableStatus('back')).toBe(true);
    expect(isSubmittableStatus('cancel')).toBe(true);
    expect(isSubmittableStatus('withdrawn')).toBe(true);
    expect(isSubmittableStatus('waiting')).toBe(false);
    expect(isSubmittableStatus('running')).toBe(false);
    expect(isSubmittableStatus('finish')).toBe(false);
    expect(isSubmittableStatus('approved')).toBe(false);
    expect(isSubmittableStatus('termination')).toBe(false);
    expect(isSubmittableStatus('terminated')).toBe(false);
  });

  it('审批中/已通过/已终止禁止编辑、删除与批量勾选，并给出原因', () => {
    expect(isEditBlockedStatus('waiting')).toBe(true);
    expect(isEditBlockedStatus('pending')).toBe(true);
    expect(isEditBlockedStatus('processing')).toBe(true);
    expect(isEditBlockedStatus('running')).toBe(true);
    expect(isEditBlockedStatus('finish')).toBe(true);
    expect(isEditBlockedStatus('approved')).toBe(true);
    expect(isEditBlockedStatus('termination')).toBe(true);
    expect(isEditBlockedStatus('terminated')).toBe(true);
    expect(isEditBlockedStatus(null)).toBe(false);
    expect(isEditBlockedStatus('draft')).toBe(false);
    expect(isEditBlockedStatus('back')).toBe(false);
    expect(isEditBlockedStatus('cancel')).toBe(false);
    expect(isEditBlockedStatus('withdrawn')).toBe(false);

    expect(batchSelectBlockReason('waiting')).toBe('记录正在审批中，请先撤回');
    expect(batchSelectBlockReason('running')).toBe('记录正在审批中，请先撤回');
    expect(batchSelectBlockReason('finish')).toBe('记录已办结，不能修改');
    expect(batchSelectBlockReason('approved')).toBe('记录已办结，不能修改');
    expect(batchSelectBlockReason('termination')).toBe('记录已办结，不能修改');
    expect(batchSelectBlockReason('terminated')).toBe('记录已办结，不能修改');
    expect(batchSelectBlockReason('draft')).toBeNull();
    expect(batchSelectBlockReason('withdrawn')).toBeNull();
    expect(batchSelectBlockReason(null)).toBeNull();
  });

  it('内部流程阶段 running/approved/terminated 同样按只读/审批规则展示', () => {
    expect(
      visibleRecordOps({
        involveApproval: true,
        status: 'running',
        allowedOps: ALL_OPS,
        isInitiator: true,
      }),
    ).toEqual(['view', 'approvalRecord', 'withdraw']);
    for (const status of ['approved', 'terminated'] as const) {
      expect(
        visibleRecordOps({
          involveApproval: true,
          status,
          allowedOps: ALL_OPS,
          isInitiator: true,
          hasTodo: true,
        }),
      ).toEqual(['view', 'approvalRecord']);
    }
  });
});
