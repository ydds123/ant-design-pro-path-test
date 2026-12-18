import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { deepClone } from '../../../engine/clone';
import { NODE_OPERATION_NAMES } from '../../../engine/rules/workflowOperations';
import { createSeedState } from '../../../engine/seed';
import type {
  ApprovalNode,
  NodeOperation,
  WorkflowConfig,
} from '../../../engine/types';

const buttonName = (text: string) =>
  new RegExp(
    `^${text
      .split('')
      .map((char) => `${char}\\s*`)
      .join('')}$`,
  );

let NodeOperationsModal: typeof import('../NodeOperationsModal').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  NodeOperationsModal = jest.requireActual<{
    default: typeof NodeOperationsModal;
  }>('../NodeOperationsModal').default;
});

const seed = createSeedState();
function seedSnapshot() {
  const snapshot = seed.ledgers.find((item) => item.id === 'L4')?.versions[0]
    ?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  return snapshot;
}
const l4Snapshot = seedSnapshot();

function approvalNode(id: string, name: string): ApprovalNode {
  return {
    id,
    kind: 'approval',
    name,
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [],
    fieldDefaults: [],
    operations: [],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'fixed', ids: ['u-lisi'] },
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
    },
    mode: 'any',
    ratio: null,
  };
}

function workflowWithNextLevels(): WorkflowConfig {
  const workflow = deepClone(l4Snapshot.workflow);
  // FX14 种子已带「终止审批」节点，本用例使用自己的 wf-term 夹具，先去掉种子节点与连线。
  workflow.nodes = workflow.nodes.filter(
    (node) => node.id !== 'wf-l4-terminate-approval',
  );
  workflow.edges = workflow.edges.filter(
    (edge) =>
      edge.sourceId !== 'wf-l4-terminate-approval' &&
      edge.targetId !== 'wf-l4-terminate-approval',
  );
  workflow.nodes.push(approvalNode('wf-term', '终止审批'));
  workflow.nodes.push(approvalNode('wf-other', '不相邻审批'));
  workflow.edges.push({
    id: 'e-dept-term',
    sourceId: 'wf-l4-dept',
    targetId: 'wf-term',
    condition: null,
    isDefault: false,
  });
  return workflow;
}

function workflowWithoutNextLevel(): WorkflowConfig {
  const workflow = deepClone(l4Snapshot.workflow);
  workflow.edges = workflow.edges.filter(
    (edge) => edge.sourceId !== 'wf-l4-dept',
  );
  return workflow;
}

function op(
  key: NodeOperation['key'],
  overrides: Partial<NodeOperation> = {},
): NodeOperation {
  return {
    key,
    label: NODE_OPERATION_NAMES[key],
    category: key === 'approve' || key === 'draft' ? 'primary' : 'other',
    effectAfterNodeId: null,
    ...overrides,
  };
}

function renderModal(
  operations: NodeOperation[],
  options: { workflow?: WorkflowConfig; onSave?: jest.Mock } = {},
) {
  const onSave = options.onSave ?? jest.fn();
  const workflow = options.workflow ?? workflowWithNextLevels();
  render(
    <NodeOperationsModal
      open
      nodeName="部门负责人审批"
      nodeId="wf-l4-dept"
      workflow={workflow}
      operations={operations}
      onCancel={jest.fn()}
      onSave={onSave}
    />,
  );
  return onSave;
}

describe('节点操作配置弹窗（契约 v2.3）', () => {
  it('标题、说明与操作行完整；说明取需求原文', async () => {
    renderModal([op('approve'), op('draft')]);
    expect(
      await screen.findByText('节点操作配置 · 部门负责人审批'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        '配置当前节点可执行的操作按钮：可选择操作类（主要操作/其他操作，一个节点最多两个主要操作，其余折叠到「更多」）；排在前面的主要操作显示为主按钮',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('textbox', { name: '审批按钮文案' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '删除操作：审批' })).toBeTruthy();
  });

  it('已有 2 个主要操作时其余行「主要操作」禁用并提示；改为其他后可以再选主要', async () => {
    const onSave = renderModal([op('approve'), op('draft'), op('back')]);
    const items = document.querySelectorAll('.lc-wf-op-item');
    expect(items).toHaveLength(3);
    const backRow = items[2] as HTMLElement;
    const backPrimary = within(backRow).getByRole('radio', {
      name: '主要操作',
    }) as HTMLInputElement;
    expect(backPrimary.disabled).toBe(true);
    fireEvent.mouseEnter(
      backPrimary.closest('label')?.parentElement ?? backPrimary,
    );
    expect(await screen.findByText('一个节点最多两个主要操作')).toBeTruthy();

    // 把「暂存」改成其他操作，主要操作空出 1 个名额
    const draftRow = items[1] as HTMLElement;
    fireEvent.click(within(draftRow).getByRole('radio', { name: '其他操作' }));
    expect(backPrimary.disabled).toBe(false);
    fireEvent.click(backPrimary);
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0] as NodeOperation[];
    expect(saved.map((item) => item.key)).toEqual(['approve', 'draft', 'back']);
    expect(saved[2].category).toBe('primary');
    expect(saved[1].category).toBe('other');
  });

  it('审批后生效只对转办、终止开放，其余开关禁用并提示', async () => {
    renderModal([
      op('approve'),
      op('draft'),
      op('transfer'),
      op('terminate'),
      op('back'),
    ]);
    const approveSwitch = screen.getByRole('switch', {
      name: '审批审批后生效',
    }) as HTMLButtonElement;
    const draftSwitch = screen.getByRole('switch', {
      name: '暂存审批后生效',
    }) as HTMLButtonElement;
    const backSwitch = screen.getByRole('switch', {
      name: '退回审批后生效',
    }) as HTMLButtonElement;
    const transferSwitch = screen.getByRole('switch', {
      name: '转办审批后生效',
    }) as HTMLButtonElement;
    const terminateSwitch = screen.getByRole('switch', {
      name: '终止审批后生效',
    }) as HTMLButtonElement;
    expect(approveSwitch.disabled).toBe(true);
    expect(draftSwitch.disabled).toBe(true);
    expect(backSwitch.disabled).toBe(true);
    expect(transferSwitch.disabled).toBe(false);
    expect(terminateSwitch.disabled).toBe(false);
    fireEvent.mouseEnter(approveSwitch.parentElement ?? approveSwitch);
    expect(await screen.findByText('该操作不支持审批后生效')).toBeTruthy();
  });

  it('下拉只列出当前节点的下一级节点，格式为「节点名称-节点类型」', async () => {
    const onSave = renderModal([op('approve'), op('draft'), op('terminate')]);
    const terminateSwitch = screen.getByRole('switch', {
      name: '终止审批后生效',
    });
    fireEvent.click(terminateSwitch);
    const select = await screen.findByRole('combobox', {
      name: '终止审批后生效节点',
    });
    fireEvent.mouseDown(select);
    expect(await screen.findByText('终止审批-审批节点')).toBeTruthy();
    expect(screen.getByText('是否重大检修-条件节点')).toBeTruthy();
    expect(screen.queryByText('不相邻审批-审批节点')).toBeNull();
    expect(screen.queryByText('设备部审批-审批节点')).toBeNull();

    fireEvent.click(screen.getByText('终止审批-审批节点'));
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    const saved = onSave.mock.calls[0][0] as NodeOperation[];
    const terminate = saved.find((item) => item.key === 'terminate');
    expect(terminate?.effectAfterNodeId).toBe('wf-term');
  });

  it('当前节点没有下一级节点时审批后生效开关禁用', async () => {
    renderModal([op('approve'), op('draft'), op('terminate')], {
      workflow: workflowWithoutNextLevel(),
    });
    const terminateSwitch = screen.getByRole('switch', {
      name: '终止审批后生效',
    }) as HTMLButtonElement;
    expect(terminateSwitch.disabled).toBe(true);
    fireEvent.mouseEnter(terminateSwitch.parentElement ?? terminateSwitch);
    expect(
      await screen.findByText('当前节点没有可选的下一级节点'),
    ).toBeTruthy();
  });

  it('新增操作只列出未选操作；主要操作已满 2 个时按其他加入', async () => {
    const onSave = renderModal([
      op('draft'),
      op('back', { category: 'primary' }),
    ]);
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('新增操作') }),
    );
    expect(await screen.findByRole('menuitem', { name: '审批' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: '终止' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: '暂存' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: '退回' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: '审批' }));
    expect(
      await screen.findByRole('textbox', { name: '审批按钮文案' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    const saved = onSave.mock.calls[0][0] as NodeOperation[];
    const approve = saved.find((item) => item.key === 'approve');
    expect(approve?.category).toBe('other');
    expect(approve?.label).toBe('审批');
  });

  it('新增审批/暂存且主要操作未满时默认按主要加入', async () => {
    const onSave = renderModal([op('approve')]);
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('新增操作') }),
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: '暂存' }));
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    const saved = onSave.mock.calls[0][0] as NodeOperation[];
    expect(saved.find((item) => item.key === 'draft')?.category).toBe(
      'primary',
    );
  });

  it('确定时就地校验按钮文案与审批后生效，不调用保存', async () => {
    const onSave = renderModal([op('approve'), op('draft'), op('terminate')]);
    const labelInput = screen.getByRole('textbox', {
      name: '审批按钮文案',
    });
    fireEvent.change(labelInput, { target: { value: '一二三四五六七' } });
    fireEvent.click(screen.getByRole('switch', { name: '终止审批后生效' }));
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText('按钮文案需为 1–6 个字')).toBeTruthy();
    expect(await screen.findByText('请选择审批后生效的节点')).toBeTruthy();
    expect(document.querySelector('.ant-notification')).toBeNull();

    // 清空文案同样报错
    fireEvent.change(labelInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText('按钮文案需为 1–6 个字')).toBeTruthy();
  });
});
