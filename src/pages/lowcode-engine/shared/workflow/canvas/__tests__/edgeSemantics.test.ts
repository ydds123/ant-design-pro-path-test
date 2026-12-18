import type {
  ApprovalNode,
  FormConfig,
  TextField,
  WorkflowConfig,
  WorkflowEdge,
} from '../../../../engine/types';
import {
  EDGE_LABEL_MAX,
  edgeDisplayOf,
  truncateEdgeLabel,
} from '../edgeSemantics';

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
    statusOptionId: null,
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
        key: 'terminate',
        label: '申请终止',
        category: 'other',
        effectAfterNodeId: 'target',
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

function workflow(): WorkflowConfig {
  return {
    statusSourceId: 'os-wf-status',
    actionStatus: { back: null, withdraw: null, terminate: null },
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [
      approvalNode('source', '部门负责人审批'),
      approvalNode('target', '终止审批'),
      approvalNode('normal-target', '下一步审批'),
      approvalNode('default-target', '默认审批'),
      approvalNode('condition-target', '条件审批'),
    ],
    edges: [
      {
        id: 'e-normal',
        sourceId: 'source',
        targetId: 'normal-target',
        condition: null,
        isDefault: false,
      },
      {
        id: 'e-default',
        sourceId: 'source',
        targetId: 'default-target',
        condition: null,
        isDefault: true,
      },
      {
        id: 'e-condition',
        sourceId: 'source',
        targetId: 'condition-target',
        condition: {
          match: 'all',
          rules: [
            {
              ref: { kind: 'field', fieldId: 'f-long' },
              op: 'eq',
              value: '是',
            },
          ],
        },
        isDefault: false,
      },
      {
        id: 'e-effect',
        sourceId: 'source',
        targetId: 'target',
        condition: null,
        isDefault: false,
      },
    ],
  };
}

function form(): FormConfig {
  const field: TextField = {
    id: 'f-long',
    type: 'text',
    name: '是否重大检修设备停机确认',
    status: 'enabled',
    pendingDelete: false,
    removedFromCanvas: false,
    required: false,
    widthRatio: 50,
    tipHtml: '',
    createdAt: '2026-12-17 09:00:00',
    binding: { kind: 'column', column: 'f_long', columnStatus: 'ready' },
    maxLength: 100,
    defaultValue: '',
    unique: false,
  };
  return {
    canvas: [{ kind: 'group', id: 'g1', name: '分组', fieldIds: ['f-long'] }],
    fields: { 'f-long': field },
  };
}

function edgeOf(id: string): WorkflowEdge {
  const found = workflow().edges.find((edge) => edge.id === id);
  if (!found) {
    throw new Error(`missing edge ${id}`);
  }
  return found;
}

describe('edgeDisplayOf（连线语义）', () => {
  it('正常流转：实线、无标签、无斜杠', () => {
    const display = edgeDisplayOf(edgeOf('e-normal'), workflow(), form());
    expect(display.kind).toBe('normal');
    expect(display.label).toBeNull();
    expect(display.dashed).toBe(false);
    expect(display.slash).toBe(false);
  });

  it('条件出线：显示条件摘要；超过 12 个字截断，悬停保留全文', () => {
    const display = edgeDisplayOf(edgeOf('e-condition'), workflow(), form());
    expect(display.kind).toBe('condition');
    expect(display.fullLabel).toContain('是否重大检修设备停机确认');
    expect(display.fullLabel).toContain('是');
    expect(display.label).toBe(
      `${Array.from(display.fullLabel ?? '')
        .slice(0, EDGE_LABEL_MAX)
        .join('')}…`,
    );
    expect(display.label?.endsWith('…')).toBe(true);
    expect(display.dashed).toBe(false);
  });

  it('默认出线：标签「默认」，起点画斜杠标记', () => {
    const display = edgeDisplayOf(edgeOf('e-default'), workflow(), form());
    expect(display.kind).toBe('default');
    expect(display.label).toBe('默认');
    expect(display.slash).toBe(true);
    expect(display.dashed).toBe(false);
  });

  it('审批后生效：虚线、标签为操作按钮文案', () => {
    const display = edgeDisplayOf(edgeOf('e-effect'), workflow(), form());
    expect(display.kind).toBe('effect');
    expect(display.label).toBe('申请终止');
    expect(display.dashed).toBe(true);
    expect(display.slash).toBe(false);
  });

  it('truncateEdgeLabel 按字符数截断，不超过上限原样返回', () => {
    expect(truncateEdgeLabel('一二三四五六七八九十十一')).toBe(
      '一二三四五六七八九十十一',
    );
    expect(truncateEdgeLabel('一二三四五六七八九十十一十二')).toBe(
      '一二三四五六七八九十十一…',
    );
  });
});
