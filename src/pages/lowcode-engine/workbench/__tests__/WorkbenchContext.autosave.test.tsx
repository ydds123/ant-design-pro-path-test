import { act, render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { createEmptySnapshot } from '../../engine/rules/draftDefaults';
import { ledgerService } from '../../engine/service';
import type { SaveDraftResult } from '../../engine/serviceContract';
import type { LedgerFunction } from '../../engine/types';
import {
  useWorkbench,
  type WorkbenchContextValue,
  WorkbenchProvider,
} from '../WorkbenchContext';

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
});

const LEDGER: LedgerFunction = {
  id: 'L1',
  code: 'LDG0001',
  status: 'active',
  deletedAt: null,
  createdAt: '2026-12-17 09:00:00',
  tableStatus: 'ready',
  draft: null,
  draftRev: 1,
  currentVersion: 1,
  versions: [],
  registeredMenuIds: {},
  registeredButtons: {},
};

function Probe({
  holder,
}: {
  holder: { current: WorkbenchContextValue | null };
}) {
  const ctx = useWorkbench();
  holder.current = ctx;
  return (
    <div>
      <span data-testid="name">{ctx.snapshot.menu.name}</span>
      <span data-testid="dirty">{String(ctx.dirty)}</span>
      <span data-testid="draftRev">{String(ctx.draftRev)}</span>
    </div>
  );
}

function renderProvider() {
  const holder: { current: WorkbenchContextValue | null } = { current: null };
  render(
    <App>
      <WorkbenchProvider
        mode="edit"
        ledger={LEDGER}
        snapshot={createEmptySnapshot(null)}
        draftRev={1}
        gotoTab={() => {}}
        onFirstSave={() => {}}
        onLedgerChange={() => {}}
        getCurrentTab={() => 'list'}
      >
        <Probe holder={holder} />
      </WorkbenchProvider>
    </App>,
  );
  if (!holder.current) {
    throw new Error('WorkbenchContext 未渲染');
  }
  return holder;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('FX12 自动保存竞态：返回早于当前编辑时不回写表单', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('保存返回时已有更新编辑，保留新编辑且 dirty 仍为 true；下一次保存应用最新结果', async () => {
    const pending = deferred<SaveDraftResult>();
    const saveSpy = jest
      .spyOn(ledgerService, 'saveDraft')
      .mockReturnValueOnce(pending.promise)
      .mockImplementationOnce(async (input) => ({
        ledger: {
          ...LEDGER,
          draft: JSON.parse(JSON.stringify(input.snapshot)),
          draftRev: input.baseDraftRev + 1,
        },
        tableCreated: 'none',
        warnings: [],
      }));
    const holder = renderProvider();

    act(() => {
      holder.current?.updateSnapshot((draft) => {
        draft.menu.name = '第一次编辑';
      });
    });
    expect(screen.getByTestId('name').textContent).toBe('第一次编辑');
    expect(screen.getByTestId('dirty').textContent).toBe('true');

    let firstSave: Promise<SaveDraftResult | null> = Promise.resolve(null);
    act(() => {
      firstSave = holder.current!.saveDraft({ silent: true });
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // 保存请求发出后，用户继续修改。
    act(() => {
      holder.current?.updateSnapshot((draft) => {
        draft.menu.name = '第二次编辑（更新）';
      });
    });

    // 旧请求的返回带着第一次编辑的快照：不能覆盖当前的新编辑。
    await act(async () => {
      pending.resolve({
        ledger: {
          ...LEDGER,
          draft: {
            ...createEmptySnapshot(null),
            menu: {
              ...createEmptySnapshot(null).menu,
              name: '第一次编辑',
            },
          },
          draftRev: 2,
        },
        tableCreated: 'none',
        warnings: [],
      });
      await firstSave;
    });
    expect(screen.getByTestId('name').textContent).toBe('第二次编辑（更新）');
    expect(screen.getByTestId('dirty').textContent).toBe('true');
    expect(screen.getByTestId('draftRev').textContent).toBe('2');

    // 下一次保存应用最新编辑结果，dirty 清零。
    await act(async () => {
      await holder.current!.saveDraft({ silent: true });
    });
    expect(saveSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('name').textContent).toBe('第二次编辑（更新）');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    expect(screen.getByTestId('draftRev').textContent).toBe('3');
  });

  it('保存返回时没有新编辑，正常回写并同步 savedSnapshot', async () => {
    jest
      .spyOn(ledgerService, 'saveDraft')
      .mockImplementation(async (input) => ({
        ledger: {
          ...LEDGER,
          draft: JSON.parse(JSON.stringify(input.snapshot)),
          draftRev: input.baseDraftRev + 1,
        },
        tableCreated: 'none',
        warnings: [],
      }));
    const holder = renderProvider();
    act(() => {
      holder.current?.updateSnapshot((draft) => {
        draft.menu.name = '唯一编辑';
      });
    });
    await act(async () => {
      await holder.current!.saveDraft({ silent: true });
    });
    expect(screen.getByTestId('name').textContent).toBe('唯一编辑');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    expect(screen.getByTestId('draftRev').textContent).toBe('2');
  });
});
