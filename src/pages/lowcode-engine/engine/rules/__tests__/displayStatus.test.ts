import { resolveRowStatus } from '../../../shared/workflowList/statusInfo';
import type { OptionSource, WorkflowConfig } from '../../types';
import { displayStatus } from '../displayStatus';
import { nextStatus } from '../workflowStatus';

const SOURCES: OptionSource[] = [
  {
    id: 'os-wf-status',
    name: '流程状态（通用）',
    kind: 'dict',
    selectMode: 'single',
    hierarchical: false,
    enabled: true,
    items: [
      {
        id: 'oi-draft',
        label: '草稿',
        parentId: null,
        order: 10,
        enabled: true,
        selectable: true,
        color: 'default',
      },
      {
        id: 'oi-processing',
        label: '审批中',
        parentId: null,
        order: 20,
        enabled: true,
        selectable: true,
        color: 'processing',
      },
      {
        id: 'oi-rejected',
        label: '已驳回',
        parentId: null,
        order: 30,
        enabled: true,
        selectable: true,
        color: 'error',
      },
      {
        id: 'oi-terminated',
        label: '已终止',
        parentId: null,
        order: 40,
        enabled: true,
        selectable: true,
        color: 'error',
      },
    ],
  },
];

function recordWith(status: string | null) {
  return { sys: { status } } as Parameters<typeof displayStatus>[0];
}

describe('displayStatus（契约 v3.0 状态展示）', () => {
  it('实例状态为 terminated 时，一律显示灰色的「已终止」', () => {
    expect(
      displayStatus(
        recordWith('oi-terminated'),
        { status: 'terminated' },
        SOURCES,
      ),
    ).toMatchObject({ label: '已终止', color: 'default' });
    expect(
      displayStatus(
        recordWith('oi-processing'),
        { status: 'terminated' },
        SOURCES,
      ),
    ).toMatchObject({ label: '已终止', color: 'default' });
    expect(
      displayStatus(recordWith(null), { status: 'terminated' }, SOURCES),
    ).toMatchObject({ label: '已终止', color: 'default' });
  });

  it('集中页行状态渲染保留终止实例的灰色「已终止」，不被字典解析回审批中', () => {
    const status = displayStatus(
      recordWith('oi-processing'),
      { status: 'terminated' },
      SOURCES,
    );
    expect(resolveRowStatus(status, SOURCES)).toEqual({
      label: '已终止',
      color: 'default',
    });
  });

  it('非终止实例按记录 sys.status 在字典里解析', () => {
    expect(
      displayStatus(
        recordWith('oi-processing'),
        { status: 'running' },
        SOURCES,
      ),
    ).toMatchObject({ label: '审批中', color: 'processing' });
    expect(displayStatus(recordWith(null), null, SOURCES)).toBeNull();
    expect(
      displayStatus(recordWith('oi-rejected'), { status: 'back' }, SOURCES),
    ).toMatchObject({ label: '已驳回', color: 'error' });
  });
});

describe('nextStatus（契约 v3.0 sys.status 写入规则）', () => {
  const config: WorkflowConfig = {
    statusSourceId: 'os-wf-status',
    document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
    nodes: [
      {
        id: 'wf-start',
        kind: 'start',
        name: '开始',
        position: { x: 0, y: 0 },
        statusOptionId: 'oi-draft',
        fieldPermissions: [],
      },
      {
        id: 'wf-a',
        kind: 'approval',
        name: '审批 A',
        position: { x: 0, y: 0 },
        defaultComment: '',
        statusOptionId: 'oi-processing',
        fieldPermissions: [],
        operations: [],
        operationsConfigured: false,
        fieldPermissionsConfigured: false,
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
      },
      {
        id: 'wf-b',
        kind: 'approval',
        name: '审批 B',
        position: { x: 0, y: 0 },
        defaultComment: '',
        statusOptionId: 'oi-rejected',
        fieldPermissions: [],
        operations: [],
        operationsConfigured: false,
        fieldPermissionsConfigured: false,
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
      },
      {
        id: 'wf-end',
        kind: 'end',
        name: '结束',
        position: { x: 0, y: 0 },
        result: 'approved',
        statusOptionId: null,
      },
    ],
    edges: [],
  };

  it('退回写退回目标节点的节点状态；退回到发起人写开始节点状态', () => {
    expect(nextStatus(config, { type: 'backToStart' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-draft',
    });
    expect(nextStatus(config, { type: 'backToNode', nodeId: 'wf-b' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-rejected',
    });
    expect(nextStatus(config, { type: 'backToNode', nodeId: 'wf-a' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-processing',
    });
  });

  it('撤回写开始节点状态；终止不改 sys.status', () => {
    expect(nextStatus(config, { type: 'withdraw' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-draft',
    });
    expect(nextStatus(config, { type: 'terminate' })).toEqual({
      action: 'keep',
    });
  });

  it('保存草稿写开始节点状态，到达审批/结束节点写对应节点状态', () => {
    expect(nextStatus(config, { type: 'saveDraft' })).toEqual({
      action: 'set',
      statusOptionId: 'oi-draft',
    });
    expect(
      nextStatus(config, { type: 'advanceToNode', nodeId: 'wf-a' }),
    ).toEqual({ action: 'set', statusOptionId: 'oi-processing' });
    expect(
      nextStatus(config, { type: 'advanceToEnd', nodeId: 'wf-end' }),
    ).toEqual({ action: 'keep' });
  });
});
