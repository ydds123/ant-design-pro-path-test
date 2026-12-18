import { render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import { deepClone } from '../../../engine/clone';
import { createSeedState } from '../../../engine/seed';
import { ledgerService } from '../../../engine/service';
import type { ConfigSnapshot, LedgerFunction } from '../../../engine/types';
import { WorkbenchProvider } from '../../WorkbenchContext';

let MenuConfigTabComponent: typeof import('../MenuConfigTab').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  MenuConfigTabComponent = jest.requireActual<{
    default: typeof MenuConfigTabComponent;
  }>('../MenuConfigTab').default;
});

const seed = createSeedState();

function l4Snapshot(): { snapshot: ConfigSnapshot; ledger: LedgerFunction } {
  const ledger = seed.ledgers.find((item) => item.id === 'L4');
  if (!ledger) {
    throw new Error('种子缺少 L4');
  }
  const snapshot = deepClone(ledger.versions[0].snapshot);
  snapshot.menu.involveApproval = true;
  snapshot.workflow = {
    ...snapshot.workflow,
    statusSourceId: 'os-wf-status',
  };
  return { snapshot, ledger: deepClone(ledger) };
}

describe('UX8 菜单配置排版：「是否涉及审批」挪到「菜单名称」下一行', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('「是否涉及审批」位于「菜单名称」的下一行，仍在原定位锚点内', async () => {
    jest
      .spyOn(ledgerService, 'listMenus')
      .mockResolvedValue(seed.platform.menus);
    jest
      .spyOn(ledgerService, 'listIcons')
      .mockResolvedValue(seed.platform.icons);
    jest
      .spyOn(ledgerService, 'listOptionSources')
      .mockResolvedValue(seed.platform.optionSources);
    const { snapshot, ledger } = l4Snapshot();
    render(
      <App>
        <WorkbenchProvider
          mode="edit"
          ledger={ledger}
          snapshot={snapshot}
          draftRev={ledger.draftRev}
          gotoTab={jest.fn()}
          onFirstSave={jest.fn()}
          onLedgerChange={jest.fn()}
          getCurrentTab={() => 'menu'}
        >
          <MenuConfigTabComponent
            inlineCreate={false}
            inlineWebParentId={null}
          />
        </WorkbenchProvider>
      </App>,
    );

    const nameInput = document.getElementById('menu-name');
    expect(nameInput).toBeTruthy();
    const nameRow = nameInput?.closest('.ant-row');
    const anchor = document.getElementById('menu-involve-approval');
    const involveRow = anchor?.closest('.ant-row');
    if (!nameInput || !nameRow || !anchor || !involveRow) {
      throw new Error('缺少菜单名称或是否涉及审批字段');
    }
    expect(involveRow).not.toBe(nameRow);
    expect(
      Boolean(
        nameRow.compareDocumentPosition(involveRow) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    // 同一列宽下「菜单名称」的控件与「是否涉及审批」上下对齐
    const nameCol = nameInput?.closest('.ant-col');
    const involveCol = anchor?.closest('.ant-col');
    expect(nameCol?.className).toBe(involveCol?.className);
    expect(
      await screen.findByRole('combobox', { name: '状态字典' }),
    ).toBeTruthy();
  });
});
