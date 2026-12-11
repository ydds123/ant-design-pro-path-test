import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { DisplayCtx } from '../../../engine/rules/fieldDisplay';
import { ledgerService } from '../../../engine/service';
import {
  __resetStoreForTest,
  getState,
  updateState,
} from '../../../engine/store';
import type {
  CustomTableField as CustomTableFieldConfig,
  LedgerRecord,
} from '../../../engine/types';
import { CustomTableFieldView } from '../CustomTableField';

const FIELD: CustomTableFieldConfig = {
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
      batchEditable: false,
      removed: false,
    },
  ],
  presetRows: [],
};

const CTX: DisplayCtx = { users: [], depts: [], currentVersion: 2 };

const buttonName = (text: string) =>
  new RegExp(`^${text.split('').join('\\s*')}$`);

/** 在种子数据上补一个自定义表格字段：走真实 ledgerService，避免 jest.mock。 */
function prepareFixture(): { record: LedgerRecord } {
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
  });
  return { record };
}

function renderField(record: LedgerRecord, terminal?: 'web' | 'app') {
  return render(
    <App>
      <MemoryRouter initialEntries={['/lowcode-engine/ledger/LDG0001']}>
        <Routes>
          <Route
            path="/lowcode-engine/ledger/:code"
            element={
              <CustomTableFieldView
                field={FIELD}
                value={undefined}
                record={record}
                ctx={CTX}
                terminal={terminal}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </App>,
  );
}

async function openDetail() {
  fireEvent.click(screen.getByRole('button', { name: buttonName('查看明细') }));
  await screen.findByText('检查项目明细');
}

let record: LedgerRecord;

beforeEach(() => {
  ({ record } = prepareFixture());
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('CustomTableField 按端判断明细权限（FX2）', () => {
  it('APP 端按 app 的运行元信息判断，可编辑时有编辑入口', async () => {
    const spy = jest.spyOn(ledgerService, 'getRuntimeMeta');
    renderField(record, 'app');
    await openDetail();
    expect(spy).toHaveBeenCalledWith('LDG0001', 'app');
    expect(
      await screen.findByRole('button', { name: buttonName('新增行') }),
    ).toBeTruthy();
  });

  it('Web 端按 web 的运行元信息判断，可编辑时有编辑入口', async () => {
    const spy = jest.spyOn(ledgerService, 'getRuntimeMeta');
    renderField(record);
    await openDetail();
    expect(spy).toHaveBeenCalledWith('LDG0001', 'web');
    expect(
      await screen.findByRole('button', { name: buttonName('新增行') }),
    ).toBeTruthy();
  });

  it('APP 端只读用户（王五）没有编辑入口', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-wangwu';
    });
    renderField(record, 'app');
    await openDetail();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: buttonName('新增行') }),
      ).toBeNull();
    });
    expect(
      screen.queryByRole('button', { name: buttonName('保存') }),
    ).toBeNull();
  });
});

describe('「查看明细」按钮的 APP 触控尺寸（R2-D A-03）', () => {
  it('APP 端高度 44px', () => {
    renderField(record, 'app');
    const button = screen.getByRole('button', { name: buttonName('查看明细') });
    expect(button.style.height).toBe('44px');
  });

  it('Web 端保持 antd 默认外观（不设置行内高度）', () => {
    renderField(record);
    const button = screen.getByRole('button', { name: buttonName('查看明细') });
    expect(button.style.height).toBe('');
  });
});
