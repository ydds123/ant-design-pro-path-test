import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type { ApprovalNode, LedgerRecord, SignMethod } from '../../types';
import {
  initialSignMethod,
  resolveApprovalSignatures,
  SIGN_METHOD_TITLES,
  signMethodTitle,
  validateApprovalSignatures,
} from '../workflowSign';

const EQUIP_TASK = 'wft-l4-04-equip';
const EQUIP_RECORD = '10031';
const DESIGNATED_IDS = ['u-sunqi', 'u-wangwu', 'u-zhaoliu'];
const SIGN_IMAGE = 'data:image/png;base64,SIG';

function switchUser(userId: string): void {
  updateState((draft) => {
    draft.demo.currentUserId = userId;
  });
}

function configureEquipSign(sign: Partial<ApprovalNode['sign']>): void {
  updateState((draft) => {
    const ledger = draft.ledgers.find((item) => item.id === 'L4');
    const snapshot = ledger?.versions[0]?.snapshot;
    const node = snapshot?.workflow.nodes.find(
      (item) => item.id === 'wf-l4-equip',
    );
    if (!node || node.kind !== 'approval') {
      throw new Error('缺少设备部审批节点');
    }
    node.sign = { ...node.sign, ...sign };
  });
}

function ensureSignatures(userIds: string[], image = SIGN_IMAGE): void {
  updateState((draft) => {
    for (const userId of userIds) {
      draft.platform.userSignatures[userId] = image;
    }
  });
}

function addSigners(count: number): string[] {
  const ids: string[] = [];
  updateState((draft) => {
    for (let index = 1; index <= count; index += 1) {
      const id = `u-fx13-${index}`;
      ids.push(id);
      draft.platform.users.push({
        id,
        name: `测试签字人${index}`,
        deptId: 'd-equip',
        roleIds: [],
        postIds: [],
        enabled: true,
      });
      draft.platform.userSignatures[id] = `data:image/png;base64,FX13-${index}`;
    }
  });
  return ids;
}

function recordOf(id: string): LedgerRecord {
  const record = getState().records.find((item) => item.id === id);
  if (!record) {
    throw new Error(`记录 ${id} 不存在`);
  }
  return record;
}

function approve(
  signatures: Array<{ userId: string; method: SignMethod }>,
  taskId = EQUIP_TASK,
  recordId = EQUIP_RECORD,
) {
  switchUser('u-lisi');
  const record = recordOf(recordId);
  return ledgerService.approveTask({
    taskId,
    terminal: 'web',
    baseRev: record.rev,
    values: {},
    comment: '同意实施',
    attachments: [],
    ccUserIds: [],
    signatures,
  });
}

async function expectSignRejected(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({
    code: 'VALIDATION',
    message: '请完成签字',
  });
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('FX13 签字纯函数', () => {
  const signers = DESIGNATED_IDS.map((userId) => ({ userId, name: userId }));
  const signatures = (ids: string[], method: SignMethod = 'face') =>
    ids.map((userId) => ({ userId, method }));

  it('单签恰好 1 笔；多签 1–10 笔；重复签与其他校验', () => {
    const library = Object.fromEntries(
      [...DESIGNATED_IDS, 'u-sunba'].map((id) => [id, SIGN_IMAGE]),
    );
    const base = {
      scope: 'designated' as const,
      signers,
      userSignatures: library,
    };
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: false,
        signatures: signatures(['u-sunqi']),
      }),
    ).toBeNull();
    expect(
      validateApprovalSignatures({ ...base, multiple: false, signatures: [] }),
    ).toBe('single_count');
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: false,
        signatures: signatures(['u-sunqi', 'u-wangwu']),
      }),
    ).toBe('single_count');

    expect(
      validateApprovalSignatures({ ...base, multiple: true, signatures: [] }),
    ).toBe('multiple_count');
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: true,
        signatures: signatures(DESIGNATED_IDS),
      }),
    ).toBeNull();
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: true,
        signatures: signatures(['u-sunqi', 'u-sunqi']),
      }),
    ).toBe('duplicate');
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: true,
        signatures: signatures(['u-sunqi', 'u-sunba']),
      }),
    ).toBe('out_of_scope');
    expect(
      validateApprovalSignatures({
        ...base,
        scope: 'any',
        multiple: true,
        signatures: signatures([
          'u-fx13-1',
          'u-fx13-2',
          'u-fx13-3',
          'u-fx13-4',
          'u-fx13-5',
          'u-fx13-6',
          'u-fx13-7',
          'u-fx13-8',
          'u-fx13-9',
          'u-fx13-10',
          'u-fx13-11',
        ]),
      }),
    ).toBe('multiple_count');
    expect(
      validateApprovalSignatures({
        ...base,
        multiple: false,
        signatures: signatures(['u-sunqi']),
        userSignatures: {},
      }),
    ).toBe('missing_signature');
  });

  it('识别方式标题与默认页签', () => {
    expect(signMethodTitle('face')).toBe('人员识别');
    expect(signMethodTitle('nfc')).toBe('NFC识别人员');
    expect(signMethodTitle('password')).toBe('账户密码识别');
    expect(SIGN_METHOD_TITLES).toEqual({
      face: '人员识别',
      nfc: 'NFC识别人员',
      password: '账户密码识别',
    });
    expect(initialSignMethod('mixed')).toBe('face');
    expect(initialSignMethod('password')).toBe('password');
  });

  it('resolveApprovalSignatures 写入签字人姓名、签名图、时间与方式', () => {
    const resolved = resolveApprovalSignatures({
      signatures: [
        { userId: 'u-sunqi', method: 'nfc' },
        { userId: 'u-unknown', method: 'password' },
      ],
      users: [{ id: 'u-sunqi', name: '孙七' }],
      userSignatures: { 'u-sunqi': SIGN_IMAGE },
      signedAt: '2026-12-17 10:00:00',
    });
    expect(resolved).toEqual([
      {
        userId: 'u-sunqi',
        signerName: '孙七',
        image: SIGN_IMAGE,
        signedAt: '2026-12-17 10:00:00',
        method: 'nfc',
      },
      {
        userId: 'u-unknown',
        signerName: '现场签字',
        image: '',
        signedAt: '2026-12-17 10:00:00',
        method: 'password',
      },
    ]);
  });
});

describe('FX13 服务端签字校验与写入字段', () => {
  it('单签：恰好 1 笔通过，写入签字人姓名/签名图/时间/方式', async () => {
    configureEquipSign({
      required: true,
      scope: 'designated',
      multiple: false,
      signers: {
        users: { source: 'fixed', ids: DESIGNATED_IDS },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    ensureSignatures(DESIGNATED_IDS);
    const saved = await approve([{ userId: 'u-sunqi', method: 'face' }]);
    expect(saved.sys.status).toBe('oi-wf-approved');
    const action = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(action?.signatures).toEqual([
      {
        userId: 'u-sunqi',
        signerName: '孙七',
        image: SIGN_IMAGE,
        signedAt: expect.any(String),
        method: 'face',
      },
    ]);
  });

  it('单签：0 笔或 2 笔被拒', async () => {
    configureEquipSign({
      required: true,
      scope: 'designated',
      multiple: false,
      signers: {
        users: { source: 'fixed', ids: DESIGNATED_IDS },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    ensureSignatures(DESIGNATED_IDS);
    await expectSignRejected(approve([]));
    await expectSignRejected(
      approve([
        { userId: 'u-sunqi', method: 'face' },
        { userId: 'u-wangwu', method: 'face' },
      ]),
    );
  });

  it('多签：1 笔通过；0 笔被拒', async () => {
    configureEquipSign({ required: true, scope: 'any', multiple: true });
    ensureSignatures(['u-sunqi']);
    await expectSignRejected(approve([]));
    const saved = await approve([{ userId: 'u-sunqi', method: 'nfc' }]);
    expect(saved.sys.status).toBe('oi-wf-approved');
    const action = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(action?.signatures).toEqual([
      {
        userId: 'u-sunqi',
        signerName: '孙七',
        image: SIGN_IMAGE,
        signedAt: expect.any(String),
        method: 'nfc',
      },
    ]);
  });

  it('多签：10 笔通过并完整写入；11 笔被拒', async () => {
    const ids = addSigners(11);
    configureEquipSign({ required: true, scope: 'any', multiple: true });
    const eleven = ids.map((userId, index) => ({
      userId,
      method: (index % 2 === 0 ? 'face' : 'password') as SignMethod,
    }));
    await expectSignRejected(approve(eleven));
    const ten = eleven.slice(0, 10);
    const saved = await approve(ten);
    expect(saved.sys.status).toBe('oi-wf-approved');
    const action = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(action?.signatures).toHaveLength(10);
    expect(action?.signatures[0]).toEqual({
      userId: 'u-fx13-1',
      signerName: '测试签字人1',
      image: 'data:image/png;base64,FX13-1',
      signedAt: expect.any(String),
      method: 'face',
    });
    expect(action?.signatures[9]).toEqual({
      userId: 'u-fx13-10',
      signerName: '测试签字人10',
      image: 'data:image/png;base64,FX13-10',
      signedAt: expect.any(String),
      method: 'password',
    });
  });

  it('多签：重复签同一人被拒', async () => {
    configureEquipSign({ required: true, scope: 'any', multiple: true });
    ensureSignatures(['u-sunqi']);
    await expectSignRejected(
      approve([
        { userId: 'u-sunqi', method: 'face' },
        { userId: 'u-sunqi', method: 'face' },
      ]),
    );
  });

  it('指定签字：范围外的人被拒', async () => {
    configureEquipSign({
      required: true,
      scope: 'designated',
      multiple: true,
      signers: {
        users: { source: 'fixed', ids: DESIGNATED_IDS },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    ensureSignatures([...DESIGNATED_IDS, 'u-lisi']);
    await expectSignRejected(
      approve([
        { userId: 'u-sunqi', method: 'face' },
        { userId: 'u-lisi', method: 'face' },
      ]),
    );
  });

  it('签字人没有电子签名时被拒', async () => {
    configureEquipSign({ required: true, scope: 'any', multiple: false });
    updateState((draft) => {
      delete draft.platform.userSignatures['u-sunqi'];
    });
    await expectSignRejected(approve([{ userId: 'u-sunqi', method: 'face' }]));
  });

  it('不限签字时 getApprovalForm.signers 为空；指定签字返回范围内人员', async () => {
    switchUser('u-lisi');
    const anyForm = await ledgerService.getApprovalForm(EQUIP_TASK);
    expect(anyForm.signers).toEqual([]);
    configureEquipSign({
      required: true,
      scope: 'designated',
      multiple: false,
      signers: {
        users: { source: 'fixed', ids: DESIGNATED_IDS },
        depts: { source: 'none' },
        posts: { source: 'none' },
        roles: { source: 'none' },
      },
    });
    const form = await ledgerService.getApprovalForm(EQUIP_TASK);
    expect(form.signers.map((item) => item.userId).sort()).toEqual(
      [...DESIGNATED_IDS].sort(),
    );
  });
});
