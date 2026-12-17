import { render, screen } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import {
  createField,
  createSystemField,
} from '../../engine/rules/fieldFactory';
import type {
  ConfigSnapshot,
  ListConfig,
  MenuConfig,
} from '../../engine/types';
import { normalizeSnapshot } from '../normalizeSnapshot';
import { useWorkbench, WorkbenchProvider } from '../WorkbenchContext';

const NOW = '2026-12-10 10:00:00';

const MENU: MenuConfig = {
  name: '设备管理',
  status: 'normal',
  supportApp: false,
  webParentId: null,
  appParentId: null,
  webIcon: null,
  appIcon: null,
  involveApproval: false,
};

const LIST: ListConfig = {
  columns: [],
  filters: [],
  pageSize: 10,
  fixFirstColumn: false,
  defaultSort: { ref: { kind: 'system', key: 'createTime' }, order: 'desc' },
  toolbarOps: [
    { key: 'add', enabled: true },
    { key: 'batchEdit', enabled: false },
  ],
  rowOps: [
    { key: 'view', enabled: true },
    { key: 'edit', enabled: true },
    { key: 'delete', enabled: false },
  ],
  batchWhitelist: { web: [], app: [] },
  category: null,
};

/** 旧草稿：绘制表格被放进分组，普通字段被独立放置（都应被静默归一）。 */
function legacySnapshot(): ConfigSnapshot {
  const table = createField('customTable', {
    id: 'fld-table',
    name: '明细',
    now: NOW,
  });
  const text = createField('text', { id: 'fld-text', name: '名称', now: NOW });
  const orphan = createField('text', {
    id: 'fld-orphan',
    name: '备注',
    now: NOW,
  });
  return {
    menu: MENU,
    form: {
      canvas: [
        {
          kind: 'group',
          id: 'grp-basic',
          name: '基本信息',
          fieldIds: ['fld-table', 'fld-text'],
        },
        { kind: 'standalone', fieldId: 'fld-orphan' },
      ],
      fields: {
        'fld-table': table,
        'fld-text': text,
        'fld-orphan': orphan,
      },
    },
    list: LIST,
    workflow: {
      statusSourceId: 'os-wf-status',
      actionStatus: {
        back: 'oi-wf-rejected',
        withdraw: 'oi-wf-withdrawn',
        terminate: 'oi-wf-terminated',
      },
      document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
      nodes: [],
      edges: [],
    },
  };
}

function DirtyProbe() {
  const { dirty } = useWorkbench();
  return <span data-testid="dirty">{String(dirty)}</span>;
}

describe('载入旧草稿静默归一（R2 裁定）', () => {
  it('把分组内的自定义表格移出，并把独立普通字段归入基本信息组', () => {
    const next = normalizeSnapshot(legacySnapshot());
    expect(next.form.canvas).toHaveLength(2);
    const group = next.form.canvas[0];
    expect(group.kind).toBe('group');
    if (group.kind === 'group') {
      expect(group.fieldIds).toEqual(['fld-text', 'fld-orphan']);
    }
    const standalone = next.form.canvas[1];
    expect(standalone).toEqual({ kind: 'standalone', fieldId: 'fld-table' });
  });

  it('归一结果幂等，不改变字段本身', () => {
    const once = normalizeSnapshot(legacySnapshot());
    const twice = normalizeSnapshot(once);
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
    expect(twice.form.fields['fld-table'].name).toBe('明细');
  });

  it('历史系统字段默认名「版本」「最近更新时间」归一到「数据版本」「最近编辑时间」，自定义名保留', () => {
    const snapshot = legacySnapshot();
    snapshot.form.fields['fld-version'] = {
      ...createSystemField('version', { id: 'fld-version', now: NOW }),
      name: '版本',
    };
    snapshot.form.fields['fld-update'] = {
      ...createSystemField('updateTime', { id: 'fld-update', now: NOW }),
      name: '最近更新时间',
    };
    snapshot.form.fields['fld-custom'] = {
      ...createSystemField('version', { id: 'fld-custom', now: NOW }),
      name: '自定义版本名',
    };
    const next = normalizeSnapshot(snapshot);
    expect(next.form.fields['fld-version'].name).toBe('数据版本');
    expect(next.form.fields['fld-update'].name).toBe('最近编辑时间');
    expect(next.form.fields['fld-custom'].name).toBe('自定义版本名');
  });

  it('工作台载入后 snapshot 与 savedSnapshot 同为归一结果，不显示未保存', () => {
    render(
      <App>
        <WorkbenchProvider
          mode="edit"
          ledger={null}
          snapshot={legacySnapshot()}
          draftRev={1}
          gotoTab={() => {}}
          onFirstSave={() => {}}
          onLedgerChange={() => {}}
          getCurrentTab={() => 'form'}
        >
          <DirtyProbe />
        </WorkbenchProvider>
      </App>,
    );
    expect(screen.getByTestId('dirty').textContent).toBe('false');
  });
});
