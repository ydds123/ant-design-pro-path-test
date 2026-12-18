import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { ApprovalForm } from '../../../engine/serviceContract';
import { __resetStoreForTest, updateState } from '../../../engine/store';
import type {
  ApprovalNode,
  Dept,
  LedgerRecord,
  Post,
  User,
  WorkflowInstance,
  WorkflowTask,
} from '../../../engine/types';

let ApprovalConfirm: typeof import('../ApprovalConfirm').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ApprovalConfirm = jest.requireActual<{
    default: typeof ApprovalConfirm;
  }>('../ApprovalConfirm').default;
});

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

function makeUser(
  id: string,
  name: string,
  deptId = 'd-it',
  postIds: string[] = ['post-dept'],
): User {
  return {
    id,
    name,
    deptId,
    roleIds: [],
    postIds,
    enabled: true,
  };
}

const USERS: User[] = [
  makeUser('u-zhangsan', '张三', 'd-it', []),
  makeUser('u-sunqi', '孙七', 'd-it', ['post-dept']),
  makeUser('u-lisi', '李四', 'd-equip', ['post-equip']),
  makeUser('u-wangwu', '王五', 'd-power', ['post-team']),
  makeUser('u-zhaoliu', '赵六', 'd-safe', ['post-safety']),
];

const DEPTS: Dept[] = [
  {
    id: 'd-it',
    name: '信息部',
    parentId: null,
    order: 10,
    enabled: true,
    leaderId: 'u-sunqi',
  },
  {
    id: 'd-equip',
    name: '设备部',
    parentId: null,
    order: 20,
    enabled: true,
    leaderId: 'u-lisi',
  },
  {
    id: 'd-power',
    name: '动力车间',
    parentId: null,
    order: 30,
    enabled: true,
    leaderId: 'u-wangwu',
  },
  {
    id: 'd-safe',
    name: '安环部',
    parentId: null,
    order: 40,
    enabled: true,
    leaderId: 'u-zhaoliu',
  },
];

const POSTS: Post[] = [
  { id: 'post-dept', name: '部门负责人', order: 10, enabled: true },
  { id: 'post-equip', name: '设备主管', order: 20, enabled: true },
  { id: 'post-team', name: '班组长', order: 30, enabled: true },
  { id: 'post-safety', name: '安全主管', order: 40, enabled: true },
];

const RECORD: LedgerRecord = {
  id: '10031',
  ledgerId: 'L4',
  values: {},
  sys: {
    createDeptId: 'd-it',
    createBy: 'u-zhangsan',
    updateDeptId: 'd-it',
    updateBy: 'u-zhangsan',
    createTime: '2026-12-16 09:00:00',
    updateTime: '2026-12-16 09:00:00',
    businessNo: 'BX-1',
    version: 1,
    status: 'oi-wf-pending',
    taskNodeName: '设备部审批',
    taskAssignee: ['u-lisi'],
    workflowInstanceId: 'wfi-1',
  },
  deleted: false,
  rev: 1,
};

const TASK: WorkflowTask = {
  id: 'wft-1',
  instanceId: 'wfi-1',
  nodeId: 'wf-l4-equip',
  nodeName: '设备部审批',
  status: 'pending',
  assigneeIds: ['u-lisi'],
  openToAll: false,
  mode: 'any',
  ratio: null,
  approvedByIds: [],
  createdAt: '2026-12-16 09:00:00',
  completedAt: null,
};

const INSTANCE: WorkflowInstance = {
  id: 'wfi-1',
  ledgerId: 'L4',
  recordId: '10031',
  definitionVersion: 1,
  status: 'running',
  currentNodeId: 'wf-l4-equip',
  pendingOperation: null,
  startedBy: 'u-zhangsan',
  startedAt: '2026-12-16 09:00:00',
  endedAt: null,
};

function fixedUsersSpec(ids: string[]): ApprovalNode['sign']['signers'] {
  return {
    users: { source: 'fixed', ids },
    depts: { source: 'none' },
    posts: { source: 'none' },
    roles: { source: 'none' },
  };
}

function approvalFixture(options: {
  required?: boolean;
  scope?: 'any' | 'designated';
  multiple?: boolean;
  signatureMethod?: ApprovalForm['signatureMethod'];
  signerIds?: string[];
  signers?: Array<{ userId: string; name: string }>;
}): ApprovalForm {
  const {
    required = true,
    scope = 'any',
    multiple = false,
    signatureMethod = 'face',
    signerIds = [],
    signers = [],
  } = options;
  const node: ApprovalNode = {
    id: 'wf-l4-equip',
    kind: 'approval',
    name: '设备部审批',
    position: { x: 0, y: 0 },
    defaultComment: '同意实施',
    statusOptionId: 'oi-wf-pending',
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [
      {
        key: 'approve',
        label: '审批',
        category: 'primary',
        effectAfterNodeId: null,
      },
      {
        key: 'draft',
        label: '暂存',
        category: 'primary',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: fixedUsersSpec(['u-lisi']),
    sign: {
      required,
      scope,
      signers: fixedUsersSpec(signerIds),
      multiple,
    },
    mode: 'any',
    ratio: null,
  };
  return {
    task: TASK,
    instance: INSTANCE,
    record: RECORD,
    form: { canvas: [], fields: {} },
    node,
    backTargets: [{ nodeId: 'wf-l4-dept', nodeName: '部门负责人审批' }],
    signers,
    signatureMethod,
    operations: node.operations,
    defaultBackTargetId: 'wf-l4-dept',
    pendingOperation: null,
  };
}

function mockPlatform(
  users: User[] = USERS,
  depts: Dept[] = DEPTS,
  posts: Post[] = POSTS,
): void {
  jest.spyOn(ledgerService, 'listUsers').mockResolvedValue(users);
  jest.spyOn(ledgerService, 'listDepts').mockResolvedValue(depts);
  jest.spyOn(ledgerService, 'listPosts').mockResolvedValue(posts);
}

let signatureLibrary: Record<string, string> = {};

function setSignatureLibrary(
  map: Record<string, string>,
  options: { syncStore?: boolean } = {},
): void {
  signatureLibrary = { ...map };
  if (options.syncStore === false) {
    return;
  }
  updateState((draft) => {
    draft.platform.userSignatures = { ...map };
  });
}

function modalTitleText(): string {
  const wraps = Array.from(document.querySelectorAll('.ant-modal-wrap')).filter(
    (element) => (element as HTMLElement).style.display !== 'none',
  );
  const current = wraps[wraps.length - 1];
  return current?.querySelector('.ant-modal-title')?.textContent ?? '';
}

async function renderConfirm(
  approval: ApprovalForm,
  options: { terminal?: 'web' | 'app'; users?: User[] } = {},
) {
  mockPlatform(options.users ?? USERS);
  const approveSpy = jest
    .spyOn(ledgerService, 'approveTask')
    .mockResolvedValue(RECORD);
  const saveSpy = jest
    .spyOn(ledgerService, 'saveUserSignature')
    .mockImplementation(async ({ userId, image }) => {
      signatureLibrary[userId] = image;
      updateState((draft) => {
        draft.platform.userSignatures[userId] = image;
      });
    });
  const getSignatureSpy = jest
    .spyOn(ledgerService, 'getUserSignature')
    .mockImplementation(async (userId) => {
      const image = signatureLibrary[userId];
      return typeof image === 'string' && image.trim().length > 0
        ? image
        : null;
    });
  const onDone = jest.fn();
  const onCancel = jest.fn();
  const rendered = render(
    <App>
      <ApprovalConfirm
        open
        taskId="wft-1"
        approval={approval}
        values={{}}
        baseRev={1}
        terminal={options.terminal ?? 'web'}
        onCancel={onCancel}
        onDone={onDone}
      />
    </App>,
  );
  return {
    ...rendered,
    approveSpy,
    saveSpy,
    getSignatureSpy,
    onDone,
    onCancel,
  };
}

async function enterSignStep(
  approval: ApprovalForm,
  options: { terminal?: 'web' | 'app'; users?: User[] } = {},
) {
  const result = await renderConfirm(approval, options);
  fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));
  await waitFor(() => {
    expect(document.querySelector('.lc-sign-step-wrap')).toBeTruthy();
  });
  return result;
}

function recognizeByPassword(username: string): void {
  fireEvent.change(screen.getByPlaceholderText('请输入用户名'), {
    target: { value: username },
  });
  fireEvent.change(screen.getByPlaceholderText('请输入密码'), {
    target: { value: 'demo' },
  });
  fireEvent.click(screen.getByRole('button', { name: buttonName('识别人员') }));
}

async function pickPersonByName(name: string): Promise<void> {
  const title = await screen.findByText('选择识别人员');
  const modal = title.closest('.ant-modal') as HTMLElement | null;
  const scope = modal ? within(modal) : screen;
  fireEvent.click(scope.getByRole('button', { name: new RegExp(name) }));
}

function mockCanvas(): void {
  const ctx = {
    clearRect: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    drawImage: jest.fn(),
    lineCap: 'round',
    lineJoin: 'round',
    lineWidth: 2,
    strokeStyle: '#000',
  };
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  jest
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,HAND');
}

beforeEach(() => {
  __resetStoreForTest();
  signatureLibrary = {};
  jest.restoreAllMocks();
});

describe('FX13 签字步骤：三种识别方式（照现有 APP）', () => {
  it('人脸：标题「人员识别」、取景框提示与「拍照」，点选人员后显示结果卡', async () => {
    setSignatureLibrary({ 'u-lisi': 'data:image/png;base64,LISI' });
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'face',
    });
    await enterSignStep(approval);
    expect(modalTitleText()).toBe('人员识别');
    expect(screen.getByText('请将人像对准取景框')).toBeTruthy();
    expect(screen.getByText('单人正脸出镜，并保持静止')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('拍照') }));
    await pickPersonByName('李四');
    expect(await screen.findByText('部门：设备部')).toBeTruthy();
    expect(screen.getByText('岗位：设备主管')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('确认签字') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('重试') }),
    ).toBeTruthy();
  });

  it('定位卡：标题「NFC识别人员」、贴近NFC提示与「模拟刷卡」', async () => {
    setSignatureLibrary({ 'u-lisi': 'data:image/png;base64,LISI' });
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'nfc',
    });
    await enterSignStep(approval);
    expect(modalTitleText()).toBe('NFC识别人员');
    expect(screen.getByText('请将手机贴近NFC设备')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('模拟刷卡') }),
    ).toBeTruthy();
  });

  it('账号密码：标题「账户密码识别」、两个输入框与「识别人员」，账号不存在提示识别失败', async () => {
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'password',
    });
    await enterSignStep(approval);
    expect(modalTitleText()).toBe('账户密码识别');
    expect(screen.getByPlaceholderText('请输入用户名')).toBeTruthy();
    expect(screen.getByPlaceholderText('请输入密码')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('识别人员') }),
    );
    expect(await screen.findByText('请输入用户名')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('请输入用户名'), {
      target: { value: '孙七' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('识别人员') }),
    );
    expect(await screen.findByText('请输入密码')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('请输入密码'), {
      target: { value: 'demo' },
    });
    fireEvent.change(screen.getByPlaceholderText('请输入用户名'), {
      target: { value: '不存在的人' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('识别人员') }),
    );
    expect(await screen.findByText('识别失败,请重试')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('重试') }),
    ).toBeTruthy();
  });

  it('混合模式：Segmented 切换三种识别方式，标题随之变化', async () => {
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'mixed',
    });
    await enterSignStep(approval);
    expect(modalTitleText()).toBe('人员识别');
    fireEvent.click(screen.getByText('NFC识别人员'));
    expect(modalTitleText()).toBe('NFC识别人员');
    expect(screen.getByText('请将手机贴近NFC设备')).toBeTruthy();
    fireEvent.click(screen.getByText('账户密码识别'));
    expect(modalTitleText()).toBe('账户密码识别');
    expect(screen.getByPlaceholderText('请输入用户名')).toBeTruthy();
    fireEvent.click(screen.getAllByText('人员识别')[0]);
    expect(modalTitleText()).toBe('人员识别');
    expect(screen.getByText('请将人像对准取景框')).toBeTruthy();
  });
});

describe('FX13 签字步骤：范围提示与无签名补录', () => {
  it('指定签字列出范围人员（超过 10 人显示前 10 个并可展开）；不限多签显示最多 10 人', async () => {
    const signers = Array.from({ length: 12 }, (_, index) => ({
      userId: `u-sign-${index + 1}`,
      name: `签字人${index + 1}`,
    }));
    const approval = approvalFixture({
      scope: 'designated',
      multiple: false,
      signatureMethod: 'password',
      signerIds: signers.map((item) => item.userId),
      signers,
    });
    const rendered = await enterSignStep(approval);
    expect(screen.getByText('该任务只能由以下人员签字')).toBeTruthy();
    expect(screen.getByText(/签字人10/)).toBeTruthy();
    expect(screen.queryByText(/签字人11/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '查看所有可签字人员' }));
    expect(screen.getByText(/签字人11/)).toBeTruthy();
    expect(screen.getByText(/签字人12/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '收起人员列表' })).toBeTruthy();
    rendered.unmount();

    const multiAny = approvalFixture({
      scope: 'any',
      multiple: true,
      signatureMethod: 'password',
    });
    await enterSignStep(multiAny);
    expect(screen.getByText('该任务可多人签字(最多10人)')).toBeTruthy();
  });

  it('范围外提示、无签名提示「还没有签名,去添加?」→ 手写保存 → 确认签字自动提交', async () => {
    setSignatureLibrary({ 'u-lisi': 'data:image/png;base64,LISI' });
    const approval = approvalFixture({
      scope: 'designated',
      multiple: false,
      signatureMethod: 'password',
      signerIds: ['u-sunqi', 'u-wangwu', 'u-zhaoliu'],
      signers: [
        { userId: 'u-sunqi', name: '孙七' },
        { userId: 'u-wangwu', name: '王五' },
        { userId: 'u-zhaoliu', name: '赵六' },
      ],
    });
    const { approveSpy, saveSpy, onDone } = await enterSignStep(approval);
    expect(screen.getByText('该任务只能由以下人员签字')).toBeTruthy();
    expect(screen.getByText(/孙七,王五,赵六/)).toBeTruthy();

    recognizeByPassword('李四');
    expect(await screen.findByText('李四不在指定签字人员范围内')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('重试') }));

    recognizeByPassword('孙七');
    expect(await screen.findByText(/还没有签名,去添加\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('去签字') }));

    expect(
      screen.getByRole('button', { name: buttonName('清除') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('保存') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('返回') }),
    ).toBeTruthy();

    mockCanvas();
    const canvas = screen.getByLabelText('孙七手写签名');
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 20, clientY: 20, pointerId: 1 });

    const saveButton = screen.getByRole('button', { name: buttonName('保存') });
    await waitFor(() => {
      expect(saveButton.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith({
        userId: 'u-sunqi',
        image: 'data:image/png;base64,HAND',
      });
    });

    const confirmButton = await screen.findByRole('button', {
      name: buttonName('确认签字'),
    });
    expect(screen.getByText('部门：信息部')).toBeTruthy();
    expect(screen.getByText('岗位：部门负责人')).toBeTruthy();
    fireEvent.click(confirmButton);
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledTimes(1);
    });
    expect(approveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'wft-1',
        comment: '同意实施',
        signatures: [{ userId: 'u-sunqi', method: 'password' }],
      }),
    );
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledWith(RECORD);
    });
  });
});

describe('FX14 签字步骤：签名走接口与手写补录按钮布局', () => {
  it('是否存在签名以 getUserSignature 接口为准，不直接读平台签名库', async () => {
    // 平台状态里李四有签名，但接口返回没有签名 → 显示「还没有签名」
    setSignatureLibrary({});
    updateState((draft) => {
      draft.platform.userSignatures = {
        'u-lisi': 'data:image/png;base64,STORE',
      };
    });
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'password',
    });
    const first = await enterSignStep(approval);
    recognizeByPassword('李四');
    expect(await screen.findByText(/还没有签名,去添加\?/)).toBeTruthy();
    expect(first.getSignatureSpy).toHaveBeenCalledWith('u-lisi');
    first.unmount();
    jest.restoreAllMocks();

    // 平台状态里没有签名，但接口返回有签名 → 显示结果卡与「确认签字」
    setSignatureLibrary(
      { 'u-lisi': 'data:image/png;base64,SERVICE' },
      { syncStore: false },
    );
    updateState((draft) => {
      draft.platform.userSignatures = {};
    });
    const second = await enterSignStep(approval);
    recognizeByPassword('李四');
    expect(await screen.findByText('部门：设备部')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('确认签字') }),
    ).toBeTruthy();
    expect(second.getSignatureSpy).toHaveBeenCalledWith('u-lisi');
  });

  it('手写补录页底部一行依次是「清除」「保存」「返回」，清除后回到未签字状态', async () => {
    setSignatureLibrary({});
    const approval = approvalFixture({
      scope: 'any',
      signatureMethod: 'password',
    });
    await enterSignStep(approval);
    recognizeByPassword('孙七');
    expect(await screen.findByText(/还没有签名,去添加\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('去签字') }));

    const clear = screen.getByRole('button', { name: buttonName('清除') });
    const save = screen.getByRole('button', { name: buttonName('保存') });
    const back = screen.getByRole('button', { name: buttonName('返回') });
    expect(clear.parentElement).toBe(save.parentElement);
    expect(save.parentElement).toBe(back.parentElement);
    expect(
      Array.from(clear.parentElement?.querySelectorAll('button') ?? []).map(
        (button) => (button.textContent ?? '').replace(/\s+/g, ''),
      ),
    ).toEqual(['清除', '保存', '返回']);

    mockCanvas();
    const canvas = screen.getByLabelText('孙七手写签名');
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    await waitFor(() => {
      expect(save.hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(clear);
    await waitFor(() => {
      expect(save.hasAttribute('disabled')).toBe(true);
    });
  });
});

describe('FX13 签字步骤：多签', () => {
  it('已签计数、「签字完毕」按钮出现、重复签提示，签 3 人后一起提交', async () => {
    setSignatureLibrary({
      'u-sunqi': 'data:image/png;base64,SUNQI',
      'u-lisi': 'data:image/png;base64,LISI',
      'u-wangwu': 'data:image/png;base64,WANGWU',
    });
    const approval = approvalFixture({
      scope: 'any',
      multiple: true,
      signatureMethod: 'password',
    });
    const { approveSpy, onDone } = await enterSignStep(approval);
    expect(
      screen.queryByRole('button', { name: buttonName('签字完毕') }),
    ).toBeNull();

    recognizeByPassword('孙七');
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确认签字') }),
    );
    expect(await screen.findByText('(已签人员 1): 孙七')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('签字完毕') }),
    ).toBeTruthy();

    recognizeByPassword('孙七');
    expect(await screen.findByText('孙七已经签过了')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('重试') }));

    recognizeByPassword('李四');
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确认签字') }),
    );
    await waitFor(() => {
      expect(screen.getByText('(已签人员 2): 孙七,李四')).toBeTruthy();
    });

    recognizeByPassword('王五');
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确认签字') }),
    );
    expect(
      await screen.findByText('(已签人员 3): 孙七,李四,王五'),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: buttonName('签字完毕') }),
    );
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledTimes(1);
    });
    expect(approveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        signatures: [
          { userId: 'u-sunqi', method: 'password' },
          { userId: 'u-lisi', method: 'password' },
          { userId: 'u-wangwu', method: 'password' },
        ],
      }),
    );
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledWith(RECORD);
    });
  });

  it('满 10 人提示「已添加10个签字人员」且不能再识别', async () => {
    const users = Array.from({ length: 10 }, (_, index) =>
      makeUser(`u-multi-${index + 1}`, `签字人${index + 1}`, 'd-it', [
        'post-dept',
      ]),
    );
    setSignatureLibrary(
      Object.fromEntries(
        users.map((user) => [user.id, 'data:image/png;base64,MULTI']),
      ),
    );
    const approval = approvalFixture({
      scope: 'any',
      multiple: true,
      signatureMethod: 'password',
    });
    const { approveSpy } = await enterSignStep(approval, { users });

    for (let index = 1; index <= 10; index += 1) {
      await waitFor(() => {
        expect(screen.getByPlaceholderText('请输入用户名')).toBeTruthy();
      });
      recognizeByPassword(`签字人${index}`);
      fireEvent.click(
        await screen.findByRole('button', { name: buttonName('确认签字') }),
      );
    }

    expect(
      (await screen.findAllByText('已添加10个签字人员')).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(
        '(已签人员 10): 签字人1,签字人2,签字人3,签字人4,签字人5,签字人6,签字人7,签字人8,签字人9,签字人10',
      ),
    ).toBeTruthy();
    expect(screen.queryByPlaceholderText('请输入用户名')).toBeNull();
    expect(
      screen.queryByRole('button', { name: buttonName('识别人员') }),
    ).toBeNull();
    expect(approveSpy).not.toHaveBeenCalled();
  });
});

describe('FX13 签字步骤：返回确认与取消保留内容', () => {
  it('多签已签 2 人点返回弹「确定不保存签字?」，取消保留、确定丢弃并回到审批确认', async () => {
    setSignatureLibrary({
      'u-sunqi': 'data:image/png;base64,SUNQI',
      'u-lisi': 'data:image/png;base64,LISI',
    });
    const approval = approvalFixture({
      scope: 'any',
      multiple: true,
      signatureMethod: 'password',
    });
    await enterSignStep(approval);

    recognizeByPassword('孙七');
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确认签字') }),
    );
    await screen.findByText('(已签人员 1): 孙七');
    recognizeByPassword('李四');
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确认签字') }),
    );
    expect(await screen.findByText('(已签人员 2): 孙七,李四')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: buttonName('返回') }));
    expect(await screen.findByText('确定不保存签字?')).toBeTruthy();
    expect(modalTitleText()).toBe('提示');
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    await waitFor(() => {
      expect(screen.queryByText('确定不保存签字?')).toBeNull();
    });
    expect(screen.getByText('(已签人员 2): 孙七,李四')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: buttonName('返回') }));
    await screen.findByText('确定不保存签字?');
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    await waitFor(() => {
      expect(modalTitleText()).toBe('审批确认');
    });
    expect(
      (
        document.getElementById(
          'approval-confirm-comment',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('同意实施');

    // 再进签字步骤不保留上次签字草稿
    fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));
    await waitFor(() => {
      expect(document.querySelector('.lc-sign-step-wrap')).toBeTruthy();
    });
    expect(screen.queryByText(/已签人员/)).toBeNull();
  });

  it('取消签字步骤回到审批确认，已填的意见与附件保留', async () => {
    setSignatureLibrary({});
    const approval = approvalFixture({
      scope: 'any',
      multiple: false,
      signatureMethod: 'password',
    });
    const { onCancel } = await renderConfirm(approval);
    const comment = document.getElementById(
      'approval-confirm-comment',
    ) as HTMLTextAreaElement;
    fireEvent.change(comment, { target: { value: '现场条件已确认' } });
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File(['x'], '检修方案.docx', { type: 'application/docx' })],
      },
    });
    expect(await screen.findByText('检修方案.docx')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));
    await waitFor(() => {
      expect(document.querySelector('.lc-sign-step-wrap')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: buttonName('返回') }));
    await waitFor(() => {
      expect(modalTitleText()).toBe('审批确认');
    });
    expect(
      (
        document.getElementById(
          'approval-confirm-comment',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('现场条件已确认');
    expect(screen.getByText('检修方案.docx')).toBeTruthy();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('FX13 签字步骤：Web 与 APP 共用同一组件', () => {
  it('Web 与 APP 进入签字步骤后显示相同的签字界面', async () => {
    for (const terminal of ['web', 'app'] as const) {
      __resetStoreForTest();
      setSignatureLibrary({ 'u-lisi': 'data:image/png;base64,LISI' });
      const approval = approvalFixture({
        scope: 'any',
        signatureMethod: 'face',
      });
      const { unmount } = await renderConfirm(approval, { terminal });
      fireEvent.click(screen.getByRole('button', { name: buttonName('确认') }));
      expect(await screen.findByText('请将人像对准取景框')).toBeTruthy();
      expect(screen.getByText('单人正脸出镜，并保持静止')).toBeTruthy();
      expect(
        screen.getByRole('button', { name: buttonName('拍照') }),
      ).toBeTruthy();
      unmount();
      jest.restoreAllMocks();
    }
  });
});
