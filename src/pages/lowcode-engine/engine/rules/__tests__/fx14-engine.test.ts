import { edgeDisplayOf } from '../../../shared/workflow/canvas/edgeSemantics';
import { deepClone } from '../../clone';
import { SERVICE_OPS } from '../../constants';
import { migrateState } from '../../migrations';
import { createSeedState } from '../../seed';
import { sampleSignatureImage } from '../../seedSignatures';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState } from '../../store';
import type { ApprovalNode } from '../../types';
import { validateWorkflowForPublish } from '../draftValidation.workflow';
import { autoLayout } from '../workflowLayout';
import { lintWorkflowLayout } from '../workflowLayoutLint';

function pngSize(dataUrl: string): { width: number; height: number } {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const buffer = Buffer.from(base64, 'base64');
  expect(Array.from(buffer.subarray(0, 8))).toEqual([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

describe('FX14 种子签名、L4 终止审批与示例记录', () => {
  it('李四的示例签名是约 240×80 的 PNG 手写图，其他人没有预置签名', () => {
    const seed = createSeedState();
    const image = seed.platform.userSignatures['u-lisi'];
    expect(typeof image).toBe('string');
    expect(image.startsWith('data:image/png;base64,')).toBe(true);
    expect(image).toBe(sampleSignatureImage());
    expect(pngSize(image)).toEqual({ width: 240, height: 80 });
    expect(image).not.toBe(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    );
    expect(Object.keys(seed.platform.userSignatures)).toEqual(['u-lisi']);

    const signedActions = seed.workflowActions.filter(
      (action) => action.signatures.length > 0,
    );
    expect(signedActions.length).toBeGreaterThan(0);
    for (const action of signedActions) {
      for (const signature of action.signatures) {
        expect(signature.image).toBe(image);
      }
    }
  });

  it('L4 种子带「终止审批」节点：终止设审批后生效、保留正常出线、发布校验通过且布局在正下方', () => {
    const seed = createSeedState();
    const l4 = seed.ledgers.find((ledger) => ledger.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('种子缺少 L4');
    }
    const workflow = snapshot.workflow;
    const dept = workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'wf-l4-dept' && node.kind === 'approval',
    );
    const terminate = workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'wf-l4-terminate-approval' && node.kind === 'approval',
    );
    expect(dept).toBeDefined();
    expect(terminate?.name).toBe('终止审批');
    const operation = dept?.operations.find((item) => item.key === 'terminate');
    expect(operation).toMatchObject({
      label: '申请终止',
      effectAfterNodeId: 'wf-l4-terminate-approval',
    });
    // 正常出线保留
    expect(
      workflow.edges.some(
        (edge) =>
          edge.sourceId === 'wf-l4-dept' &&
          edge.targetId === 'wf-l4-cond' &&
          !edge.isDefault,
      ),
    ).toBe(true);
    expect(
      workflow.edges.some(
        (edge) =>
          edge.sourceId === 'wf-l4-dept' &&
          edge.targetId === 'wf-l4-terminate-approval',
      ),
    ).toBe(true);

    const platform = {
      depts: seed.platform.depts,
      users: seed.platform.users,
      posts: seed.platform.posts,
      roles: seed.platform.roles,
      optionSources: seed.platform.optionSources,
    };
    expect(validateWorkflowForPublish(snapshot, platform)).toEqual([]);
    expect(lintWorkflowLayout(workflow).hasProblem).toBe(false);

    if (!dept || !terminate) {
      throw new Error('缺少部门负责人审批或终止审批');
    }
    expect(terminate.position.x + 50).toBeCloseTo(dept.position.x + 50, 0);
    expect(terminate.position.y).toBe(dept.position.y + 80 + 120);
    const effectEdge = workflow.edges.find(
      (edge) =>
        edge.sourceId === 'wf-l4-dept' &&
        edge.targetId === 'wf-l4-terminate-approval',
    );
    expect(effectEdge?.waypoints).toHaveLength(2);
    expect(effectEdge?.waypoints?.[0].x).toBe(effectEdge?.waypoints?.[1].x);
    expect(
      effectEdge && edgeDisplayOf(effectEdge, workflow, snapshot.form),
    ).toMatchObject({ dashed: true, label: '申请终止' });
  });

  it('同步 autoLayout 也把审批后生效目标放在发起节点正下方并生成竖直连线', () => {
    const seed = createSeedState();
    const snapshot = seed.ledgers.find((ledger) => ledger.id === 'L4')
      ?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('种子缺少 L4');
    }
    const workflow = deepClone(snapshot.workflow);
    const zeroed = {
      ...workflow,
      nodes: workflow.nodes.map((node) => ({
        ...node,
        position: { x: 0, y: 0 },
      })),
      edges: workflow.edges.map((edge) => ({ ...edge, waypoints: undefined })),
    };
    const laidOut = autoLayout(zeroed);
    const dept = laidOut.nodes.find((node) => node.id === 'wf-l4-dept');
    const target = laidOut.nodes.find(
      (node) => node.id === 'wf-l4-terminate-approval',
    );
    if (!dept || !target) {
      throw new Error('缺少部门负责人审批或终止审批');
    }
    expect(target.position.y).toBe(dept.position.y + 80 + 120);
    expect(target.position.x).toBe(dept.position.x);
    const edge = laidOut.edges.find(
      (item) =>
        item.sourceId === 'wf-l4-dept' &&
        item.targetId === 'wf-l4-terminate-approval',
    );
    expect(edge?.waypoints).toHaveLength(2);
    expect(edge?.waypoints?.[0].y).toBe(dept.position.y + 80);
    expect(edge?.waypoints?.[1].y).toBe(target.position.y);
  });

  it('演示记录 10039 停在「终止审批」、带 pendingOperation，列表返回「申请终止中」', async () => {
    __resetStoreForTest();
    const state = getState();
    const record = state.records.find((item) => item.id === '10039');
    expect(record).toMatchObject({
      ledgerId: 'L4',
      sys: {
        taskNodeName: '终止审批',
        taskAssignee: ['u-zhaoliu'],
        workflowInstanceId: 'wfi-l4-12',
      },
    });
    const instance = state.workflowInstances.find(
      (item) => item.id === 'wfi-l4-12',
    );
    expect(instance).toMatchObject({
      status: 'running',
      currentNodeId: 'wf-l4-terminate-approval',
      pendingOperation: {
        key: 'terminate',
        fromNodeId: 'wf-l4-dept',
        requestedBy: 'u-sunqi',
        approvalNodeId: 'wf-l4-terminate-approval',
      },
    });
    const task = state.workflowTasks.find(
      (item) =>
        item.instanceId === 'wfi-l4-12' &&
        item.nodeId === 'wf-l4-terminate-approval',
    );
    expect(task).toMatchObject({
      nodeId: 'wf-l4-terminate-approval',
      nodeName: '终止审批',
      status: 'pending',
      assigneeIds: ['u-zhaoliu'],
    });
    const page = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: 'L4',
      page: 1,
      pageSize: 100,
    });
    const row = page.rows.find((item) => item.recordId === '10039');
    expect(row?.pendingOperationKey).toBe('terminate');
    expect(row?.currentNodeName).toBe('终止审批');
  });

  it('迁移不改动用户已有的 L4 配置（不会补入终止审批节点或审批后生效）', () => {
    const seed = createSeedState();
    const state = deepClone(seed);
    const l4 = state.ledgers.find((ledger) => ledger.id === 'L4');
    const snapshot = l4?.versions[0]?.snapshot;
    if (!snapshot) {
      throw new Error('缺少 L4');
    }
    // 模拟用户已有配置：没有「终止审批」节点，终止未开启审批后生效
    snapshot.workflow.nodes = snapshot.workflow.nodes.filter(
      (node) => node.id !== 'wf-l4-terminate-approval',
    );
    snapshot.workflow.edges = snapshot.workflow.edges.filter(
      (edge) =>
        edge.sourceId !== 'wf-l4-terminate-approval' &&
        edge.targetId !== 'wf-l4-terminate-approval',
    );
    const dept = snapshot.workflow.nodes.find(
      (node): node is ApprovalNode =>
        node.id === 'wf-l4-dept' && node.kind === 'approval',
    );
    if (dept) {
      dept.operations = dept.operations.map((operation) =>
        operation.key === 'terminate'
          ? { ...operation, label: '终止', effectAfterNodeId: null }
          : operation,
      );
    }
    const before = deepClone(snapshot.workflow);
    (state as unknown as { schemaVersion: number }).schemaVersion = 7;
    const migrated = migrateState(deepClone(state));
    if (!migrated) {
      throw new Error('v7 迁移失败');
    }
    const after = migrated.state.ledgers.find((ledger) => ledger.id === 'L4')
      ?.versions[0]?.snapshot.workflow;
    expect(after).toEqual(before);
  });

  it('getUserSignature 走服务读取签名库，SERVICE_OPS 已登记', async () => {
    __resetStoreForTest();
    expect(SERVICE_OPS.getUserSignature).toBe('读取电子签名');
    const seeded = await ledgerService.getUserSignature('u-lisi');
    expect(seeded).toBe(sampleSignatureImage());
    expect(await ledgerService.getUserSignature('u-sunqi')).toBeNull();
    expect(await ledgerService.getUserSignature('u-not-exist')).toBeNull();

    await ledgerService.saveUserSignature({
      userId: 'u-sunqi',
      image: 'data:image/png;base64,FX14',
    });
    expect(await ledgerService.getUserSignature('u-sunqi')).toBe(
      'data:image/png;base64,FX14',
    );
  });
});
