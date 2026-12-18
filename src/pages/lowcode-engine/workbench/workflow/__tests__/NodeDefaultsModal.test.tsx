import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import React from 'react';
import type {
  ApprovalNode,
  FormConfig,
  TextField,
} from '../../../engine/types';

const buttonName = (text: string) =>
  new RegExp(
    `^${text
      .split('')
      .map((char) => `${char}\\s*`)
      .join('')}$`,
  );

let NodeDefaultsModal: typeof import('../NodeDefaultsModal').default;

beforeAll(() => {
  (globalThis as { React?: typeof React }).React = React;
  NodeDefaultsModal = jest.requireActual<{
    default: typeof NodeDefaultsModal;
  }>('../NodeDefaultsModal').default;
});

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-17 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function textField(id: string, name: string): TextField {
  return {
    ...BASE,
    id,
    type: 'text',
    name,
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function formOf(fields: TextField[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-basic',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function nodeOf(
  fieldDefaults: ApprovalNode['fieldDefaults'] = [],
): ApprovalNode {
  return {
    id: 'wf-dept',
    kind: 'approval',
    name: '部门负责人审批',
    position: { x: 0, y: 0 },
    defaultComment: '',
    statusOptionId: 'oi-wf-processing',
    fieldPermissions: [
      {
        ref: { kind: 'field', fieldId: 'fld-editable' },
        visible: true,
        editable: true,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: 'fld-readonly' },
        visible: true,
        editable: false,
        required: false,
      },
      {
        ref: { kind: 'field', fieldId: 'fld-hidden' },
        visible: false,
        editable: false,
        required: false,
      },
    ],
    fieldDefaults,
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
    ],
    operationsConfigured: true,
    fieldPermissionsConfigured: true,
    assignee: {
      users: { source: 'none' },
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

const PLATFORM = {
  optionSources: [],
  businessData: {
    analysisObject: [],
    analysisUnit: [],
    measure: [],
    area: [],
    workPermit: [],
    contractorPerson: [],
    mixPerson: [],
    contractorCompany: [],
    empCert: [],
    contractorCert: [],
    mixCert: [],
    deptOrCompany: [],
    mobileCamera: [],
  },
  users: [],
  depts: [],
  roles: [],
  posts: [],
};

describe('节点默认值弹窗（契约 v2.2）', () => {
  it('目标字段下拉只列出本节点可编辑的字段', async () => {
    const editable = textField('fld-editable', '可编辑字段');
    const readonly = textField('fld-readonly', '只读字段');
    const hidden = textField('fld-hidden', '不可见字段');
    const form = formOf([editable, readonly, hidden]);
    render(
      <App>
        <NodeDefaultsModal
          open
          node={nodeOf()}
          form={form}
          platform={PLATFORM}
          onCancel={jest.fn()}
          onSave={jest.fn()}
        />
      </App>,
    );
    const targetSelect = await screen.findByRole('combobox', {
      name: '目标字段',
    });
    fireEvent.mouseDown(targetSelect);
    expect(await screen.findByText('可编辑字段')).toBeTruthy();
    expect(screen.queryByText('只读字段')).toBeNull();
    expect(screen.queryByText('不可见字段')).toBeNull();
  });

  it('保存时自动去掉目标已不可编辑的行并提示数量', async () => {
    const editable = textField('fld-editable', '可编辑字段');
    const readonly = textField('fld-readonly', '只读字段');
    const form = formOf([editable, readonly]);
    const onSave = jest.fn();
    render(
      <App>
        <NodeDefaultsModal
          open
          node={nodeOf([
            {
              targetFieldId: readonly.id,
              source: { kind: 'currentUser' },
            },
          ])}
          form={form}
          platform={PLATFORM}
          onCancel={jest.fn()}
          onSave={onSave}
        />
      </App>,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: buttonName('确定') }),
    );
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith([]);
    });
    expect(
      await screen.findByText('已自动移除 1 条目标不可编辑的默认值'),
    ).toBeTruthy();
  });
});
