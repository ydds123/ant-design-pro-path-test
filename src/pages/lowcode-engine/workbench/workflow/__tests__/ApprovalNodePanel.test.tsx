import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from 'antd';
import React, { useState } from 'react';
import { deepClone } from '../../../engine/clone';
import { createSeedState } from '../../../engine/seed';
import type {
  ApprovalNode,
  FormConfig,
  WorkflowConfig,
} from '../../../engine/types';
import FieldPermissionModal from '../FieldPermissionModal';
import type { WorkflowPlatformData } from '../platform';

const buttonName = (text: string) =>
  new RegExp(
    `^${text
      .split('')
      .map((char) => `${char}\\s*`)
      .join('')}$`,
  );

let ApprovalNodePanel: typeof import('../ApprovalNodePanel').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  ApprovalNodePanel = jest.requireActual<{
    default: typeof ApprovalNodePanel;
  }>('../ApprovalNodePanel').default;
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
const EMPTY_SPEC = {
  users: { source: 'none' as const },
  depts: { source: 'none' as const },
  posts: { source: 'none' as const },
  roles: { source: 'none' as const },
};

const PLATFORM: WorkflowPlatformData = {
  optionSources: seed.platform.optionSources,
  businessData: seed.platform.businessData,
  depts: seed.platform.depts,
  users: seed.platform.users,
  roles: seed.platform.roles,
  posts: seed.platform.posts,
};

function makeWorkflow(
  mutateNode?: (node: ApprovalNode) => void,
): WorkflowConfig {
  const workflow = deepClone(l4Snapshot.workflow);
  const node = workflow.nodes.find(
    (item): item is ApprovalNode =>
      item.id === 'wf-l4-dept' && item.kind === 'approval',
  );
  if (!node) {
    throw new Error('缺少 wf-l4-dept');
  }
  mutateNode?.(node);
  return workflow;
}

function Harness({ workflow }: { workflow: WorkflowConfig }) {
  const [current, setCurrent] = useState(workflow);
  const form = l4Snapshot.form as FormConfig;
  const node = current.nodes.find(
    (item): item is ApprovalNode =>
      item.id === 'wf-l4-dept' && item.kind === 'approval',
  );
  if (!node) {
    return null;
  }
  return (
    <App>
      <ApprovalNodePanel
        node={node}
        workflow={current}
        form={form}
        platform={PLATFORM}
        patchWorkflow={(mutator) => {
          setCurrent((previous) => {
            const next = deepClone(previous);
            mutator(next);
            return next;
          });
        }}
        renameNode={jest.fn()}
        onOpenPermissions={jest.fn()}
        onOpenOperations={jest.fn()}
        onOpenDefaults={jest.fn()}
      />
      <pre data-testid="sign-json">{JSON.stringify(node.sign)}</pre>
    </App>
  );
}

function signOf(): ApprovalNode['sign'] {
  const raw = screen.getByTestId('sign-json').textContent ?? '{}';
  return JSON.parse(raw) as ApprovalNode['sign'];
}

describe('签字人员区块（契约 v2.3）', () => {
  it('需要签字默认关闭；开启后显示签字方式与单签/多签，默认不限签字单签', async () => {
    render(<Harness workflow={makeWorkflow()} />);
    expect(screen.queryByText('签字方式')).toBeNull();
    expect(screen.queryByText('单签/多签')).toBeNull();
    const requiredSwitch = screen.getByRole('switch', { name: '需要签字' });
    fireEvent.click(requiredSwitch);
    expect(await screen.findByText('签字方式')).toBeTruthy();
    expect(screen.getByText('单签/多签')).toBeTruthy();
    expect(screen.getByRole('button', { name: '签字方式说明' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '单签/多签说明' })).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: '不限签字' }).hasAttribute('checked'),
    ).toBe(true);
    expect(
      screen.getByRole('radio', { name: '单签' }).hasAttribute('checked'),
    ).toBe(true);
    expect(signOf()).toEqual({
      required: true,
      scope: 'any',
      signers: EMPTY_SPEC,
      multiple: false,
    });
  });

  it('指定签字显示四维度配置，可引用表单字段并选择多签；关闭需要签字后回到默认值', async () => {
    render(<Harness workflow={makeWorkflow()} />);
    fireEvent.click(screen.getByRole('switch', { name: '需要签字' }));
    fireEvent.click(await screen.findByRole('radio', { name: '指定签字' }));
    expect(signOf().scope).toBe('designated');
    const signSection = screen
      .getByText('签字人员')
      .closest('.lc-wf-panel-section') as HTMLElement;
    expect(await within(signSection).findByText('按人员')).toBeTruthy();
    expect(within(signSection).getByText('按部门')).toBeTruthy();
    expect(within(signSection).getByText('按岗位')).toBeTruthy();
    expect(within(signSection).getByText('按角色')).toBeTruthy();

    const formFieldRadios = within(signSection).getAllByRole('radio', {
      name: /引用表单字段/,
    });
    fireEvent.click(formFieldRadios[0]);
    const select = await within(signSection).findByRole('combobox', {
      name: '引用表单字段（人员）',
    });
    fireEvent.mouseDown(select);
    const options = await screen.findAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    fireEvent.click(options[0]);
    expect(signOf().signers.users.source).toBe('formField');

    fireEvent.click(screen.getByRole('radio', { name: '多签' }));
    expect(signOf().multiple).toBe(true);

    // 关闭需要签字：清空签字方式、签字人与单签/多签
    fireEvent.click(screen.getByRole('switch', { name: '需要签字' }));
    expect(signOf()).toEqual({
      required: false,
      scope: 'any',
      signers: EMPTY_SPEC,
      multiple: false,
    });
    expect(screen.queryByText('签字方式')).toBeNull();
    expect(screen.queryByText('单签/多签')).toBeNull();

    // 再次打开回到默认值
    fireEvent.click(screen.getByRole('switch', { name: '需要签字' }));
    expect(await screen.findByText('签字方式')).toBeTruthy();
    expect(signOf()).toEqual({
      required: true,
      scope: 'any',
      signers: EMPTY_SPEC,
      multiple: false,
    });
    expect(
      screen.getByRole('radio', { name: '不限签字' }).hasAttribute('checked'),
    ).toBe(true);
    expect(
      screen.getByRole('radio', { name: '单签' }).hasAttribute('checked'),
    ).toBe(true);
    expect(
      within(
        screen
          .getByText('签字人员')
          .closest('.lc-wf-panel-section') as HTMLElement,
      ).queryByText('按人员'),
    ).toBeNull();
  });

  it('节点操作配置与表单内容入口按配置标记显示待配置 / 已配置', async () => {
    const { unmount } = render(
      <Harness
        workflow={makeWorkflow((node) => {
          node.operationsConfigured = false;
          node.fieldPermissionsConfigured = false;
        })}
      />,
    );
    expect(
      screen.getByRole('button', { name: '配置节点操作：待配置' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '配置表单内容：待配置' }),
    ).toBeTruthy();
    unmount();

    render(
      <Harness
        workflow={makeWorkflow((node) => {
          node.operationsConfigured = true;
          node.fieldPermissionsConfigured = true;
        })}
      />,
    );
    expect(
      screen.getByRole('button', { name: '配置节点操作：已配置' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '配置表单内容：已配置' }),
    ).toBeTruthy();
  });

  it('表单内容弹窗点确定触发 onConfirm', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <FieldPermissionModal
        open
        form={l4Snapshot.form}
        permissions={[]}
        categoryFieldId={null}
        nodeName="部门负责人审批"
        onCancel={onCancel}
        onChange={jest.fn()}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
