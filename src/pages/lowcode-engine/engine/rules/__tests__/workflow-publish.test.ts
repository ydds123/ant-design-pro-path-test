import { deepClone } from '../../clone';
import { ledgerService } from '../../service';
import type { ValidationIssue } from '../../serviceContract';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  ConfigSnapshot,
  LedgerFunction,
  WorkflowConfig,
} from '../../types';
import {
  buildPublishPreview,
  currentSnapshotOf,
  pendingDeleteImpacts,
  workflowChanged,
} from '../publishPreview';
import {
  type PublishValidationInput,
  validateForPublish,
} from '../publishValidation';
import { defaultWorkflow } from '../workflow';

function getLedger(id: string): LedgerFunction {
  const ledger = getState().ledgers.find((item) => item.id === id);
  if (!ledger) {
    throw new Error(`种子台账 ${id} 不存在`);
  }
  return ledger;
}

function formalSnapshot(id: string): ConfigSnapshot {
  const ledger = getLedger(id);
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  if (!version) {
    throw new Error(`台账 ${id} 没有正式版本`);
  }
  return deepClone(version.snapshot);
}

function validationInput(
  snapshot: ConfigSnapshot,
  ledgerId = 'L4',
): PublishValidationInput {
  const state = getState();
  const ledger: LedgerFunction = {
    ...deepClone(getLedger(ledgerId)),
    draft: deepClone(snapshot),
  };
  return {
    ledger,
    snapshot: deepClone(snapshot),
    published: currentSnapshotOf(ledger),
    records: state.records.filter((record) => record.ledgerId === ledgerId),
    menus: state.platform.menus,
    ledgers: state.ledgers,
    icons: state.platform.icons,
    optionSources: state.platform.optionSources,
    posts: state.platform.posts,
    selectCtx: {
      optionSources: state.platform.optionSources,
      businessData: state.platform.businessData,
      users: state.platform.users,
      depts: state.platform.depts,
      roles: state.platform.roles,
    },
  };
}

function workflowIssues(issues: ValidationIssue[]): ValidationIssue[] {
  return issues.filter((issue) => issue.tab === 'workflow');
}

function approvalNode(snapshot: ConfigSnapshot, nodeId: string) {
  const node = snapshot.workflow.nodes.find((item) => item.id === nodeId);
  if (!node || node.kind !== 'approval') {
    throw new Error(`审批节点 ${nodeId} 不存在`);
  }
  return node;
}

function stageDraft(
  ledgerId: string,
  mutate: (snapshot: ConfigSnapshot) => void,
): number {
  updateState((state) => {
    const ledger = state.ledgers.find((item) => item.id === ledgerId);
    if (!ledger) {
      throw new Error(`台账 ${ledgerId} 不存在`);
    }
    const base = ledger.draft
      ? deepClone(ledger.draft)
      : deepClone(
          ledger.versions.find((item) => item.version === ledger.currentVersion)
            ?.snapshot ?? ({} as ConfigSnapshot),
        );
    mutate(base);
    ledger.draft = base;
    ledger.draftRev += 1;
  });
  return getLedger(ledgerId).draftRev;
}

beforeEach(() => {
  __resetStoreForTest();
});

describe('流程发布校验（契约 v2.0）', () => {
  it('种子 L4 正式版发布校验零问题', () => {
    const snapshot = formalSnapshot('L4');
    expect(
      workflowIssues(validateForPublish(validationInput(snapshot))),
    ).toEqual([]);
  });

  it('停用节点权限/条件引用的字段时，发布校验拦截并定位到流程节点或连线', () => {
    const snapshot = formalSnapshot('L4');
    const field = snapshot.form.fields['fld-l4-level'];
    field.status = 'disabled';
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues.length).toBeGreaterThan(0);
    expect(
      issues.some((issue) => issue.message.includes('字段不存在或已停用')),
    ).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.target === 'wf-l4-dept' ||
          issue.target === 'wfe-l4-condition-major',
      ),
    ).toBe(true);
  });

  it('引用不存在的岗位/人员或字典选项时拦截', () => {
    const snapshot = formalSnapshot('L4');
    const equip = approvalNode(snapshot, 'wf-l4-equip');
    equip.assignee.posts = { source: 'fixed', ids: ['post-missing'] };
    equip.statusOptionId = 'missing-option';
    const issues = workflowIssues(
      validateForPublish(validationInput(snapshot)),
    );
    expect(issues.some((issue) => issue.message.includes('岗位不存在'))).toBe(
      true,
    );
    expect(
      issues.some((issue) => issue.message.includes('节点状态不存在')),
    ).toBe(true);
  });

  it('不涉及审批的台账不做流程校验', () => {
    const snapshot = formalSnapshot('L1');
    expect(
      workflowIssues(validateForPublish(validationInput(snapshot, 'L1'))),
    ).toEqual([]);
  });
});

describe('流程改版发布与预览', () => {
  it('preparePublish 与 publish：修改流程节点后发布为 V2 并提示流程变更', async () => {
    stageDraft('L4', (snapshot) => {
      snapshot.menu.appIcon = 'ScheduleOutlined';
      const node = snapshot.workflow.nodes.find(
        (item) => item.id === 'wf-l4-dept',
      );
      if (node) {
        node.name = '部门负责人审批改';
      }
    });
    const preview = await ledgerService.preparePublish('L4');
    expect(preview).toMatchObject({
      currentVersionLabel: 'V1',
      nextVersionLabel: 'V2',
      workflowChanged: true,
    });
    const published = await ledgerService.publish({
      ledgerId: 'L4',
      baseDraftRev: preview.draftRev,
      note: '调整审批节点名称',
    });
    expect(published.version).toBe(2);
    expect(
      published.snapshot.workflow.nodes.find((item) => item.id === 'wf-l4-dept')
        ?.name,
    ).toBe('部门负责人审批改');
    const ledger = getLedger('L4');
    expect(ledger.draft).toBeNull();
    expect(ledger.currentVersion).toBe(2);
  });

  it('workflowChanged 四种情况', () => {
    const base = formalSnapshot('L4');
    const changed = deepClone(base);
    changed.workflow.nodes[1].name = '新节点名称';
    expect(workflowChanged(null, base)).toBe(true);
    expect(workflowChanged(base, changed)).toBe(true);
    const off = deepClone(base);
    off.menu.involveApproval = false;
    expect(workflowChanged(base, off)).toBe(true);
    expect(workflowChanged(off, off)).toBe(false);
    const offChanged = deepClone(off);
    offChanged.workflow = defaultWorkflow(offChanged.form, () => 'id');
    expect(workflowChanged(off, offChanged)).toBe(false);
  });

  it('流程引用待删除字段时提示影响「流程」', () => {
    const snapshot = formalSnapshot('L4');
    snapshot.form.fields['fld-l4-remark'].pendingDelete = true;
    expect(pendingDeleteImpacts(snapshot, 'fld-l4-remark')).toContain('流程');
  });

  it('buildPublishPreview 汇总待删除字段与流程变更标记', () => {
    const snapshot = formalSnapshot('L4');
    snapshot.form.fields['fld-l4-remark'].pendingDelete = true;
    const ledger: LedgerFunction = {
      ...deepClone(getLedger('L4')),
      draft: snapshot,
    };
    const preview = buildPublishPreview(ledger);
    expect(preview.pendingDeleteFields).toEqual([
      expect.objectContaining({
        fieldId: 'fld-l4-remark',
        name: '审批说明',
        impacts: expect.arrayContaining(['表单', '流程']),
      }),
    ]);
    expect(preview.workflowChanged).toBe(false);
  });
});

describe('L4 流程种子配置（Q01 第 3 节）', () => {
  it('节点、状态、操作、办理人、签字、文档取值符合规格', () => {
    const snapshot = formalSnapshot('L4');
    const workflow: WorkflowConfig = snapshot.workflow;
    expect(workflow.statusSourceId).toBe('os-wf-status');
    expect(workflow.document).toEqual({
      titleFieldId: 'fld-l4-device',
      codeFieldId: 'fld-l4-business-no',
      deptFieldId: 'fld-l4-create-dept',
    });
    const byId = new Map(workflow.nodes.map((node) => [node.id, node]));
    expect(byId.get('wf-l4-start')).toMatchObject({
      kind: 'start',
      name: '申请阶段',
      statusOptionId: 'oi-wf-draft',
    });
    expect(byId.get('wf-l4-dept')).toMatchObject({
      kind: 'approval',
      name: '部门负责人审批',
      defaultComment: '同意。',
      statusOptionId: 'oi-wf-pending',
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
          label: '申请终止',
          category: 'other',
          effectAfterNodeId: 'wf-l4-terminate-approval',
        },
        {
          key: 'transfer',
          label: '转办',
          category: 'other',
          effectAfterNodeId: null,
        },
      ],
      operationsConfigured: true,
      fieldPermissionsConfigured: true,
    });
    expect(byId.get('wf-l4-equip')).toMatchObject({
      kind: 'approval',
      name: '设备部审批',
      statusOptionId: 'oi-wf-processing',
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
    });
    const equip = approvalNode(snapshot, 'wf-l4-equip');
    expect(equip.sign).toMatchObject({
      required: true,
      scope: 'any',
      multiple: false,
    });
    expect(byId.get('wf-l4-cc')).toMatchObject({
      kind: 'cc',
      name: '抄送安环部',
      recipients: {
        users: { source: 'fixed', ids: ['u-zhaoliu'] },
      },
    });
    expect(byId.get('wf-l4-end')).toMatchObject({
      kind: 'end',
      name: '通过',
      result: 'approved',
      statusOptionId: 'oi-wf-approved',
    });
    expect(byId.get('wf-l4-end-terminate')).toMatchObject({
      kind: 'end',
      name: '终止',
      result: 'terminated',
      statusOptionId: 'oi-wf-terminated',
    });
    expect(byId.get('wf-l4-terminate-approval')).toMatchObject({
      kind: 'approval',
      name: '终止审批',
      statusOptionId: 'oi-wf-processing',
    });
  });
});
