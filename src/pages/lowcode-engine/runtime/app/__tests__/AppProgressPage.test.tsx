import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ledgerService } from '../../../engine/service';
import type {
  FlowRecordRow,
  NodeCandidatePage,
  ProgressNode,
  WorkflowDetail,
} from '../../../engine/serviceContract';
import { __resetStoreForTest } from '../../../engine/store';
import type {
  ApprovalNode,
  WorkflowConfig,
  WorkflowNode,
} from '../../../engine/types';

let AppProgressPage: typeof import('../AppProgressPage').default;

beforeAll(() => {
  (globalThis as { React?: unknown }).React = React;
  AppProgressPage = jest.requireActual<{
    default: typeof AppProgressPage;
  }>('../AppProgressPage').default;
});

const EMPTY_SPEC = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

function approvalNode(id: string, name: string): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name,
    position: { x: 0, y: 0 },
    defaultComment: '',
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
      {
        key: 'back',
        label: '退回',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'terminate',
        label: '终止',
        category: 'other',
        effectAfterNodeId: null,
      },
      {
        key: 'transfer',
        label: '转办',
        category: 'other',
        effectAfterNodeId: null,
      },
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: EMPTY_SPEC,
    sign: {
      required: false,
      scope: 'any',
      signers: EMPTY_SPEC,
      multiple: false,
    },
    mode: 'any',
    ratio: null,
  };
}

function nodeEntry(
  node: WorkflowNode,
  state: ProgressNode['state'],
  overrides: Partial<ProgressNode> = {},
): ProgressNode {
  return {
    node,
    state,
    handlerNames: [],
    actionLabel: null,
    comment: null,
    arrivedAt: null,
    completedAt: null,
    durationText: null,
    candidateCount: null,
    openToAll: false,
    modeLabel: null,
    ...overrides,
  };
}

const START_NODE: WorkflowNode = {
  id: 'wf-start',
  kind: 'start',
  name: '申请阶段',
  position: { x: 0, y: 0 },
  statusOptionId: 'oi-wf-draft',
  fieldPermissions: [],
  fieldDefaults: [],
};
const DEPT_NODE = approvalNode('wf-dept', '部门负责人审批');
const EQUIP_NODE = approvalNode('wf-equip', '设备部审批');
const CONDITION_NODE: WorkflowNode = {
  id: 'wf-cond',
  kind: 'condition',
  name: '是否重大检修',
  position: { x: 0, y: 0 },
};

const DEFINITION: WorkflowConfig = {
  statusSourceId: 'os-wf-status',
  actionStatus: {
    back: 'oi-wf-rejected',
    withdraw: 'oi-wf-withdrawn',
    terminate: 'oi-wf-terminated',
  },
  document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
  nodes: [START_NODE, DEPT_NODE, CONDITION_NODE, EQUIP_NODE],
  edges: [],
};

const RECORDS: FlowRecordRow[] = [
  {
    seq: 1,
    nodeName: '申请阶段',
    handlerName: '张三',
    actionLabel: '提交',
    state: 'done',
    comment: '提交',
    arrivedAt: '2026-12-15 09:25:00',
    completedAt: '2026-12-15 09:25:00',
    durationText: '0秒',
    attachments: [],
    signatures: [],
  },
  {
    seq: 2,
    nodeName: '部门负责人审批',
    handlerName: '孙七',
    actionLabel: '办理中',
    state: 'active',
    comment: null,
    arrivedAt: '2026-12-15 09:25:00',
    completedAt: null,
    durationText: null,
    attachments: [],
    signatures: [],
  },
];

function detailFixture(): WorkflowDetail {
  return {
    instance: {
      id: 'wfi-1',
      ledgerId: 'L4',
      recordId: '10028',
      definitionVersion: 1,
      status: 'running',
      currentNodeId: 'wf-dept',
      pendingOperation: null,
      startedBy: 'u-zhangsan',
      startedAt: '2026-12-15 09:25:00',
      endedAt: null,
    },
    definition: DEFINITION,
    nodes: [
      nodeEntry(START_NODE, 'done', {
        handlerNames: ['张三'],
        actionLabel: '提交',
        comment: '提交',
        arrivedAt: '2026-12-15 09:25:00',
        completedAt: '2026-12-15 09:25:00',
        durationText: '0秒',
      }),
      nodeEntry(DEPT_NODE, 'active', {
        handlerNames: ['孙七'],
        durationText: '1小时41分',
        arrivedAt: '2026-12-15 09:25:00',
        candidateCount: 2,
        modeLabel: '任意一人通过',
      }),
      nodeEntry(CONDITION_NODE, 'done'),
      nodeEntry(EQUIP_NODE, 'pending', {
        openToAll: true,
        candidateCount: null,
        modeLabel: '比例 60%',
      }),
    ],
    edges: [],
    records: RECORDS,
  };
}

function renderPage() {
  return render(
    <App>
      <MemoryRouter
        initialEntries={['/lowcode-engine/app/workflow/progress/L4/10028']}
      >
        <Routes>
          <Route
            path="/lowcode-engine/app/workflow/progress/:ledgerId/:recordId"
            element={<AppProgressPage />}
          />
        </Routes>
      </MemoryRouter>
    </App>,
  );
}

beforeEach(() => {
  __resetStoreForTest();
  jest.restoreAllMocks();
});

describe('APP 审批进度（Q05 验收 5.1.3）', () => {
  it('步骤条只列实际走过的节点与当前节点，不列未到达的待办理/未经过节点', async () => {
    jest
      .spyOn(ledgerService, 'getWorkflowDetail')
      .mockResolvedValue(detailFixture());

    renderPage();

    expect(await screen.findByText('1. 申请阶段')).toBeTruthy();
    expect(screen.getByText('2. 部门负责人审批')).toBeTruthy();
    expect(screen.queryByText('3. 设备部审批')).toBeNull();
    // 条件节点不单独成卡
    expect(screen.queryByText(/是否重大检修/)).toBeNull();
    expect(screen.getAllByText('已完成').length).toBeGreaterThan(0);
    expect(screen.getAllByText('办理中').length).toBeGreaterThan(0);
    expect(screen.queryByText('待办理')).toBeNull();
    expect(screen.queryByText('未经过')).toBeNull();
    expect(screen.getByText('任意一人通过')).toBeTruthy();
    expect(screen.getByText('节点耗时：0秒')).toBeTruthy();
    expect(screen.getByText('已耗时：1小时41分')).toBeTruthy();
    expect(screen.getByText('查看完整流程')).toBeTruthy();
  });

  it('当前节点四维度未配置（openToAll）时显示所有人可办理', async () => {
    const detail = detailFixture();
    detail.nodes = detail.nodes.map((item) =>
      item.node.id === DEPT_NODE.id
        ? { ...item, openToAll: true, candidateCount: null }
        : item,
    );
    jest.spyOn(ledgerService, 'getWorkflowDetail').mockResolvedValue(detail);

    renderPage();

    expect(await screen.findByText('所有人可办理')).toBeTruthy();
  });

  it('未到达与未经过的节点不出现在步骤条中', async () => {
    const detail = detailFixture();
    detail.nodes = detail.nodes.map((item) =>
      item.node.id === EQUIP_NODE.id
        ? { ...item, state: 'skipped' as const }
        : item,
    );
    jest.spyOn(ledgerService, 'getWorkflowDetail').mockResolvedValue(detail);

    renderPage();

    expect(await screen.findByText('2. 部门负责人审批')).toBeTruthy();
    expect(screen.queryByText(/设备部审批/)).toBeNull();
    expect(screen.queryByText('未经过')).toBeNull();
  });

  it('流转记录页签展示卡片字段，办理中/待办理的时间按规则显示「-」', async () => {
    jest
      .spyOn(ledgerService, 'getWorkflowDetail')
      .mockResolvedValue(detailFixture());

    renderPage();

    await screen.findByText('1. 申请阶段');
    fireEvent.click(screen.getByRole('tab', { name: '流转记录' }));
    expect(await screen.findByText('1. 申请阶段')).toBeTruthy();
    expect(await screen.findByText('2. 部门负责人审批')).toBeTruthy();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });

  it('可参与审批人员面板分页加载并按 userId 去重', async () => {
    jest
      .spyOn(ledgerService, 'getWorkflowDetail')
      .mockResolvedValue(detailFixture());
    const candidateCalls: Array<{ page: number }> = [];
    const listCandidates = jest
      .spyOn(ledgerService, 'listNodeCandidates')
      .mockImplementation(async (input): Promise<NodeCandidatePage> => {
        candidateCalls.push({ page: input.page });
        if (input.page === 1) {
          return {
            total: 3,
            openToAll: false,
            rows: [
              {
                userId: 'u-a',
                name: '王五',
                deptName: '生产运行部',
                postNames: ['区域负责人'],
              },
              {
                userId: 'u-b',
                name: '赵六',
                deptName: '安全管理部',
                postNames: ['安全主管'],
              },
            ],
          };
        }
        return {
          total: 3,
          openToAll: false,
          rows: [
            {
              userId: 'u-b',
              name: '赵六',
              deptName: '安全管理部',
              postNames: ['安全主管'],
            },
            {
              userId: 'u-c',
              name: '孙八',
              deptName: '设备管理部',
              postNames: ['设备主管'],
            },
          ],
        };
      });

    renderPage();

    await screen.findByText('2. 部门负责人审批');
    fireEvent.click(screen.getByRole('button', { name: '2 人 >' }));

    expect(
      await screen.findByText('部门负责人审批 · 可参与审批人员'),
    ).toBeTruthy();
    expect(await screen.findByText('王五')).toBeTruthy();
    expect(screen.getByText('生产运行部 · 区域负责人')).toBeTruthy();
    expect(screen.getAllByText('符合条件').length).toBeGreaterThanOrEqual(2);
    expect(candidateCalls[0].page).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: /往下滑动加载更多/ }));
    expect(await screen.findByText('孙八')).toBeTruthy();
    await waitFor(() => {
      expect(listCandidates).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, terminal: 'app' }),
      );
    });
    // 后一页重复的「赵六」不重复渲染
    expect(screen.getAllByText('赵六')).toHaveLength(1);
    expect(screen.getByText('孙八')).toBeTruthy();
    expect(screen.getByText('设备管理部 · 设备主管')).toBeTruthy();
  });

  it('多签节点与流转记录逐人显示姓名、签字时间与签名图，点签名图放大', async () => {
    const detail = detailFixture();
    const signatures = [
      {
        userId: 'u-sunqi',
        signerName: '孙七',
        image: 'data:image/png;base64,QQ',
        signedAt: '2026-12-17 10:00:00',
        method: 'face' as const,
      },
      {
        userId: 'u-wangwu',
        signerName: '王五',
        image: 'data:image/png;base64,WW',
        signedAt: '2026-12-17 10:01:00',
        method: 'nfc' as const,
      },
    ];
    detail.records = detail.records.map((row) =>
      row.seq === 2
        ? {
            ...row,
            state: 'done' as const,
            actionLabel: '同意',
            comment: '同意实施',
            completedAt: '2026-12-17 10:05:00',
            signatures,
          }
        : row,
    );
    jest.spyOn(ledgerService, 'getWorkflowDetail').mockResolvedValue(detail);

    renderPage();

    expect(await screen.findByText('2. 部门负责人审批')).toBeTruthy();
    expect(screen.getAllByText('孙七').length).toBeGreaterThan(0);
    expect(screen.getAllByText('王五').length).toBeGreaterThan(0);
    expect(screen.getByText('2026-12-17 10:00:00')).toBeTruthy();
    expect(screen.getByText('2026-12-17 10:01:00')).toBeTruthy();
    expect(
      screen.getAllByRole('img', { name: '孙七签字' }).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '查看孙七签字' }));
    expect(
      await screen.findByRole('dialog', { name: '签字预览' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭签字预览' }));

    fireEvent.click(screen.getByRole('tab', { name: '流转记录' }));
    expect(await screen.findByText('2. 部门负责人审批')).toBeTruthy();
    expect(screen.getAllByText('孙七').length).toBeGreaterThan(0);
    expect(screen.getByText('2026-12-17 10:00:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '查看王五签字' }));
    expect(
      await screen.findByRole('dialog', { name: '签字预览' }),
    ).toBeTruthy();
  });
});
