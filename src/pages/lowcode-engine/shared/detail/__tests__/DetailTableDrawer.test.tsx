import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { ledgerService } from '../../../engine/service';
import {
  __resetStoreForTest,
  getState,
  updateState,
} from '../../../engine/store';
import type { CustomTableField, DetailRow, ID } from '../../../engine/types';
import DetailTableDrawer, {
  APP_PHONE_CONTENT_ID,
  type DetailTableDrawerProps,
} from '../DetailTableDrawer';

const FIELD: CustomTableField = {
  id: 'fld-detail',
  name: '检查项目',
  type: 'customTable',
  status: 'enabled',
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 100,
  tipHtml: '',
  createdAt: '2026-12-01 09:00:00',
  binding: { kind: 'none' },
  columns: [
    {
      id: 'col-name',
      name: '项目',
      type: 'text',
      appPosition: 'detail',
      required: false,
      editable: true,
      batchEditable: true,
      removed: false,
    },
  ],
  presetRows: [],
};

const ROW: DetailRow = {
  id: 'detail-1',
  recordId: '10001',
  fieldId: 'fld-detail',
  cells: { 'col-name': '消防栓' },
  order: 0,
  deleted: false,
  updatedAt: '2026-12-01 09:00:00',
};

/** 中文按钮名可能被 antd 插入空格（如「保 存」），统一用宽松正则匹配。 */
const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

/**
 * 在种子数据上补一个自定义表格字段与其明细行：
 * 走真实 ledgerService，避免 jest.mock 触发 Jest 的 babel 转换分支。
 */
function prepareFixture(): { recordId: ID } {
  __resetStoreForTest();
  const seeded = getState();
  const ledger = seeded.ledgers.find((item) => item.code === 'LDG0001');
  if (!ledger) {
    throw new Error('种子数据缺少 LDG0001');
  }
  const record = seeded.records.find(
    (item) => item.ledgerId === ledger.id && !item.deleted,
  );
  if (!record) {
    throw new Error('种子数据缺少 LDG0001 记录');
  }
  updateState((draft) => {
    const target = draft.ledgers.find((item) => item.id === ledger.id);
    const version = target?.versions.find(
      (item) => item.version === target.currentVersion,
    );
    if (!target || !version) {
      throw new Error('正式版本缺失');
    }
    version.snapshot.form.fields[FIELD.id] = FIELD;
    draft.detailRows.push({ ...ROW, recordId: record.id });
  });
  return { recordId: record.id };
}

let recordId: ID = '10001';

function renderDrawer(props: Partial<DetailTableDrawerProps> = {}) {
  return render(
    <App>
      <DetailTableDrawer
        open
        field={FIELD}
        recordId={recordId}
        allowEdit={false}
        onClose={jest.fn()}
        {...props}
      />
    </App>,
  );
}

beforeEach(() => {
  recordId = prepareFixture().recordId;
});

describe('DetailTableDrawer 编辑权限（FX2）', () => {
  it('allowEdit=false 时没有新增、删除、保存', async () => {
    renderDrawer({ allowEdit: false });
    expect(await screen.findByText('消防栓')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: buttonName('新增行') }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: buttonName('保存') }),
    ).toBeNull();
    expect(screen.queryByText('删除')).toBeNull();
  });

  it('allowEdit=true 时恢复新增、删除、保存', async () => {
    renderDrawer({ allowEdit: true });
    expect(await screen.findByDisplayValue('消防栓')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('新增行') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: buttonName('保存') }),
    ).toBeTruthy();
    expect(screen.getByText('删除')).toBeTruthy();
  });

  it('terminal=app 时抽屉用 getContainer 渲染到手机外框内容区', async () => {
    const host = document.createElement('div');
    host.id = APP_PHONE_CONTENT_ID;
    document.body.appendChild(host);
    try {
      renderDrawer({ terminal: 'app', allowEdit: false });
      expect(await screen.findByText('消防栓')).toBeTruthy();
      await waitFor(() => {
        expect(host.querySelector('.ant-drawer')).not.toBeNull();
      });
      const root = host.querySelector('.ant-drawer') as HTMLElement;
      expect(root.style.position).toBe('absolute');
    } finally {
      host.remove();
    }
  });
});

describe('明细三态与批改（R2-C R-23、R-24）', () => {
  afterEach(async () => {
    await ledgerService.demoSetFaults([]);
  });

  it('读取失败时「新增行」「批量修改」禁用，「重新加载」可用', async () => {
    await ledgerService.demoSetFaults([
      {
        id: 'fault-detail-read',
        op: 'listDetailRows',
        mode: 'fail',
        message: '模拟明细读取失败',
        once: false,
      },
    ]);
    renderDrawer({ allowEdit: true });
    expect(await screen.findByText('明细加载失败，请重新加载')).toBeTruthy();
    const addButton = screen.getByRole('button', {
      name: buttonName('新增行'),
    }) as HTMLButtonElement;
    expect(addButton.disabled).toBe(true);
    const batchButton = screen.getByRole('button', {
      name: buttonName('批量修改'),
    }) as HTMLButtonElement;
    expect(batchButton.disabled).toBe(true);
    const reloadButton = screen.getByRole('button', {
      name: buttonName('重新加载'),
    }) as HTMLButtonElement;
    expect(reloadButton.disabled).toBe(false);
  });

  it('删除已选明细行后清空选择集，批改提示先选择（R-24）', async () => {
    renderDrawer({ allowEdit: true });
    expect(await screen.findByDisplayValue('消防栓')).toBeTruthy();
    const [rowCheckbox] = screen.getAllByRole('checkbox');
    fireEvent.click(rowCheckbox);
    fireEvent.click(screen.getByText('删除'));
    fireEvent.click(screen.getByRole('button', { name: buttonName('确定') }));
    await waitFor(() => {
      expect(screen.queryByDisplayValue('消防栓')).toBeNull();
    });
    fireEvent.click(
      screen.getByRole('button', { name: buttonName('批量修改') }),
    );
    expect(await screen.findByText('请先选择记录')).toBeTruthy();
  });
});
