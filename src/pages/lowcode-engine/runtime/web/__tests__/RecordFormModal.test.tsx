import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import type { RuntimeMeta } from '../../../engine/serviceContract';
import {
  __resetStoreForTest,
  getState,
  updateState,
} from '../../../engine/store';
import type { LedgerRecord } from '../../../engine/types';

/**
 * 仓库 Jest 的 JSX 转换使用 classic runtime（依赖全局 React），
 * 组件文件本身不 import React，因此渲染前先补上全局 React 再动态载入。
 */
let RecordFormModal: typeof import('../RecordFormModal').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  RecordFormModal = jest.requireActual<{
    default: typeof RecordFormModal;
  }>('../RecordFormModal').default;
});

const CTX = { users: [], depts: [], currentVersion: 2 };
const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

let meta: RuntimeMeta;

function ctxFor(target: RuntimeMeta) {
  return { ...CTX, currentVersion: target.ledger.currentVersion };
}

function firstRecord(ledgerId: string): LedgerRecord {
  const record = getState().records.find(
    (item) => item.ledgerId === ledgerId && !item.deleted,
  );
  if (!record) {
    throw new Error(`种子缺少台账 ${ledgerId} 的记录`);
  }
  return record;
}

beforeEach(async () => {
  __resetStoreForTest();
  meta = await ledgerService.getRuntimeMeta('LDG0001', 'web');
});

describe('新增浮窗的校验定位（R2-C R-16、R-17、R-18）', () => {
  it('校验失败时提示错误数量，并把焦点移到第一个错误字段', async () => {
    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    fireEvent.click(screen.getByRole('button', { name: buttonName('保存') }));

    // 顶部汇总 + message 都提示错误数量。
    const hints = await screen.findAllByText(/未通过校验/);
    expect(hints.length).toBeGreaterThan(0);

    // 出错字段标 aria-invalid，且焦点落在该字段的控件上。
    await waitFor(() => {
      expect(document.querySelector('[aria-invalid="true"]')).not.toBeNull();
      const active = document.activeElement as HTMLElement | null;
      expect(active?.closest('[data-field-id]')).not.toBeNull();
    });
  });

  it('关闭时若无未保存输入，直接关闭', async () => {
    const onCancel = jest.fn();
    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={onCancel}
          onSaved={jest.fn()}
        />
      </App>,
    );
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('关闭时若有未保存输入，先确认再放弃（R-18）', async () => {
    const onCancel = jest.fn();
    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={onCancel}
          onSaved={jest.fn()}
        />
      </App>,
    );
    // label 与控件关联后可以直接按名称取到输入框。
    const input = screen.getByLabelText('巡检点名称') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '空压机A' } });
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    // antd 确认框的标题会渲染到两处（标题 + 说明），用 findAllByText。
    expect(
      (await screen.findAllByText('表单尚未保存，是否放弃本次输入？')).length,
    ).toBeGreaterThan(0);
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('新增浮窗的选择器默认值（FX3 第 1 节）', () => {
  const OBJECT_FIELD = 'fld-l1-analysis-object';

  /** 在 L1 正式版表单里加一个「分析对象」来源、带默认选项的选择器。 */
  function addAnalysisObjectField(): string {
    const item = getState().platform.businessData.analysisObject[0];
    if (!item) {
      throw new Error('种子缺少分析对象数据');
    }
    updateState((draft) => {
      const ledger = draft.ledgers.find((row) => row.id === 'L1');
      const version = ledger?.versions.find(
        (row) => row.version === ledger.currentVersion,
      );
      if (!version) {
        throw new Error('L1 没有正式版本');
      }
      version.snapshot.form.fields[OBJECT_FIELD] = {
        id: OBJECT_FIELD,
        type: 'select',
        name: '分析对象',
        status: 'enabled',
        pendingDelete: false,
        removedFromCanvas: false,
        required: false,
        widthRatio: 50,
        tipHtml: '',
        createdAt: '2026-12-12 09:00:00',
        binding: {
          kind: 'column',
          column: 'f_a10c24_1765000000000',
          columnStatus: 'ready',
        },
        sourceType: 'analysisObject',
        sourceId: null,
        customOptions: [],
        personRange: null,
        deptRange: null,
        selectMode: 'single',
        defaultOptionIds: [item.id],
        conditionalDefaults: [],
        logicRules: [],
        optionRules: [],
        valueDefault: { mode: 'manual', nodeId: null },
      };
      const group = version.snapshot.form.canvas.find(
        (node) => node.kind === 'group',
      );
      if (group && group.kind === 'group') {
        group.fieldIds.push(OBJECT_FIELD);
      }
    });
    return item.label;
  }

  it('业务数据到达后，分析对象的默认选项已带入新增表单', async () => {
    const label = addAnalysisObjectField();
    const nextMeta = await ledgerService.getRuntimeMeta('LDG0001', 'web');

    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={nextMeta}
          optionSources={[]}
          displayCtx={CTX}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );

    // 业务数据由浮窗异步读取，值来自 initialValues 的默认选项。
    expect(await screen.findByText(label, {}, { timeout: 5000 })).toBeTruthy();
  });
});

describe('浮窗容器与底部按钮栏（UX7）', () => {
  it('新增与编辑用居中 Modal，纯台账底部只有取消/保存', async () => {
    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0001"
          record={null}
          meta={meta}
          optionSources={[]}
          displayCtx={ctxFor(meta)}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(document.querySelector('.ant-modal')).not.toBeNull();
    expect(document.querySelector('.ant-drawer')).toBeNull();
    expect(
      screen.getByRole('button', { name: buttonName('取消') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('保存') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('暂存') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: buttonName('提交') }),
    ).toBeNull();
  });

  it('台账+审批流的新增浮窗底部有取消/暂存/提交', async () => {
    const approvalMeta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    render(
      <App>
        <RecordFormModal
          open
          mode="create"
          ledgerCode="LDG0004"
          record={null}
          meta={approvalMeta}
          optionSources={[]}
          displayCtx={ctxFor(approvalMeta)}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(
      screen.getByRole('button', { name: buttonName('取消') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('暂存') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('提交') }),
    ).toBeTruthy();
  });

  it('查看浮窗：纯台账不显示状态/当前节点/当前办理人，也没有进度等流程入口', async () => {
    const record = firstRecord(meta.ledger.id);
    render(
      <App>
        <RecordFormModal
          open
          mode="view"
          ledgerCode="LDG0001"
          record={record}
          meta={meta}
          optionSources={[]}
          displayCtx={ctxFor(meta)}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(document.querySelector('.ant-modal')).not.toBeNull();
    expect(
      screen.getByRole('button', { name: buttonName('关闭') }),
    ).toBeTruthy();
    expect(screen.queryByText('状态：')).toBeNull();
    expect(screen.queryByText('当前节点：')).toBeNull();
    expect(screen.queryByText('当前办理人：')).toBeNull();
    expect(
      screen.queryByRole('button', { name: buttonName('进度') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: buttonName('审批记录') }),
    ).toBeNull();
  });

  it('查看浮窗：无编辑权限时底部只有关闭，不显示编辑', async () => {
    const record = firstRecord(meta.ledger.id);
    const noEditMeta: RuntimeMeta = {
      ...meta,
      allowedOps: ['view'],
    };
    render(
      <App>
        <RecordFormModal
          open
          mode="view"
          ledgerCode="LDG0001"
          record={record}
          meta={noEditMeta}
          optionSources={[]}
          displayCtx={ctxFor(noEditMeta)}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(
      screen.getByRole('button', { name: buttonName('关闭') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('编辑') }),
    ).toBeNull();
  });

  it('查看浮窗：有编辑权限时显示编辑，点击后切到编辑表单与对应底部按钮栏', async () => {
    const record = firstRecord(meta.ledger.id);
    const editMeta: RuntimeMeta = {
      ...meta,
      allowedOps: ['view', 'edit'],
    };
    const onCancel = jest.fn();
    render(
      <App>
        <RecordFormModal
          open
          mode="view"
          ledgerCode="LDG0001"
          record={record}
          meta={editMeta}
          optionSources={[]}
          displayCtx={ctxFor(editMeta)}
          onCancel={onCancel}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(
      screen.getByRole('button', { name: buttonName('关闭') }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: buttonName('编辑') }));
    expect(await screen.findByText(/编辑.*记录/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('取消') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('保存') }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('关闭') }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: buttonName('取消') }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('查看浮窗：台账+审批流保留流程信息与「进度」', async () => {
    const approvalMeta = await ledgerService.getRuntimeMeta('LDG0004', 'web');
    const record = firstRecord(approvalMeta.ledger.id);
    render(
      <App>
        <RecordFormModal
          open
          mode="view"
          ledgerCode="LDG0004"
          record={record}
          meta={approvalMeta}
          optionSources={[]}
          displayCtx={ctxFor(approvalMeta)}
          onCancel={jest.fn()}
          onSaved={jest.fn()}
        />
      </App>,
    );
    expect(await screen.findByText('状态：')).toBeTruthy();
    expect(screen.getByText('当前节点：')).toBeTruthy();
    expect(screen.getByText('当前办理人：')).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: buttonName('进度') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('关闭') }),
    ).toBeTruthy();
  });
});
