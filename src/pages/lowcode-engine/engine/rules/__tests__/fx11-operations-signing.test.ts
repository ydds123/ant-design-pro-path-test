import type {
  ApprovalNode,
  NodeOperation,
  WorkflowAction,
  WorkflowConfig,
  WorkflowInstance,
  WorkflowTask,
} from '../../types';
import {
  approvalActionLayout,
  effectiveOperations,
  operationEffectEnabled,
  pendingOperationAlertText,
  pendingOperationOf,
  pendingOperationTagLabel,
  workflowActionLabel,
} from '../workflowOperations';
import { progressStates } from '../workflowProgress';
import {
  SIGN_OVER_LIMIT_HINT,
  signedSignerIds,
  signOverLimit,
  validateSignatures,
} from '../workflowSigning';

function operation(
  key: NodeOperation['key'],
  overrides: Partial<NodeOperation> = {},
): NodeOperation {
  return {
    key,
    label: key === 'approve' ? '审批' : key,
    category: key === 'approve' || key === 'draft' ? 'primary' : 'other',
    effectAfterNodeId: null,
    ...overrides,
  };
}

function approvalNode(
  id: string,
  operations: NodeOperation[],
  sign: Partial<ApprovalNode['sign']> = {},
): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name: id,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [],
    fieldDefaults: [],
    operations,
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'none' },
      depts: { source: 'none' },
      posts: { source: 'none' },
      roles: { source: 'none' },
    },
    sign: {
      required: false,
      scope: 'any',
      signers: {
        users: { source: 'none' },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
      multiple: false,
      ...sign,
    },
    mode: 'any',
    ratio: null,
  };
}

function pending(
  key: 'terminate' | 'transfer',
  overrides: Partial<NonNullable<WorkflowInstance['pendingOperation']>> = {},
): NonNullable<WorkflowInstance['pendingOperation']> {
  return {
    key,
    fromNodeId: 'n1',
    requestedBy: 'u1',
    requestedAt: '2026-12-17 09:00:00',
    comment: '设备报废',
    targetUserId: key === 'transfer' ? 'u2' : null,
    approvalNodeId: 'n2',
    ...overrides,
  };
}

describe('FX11 节点操作运行端纯函数', () => {
  it('approvalActionLayout 按顺序拆主要操作（最多 2 个）与其他操作，保留自定义文案', () => {
    const layout = approvalActionLayout([
      operation('terminate', { label: '申请终止', category: 'primary' }),
      operation('approve', { label: '审批' }),
      operation('draft', { category: 'other', label: '暂存' }),
      operation('back', { category: 'other', label: '退回' }),
    ]);
    expect(layout.primary.map((item) => item.label)).toEqual([
      '申请终止',
      '审批',
    ]);
    expect(layout.other.map((item) => item.label)).toEqual(['暂存', '退回']);
    const overflow = approvalActionLayout([
      operation('approve'),
      operation('draft'),
      operation('back', { category: 'primary' }),
    ]);
    expect(overflow.primary).toHaveLength(2);
    expect(overflow.other.map((item) => item.key)).toEqual(['back']);
    expect(approvalActionLayout([])).toEqual({ primary: [], other: [] });
  });

  it('effectiveOperations 对待生效审批目标只保留审批和退回', () => {
    const node = approvalNode('n2', [
      operation('approve'),
      operation('draft'),
      operation('back'),
      operation('terminate'),
      operation('transfer'),
    ]);
    expect(
      effectiveOperations(node, pending('terminate')).map((item) => item.key),
    ).toEqual(['approve', 'back']);
    expect(effectiveOperations(node, null).map((item) => item.key)).toEqual([
      'approve',
      'draft',
      'back',
      'terminate',
      'transfer',
    ]);
  });

  it('operationEffectEnabled 识别终止/转办是否开启了审批后生效', () => {
    const operations = [
      operation('terminate', { effectAfterNodeId: 'n2' }),
      operation('back'),
    ];
    expect(operationEffectEnabled(operations, 'terminate')).toBe(true);
    expect(operationEffectEnabled(operations, 'transfer')).toBe(false);
    expect(operationEffectEnabled(operations, 'back')).toBe(false);
  });

  it('流转记录动作中文：申请动作按 requestedOperation 显示申请终止/申请转办', () => {
    const action = (
      kind: WorkflowAction['action'],
      requestedOperation?: WorkflowAction['requestedOperation'],
    ) =>
      workflowActionLabel({
        action: kind,
        ...(requestedOperation ? { requestedOperation } : {}),
      });
    expect(action('request', 'terminate')).toBe('申请终止');
    expect(action('request', 'transfer')).toBe('申请转办');
    expect(action('approve')).toBe('同意');
    expect(action('back')).toBe('退回');
  });

  it('待生效 Tag 与 Alert 文案', () => {
    expect(pendingOperationTagLabel('terminate')).toBe('申请终止中');
    expect(pendingOperationTagLabel('transfer')).toBe('申请转办中');
    const names: Record<string, string> = {
      u1: '孙七',
      u2: '李四',
    };
    expect(
      pendingOperationAlertText(pending('terminate'), (id) => names[id]),
    ).toBe('孙七 申请终止，原因：设备报废。同意即生效，退回即作废。');
    expect(
      pendingOperationAlertText(pending('transfer'), (id) => names[id]),
    ).toBe(
      '孙七 申请转办（转办给 李四），原因：设备报废。同意即生效，退回即作废。',
    );
  });

  it('pendingOperationOf 取最近一次运行中实例的待生效操作', () => {
    const base: WorkflowInstance = {
      id: 'wfi-1',
      ledgerId: 'L4',
      recordId: '10001',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: 'n2',
      pendingOperation: pending('terminate'),
      startedBy: 'u1',
      startedAt: '2026-12-17 09:00:00',
      endedAt: null,
    };
    const newer: WorkflowInstance = {
      ...base,
      id: 'wfi-2',
      currentNodeId: 'n3',
      pendingOperation: pending('transfer'),
      startedAt: '2026-12-18 09:00:00',
    };
    const finished: WorkflowInstance = {
      ...newer,
      id: 'wfi-3',
      status: 'terminated',
      pendingOperation: pending('terminate'),
      startedAt: '2026-12-19 09:00:00',
    };
    expect(
      pendingOperationOf([base, newer, finished], 'L4', '10001')?.key,
    ).toBe('transfer');
    expect(pendingOperationOf([finished], 'L4', '10001')).toBeNull();
    expect(pendingOperationOf([base], 'L4', 'other')).toBeNull();
  });
});

describe('FX11 签字校验纯函数', () => {
  const signAny = approvalNode('n1', [], {
    required: true,
    scope: 'any',
    multiple: false,
  }).sign;
  const signAnyMulti = { ...signAny, multiple: true };
  const designatedBase = {
    required: true,
    scope: 'designated' as const,
    signers: {
      users: { source: 'fixed' as const, ids: ['u1', 'u2'] },
      depts: { source: 'none' as const },
      posts: { source: 'none' as const },
      roles: { source: 'none' as const },
    },
    multiple: false,
  };
  const twoSigners = [{ userId: 'u1' }, { userId: 'u2' }];
  const image = 'data:image/png;base64,AAAA';

  it('不限签字单签：至少一笔；不校验签字人范围', () => {
    expect(
      validateSignatures({
        sign: signAny,
        signers: [],
        signatures: [],
      }).ok,
    ).toBe(false);
    expect(
      validateSignatures({
        sign: signAny,
        signers: [],
        signatures: [{ userId: 'u9', image }],
      }).ok,
    ).toBe(true);
  });

  it('不限签字多签：可提交多笔签字', () => {
    expect(
      validateSignatures({
        sign: signAnyMulti,
        signers: [],
        signatures: [
          { userId: 'u1', image },
          { userId: 'u1', image: `${image}2` },
        ],
      }).ok,
    ).toBe(true);
  });

  it('指定签字单签：范围外签字拒绝，范围内一人签字通过', () => {
    expect(
      validateSignatures({
        sign: designatedBase,
        signers: twoSigners,
        signatures: [{ userId: 'u9', image }],
      }).ok,
    ).toBe(false);
    expect(
      validateSignatures({
        sign: designatedBase,
        signers: twoSigners,
        signatures: [{ userId: 'u2', image }],
      }).ok,
    ).toBe(true);
  });

  it('指定签字多签：只签一人拒绝，范围内都签完通过', () => {
    const sign = { ...designatedBase, multiple: true };
    expect(
      validateSignatures({
        sign,
        signers: twoSigners,
        signatures: [{ userId: 'u1', image }],
      }),
    ).toMatchObject({ ok: false, message: '请完成签字' });
    expect(
      validateSignatures({
        sign,
        signers: twoSigners,
        signatures: [
          { userId: 'u1', image },
          { userId: 'u2', image },
        ],
      }).ok,
    ).toBe(true);
  });

  it('指定签字多签超过 10 人：只要求至少一人签字并提示', () => {
    const many = Array.from({ length: 11 }, (_, index) => ({
      userId: `u${index + 1}`,
    }));
    const sign = { ...designatedBase, multiple: true };
    expect(signOverLimit(sign, many)).toBe(true);
    expect(signOverLimit({ ...sign, multiple: false }, many)).toBe(false);
    expect(SIGN_OVER_LIMIT_HINT).toBe('签字范围超过 10 人，至少一人签字即可');
    expect(
      validateSignatures({
        sign,
        signers: many,
        signatures: [{ userId: 'u11', image }],
      }).ok,
    ).toBe(true);
    expect(
      validateSignatures({
        sign,
        signers: many,
        signatures: [],
      }).ok,
    ).toBe(false);
  });

  it('不需要签字时恒通过；signedSignerIds 去重且忽略范围外', () => {
    expect(
      validateSignatures({
        sign: { ...signAny, required: false },
        signers: [],
        signatures: [],
      }).ok,
    ).toBe(true);
    expect(
      signedSignerIds(twoSigners, [
        { userId: 'u1', image },
        { userId: 'u1', image: `${image}2` },
        { userId: 'u9', image },
      ]),
    ).toEqual(['u1']);
  });
});

describe('FX11 审批进度：生效目标未走到算 skipped', () => {
  const workflow: WorkflowConfig = {
    statusSourceId: 'os-wf-status',
    actionStatus: { back: null, withdraw: null, terminate: null },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [
      {
        id: 'start',
        kind: 'start',
        name: '开始',
        position: { x: 0, y: 0 },
        statusOptionId: null,
        fieldPermissions: [],
        fieldDefaults: [],
      },
      approvalNode('n1', [
        operation('approve'),
        operation('terminate', {
          effectAfterNodeId: 'effect',
        }),
      ]),
      approvalNode('normal', [operation('approve')]),
      approvalNode('effect', [operation('approve')]),
      {
        id: 'end',
        kind: 'end',
        name: '结束',
        position: { x: 0, y: 0 },
        result: 'approved',
        statusOptionId: null,
      },
    ],
    edges: [
      {
        id: 'e1',
        sourceId: 'start',
        targetId: 'n1',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e2',
        sourceId: 'n1',
        targetId: 'normal',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e3',
        sourceId: 'n1',
        targetId: 'effect',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e4',
        sourceId: 'normal',
        targetId: 'end',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e5',
        sourceId: 'effect',
        targetId: 'end',
        condition: null,
        isDefault: false,
      },
    ],
  };
  const actions: WorkflowAction[] = [
    {
      id: 'a1',
      instanceId: 'wfi-1',
      recordId: '10001',
      taskId: null,
      nodeId: 'start',
      nodeName: '开始',
      action: 'submit',
      operatorId: 'u1',
      comment: '',
      attachments: [],
      targetNodeId: null,
      targetNodeName: null,
      transferToId: null,
      ccUserIds: [],
      signatures: [],
      createdAt: '2026-12-17 09:00:00',
    },
    {
      id: 'a2',
      instanceId: 'wfi-1',
      recordId: '10001',
      taskId: 't1',
      nodeId: 'n1',
      nodeName: 'n1',
      action: 'approve',
      operatorId: 'u1',
      comment: '同意',
      attachments: [],
      targetNodeId: null,
      targetNodeName: null,
      transferToId: null,
      ccUserIds: [],
      signatures: [],
      createdAt: '2026-12-17 09:01:00',
    },
  ];
  const tasks: WorkflowTask[] = [
    {
      id: 't1',
      instanceId: 'wfi-1',
      nodeId: 'n1',
      nodeName: 'n1',
      status: 'completed',
      assigneeIds: ['u1'],
      openToAll: false,
      mode: 'any',
      ratio: null,
      approvedByIds: ['u1'],
      createdAt: '2026-12-17 09:00:00',
      completedAt: '2026-12-17 09:01:00',
    },
    {
      id: 't2',
      instanceId: 'wfi-1',
      nodeId: 'normal',
      nodeName: 'normal',
      status: 'pending',
      assigneeIds: ['u2'],
      openToAll: false,
      mode: 'any',
      ratio: null,
      approvedByIds: [],
      createdAt: '2026-12-17 09:01:00',
      completedAt: null,
    },
  ];
  const instance: WorkflowInstance = {
    id: 'wfi-1',
    ledgerId: 'L4',
    recordId: '10001',
    definitionVersion: 1,
    status: 'running',
    currentNodeId: 'normal',
    pendingOperation: null,
    startedBy: 'u1',
    startedAt: '2026-12-17 09:00:00',
    endedAt: null,
  };

  it('正常审批跳过生效目标时，未走到的生效目标节点为 skipped', () => {
    const result = progressStates(workflow, instance, actions, tasks);
    expect(result.nodes.n1.state).toBe('done');
    expect(result.nodes.normal.state).toBe('active');
    expect(result.nodes.effect.state).toBe('skipped');
  });

  it('发起申请终止走到生效目标时，该目标为 active、正常分支不误标', () => {
    const requestAction: WorkflowAction = {
      id: 'a3',
      instanceId: 'wfi-1',
      recordId: '10001',
      taskId: 't1',
      nodeId: 'n1',
      nodeName: 'n1',
      action: 'request',
      requestedOperation: 'terminate',
      operatorId: 'u1',
      comment: '设备报废',
      attachments: [],
      targetNodeId: null,
      targetNodeName: null,
      transferToId: null,
      ccUserIds: [],
      signatures: [],
      createdAt: '2026-12-17 09:02:00',
    };
    const effectTask: WorkflowTask = {
      id: 't3',
      instanceId: 'wfi-1',
      nodeId: 'effect',
      nodeName: 'effect',
      status: 'pending',
      assigneeIds: ['u3'],
      openToAll: false,
      mode: 'any',
      ratio: null,
      approvedByIds: [],
      createdAt: '2026-12-17 09:02:00',
      completedAt: null,
    };
    const result = progressStates(
      workflow,
      { ...instance, currentNodeId: 'effect' },
      [actions[0], requestAction],
      [tasks[0], effectTask],
    );
    expect(result.nodes.effect.state).toBe('active');
    expect(result.nodes.normal.state).not.toBe('done');
  });
});
