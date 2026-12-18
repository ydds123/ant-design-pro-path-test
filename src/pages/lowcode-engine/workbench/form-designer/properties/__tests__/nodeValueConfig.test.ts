import { deepClone } from '../../../../engine/clone';
import { resetNodeValueDefaultsForRemovedNodes } from '../../../../engine/rules/nodeValueDefault';
import { createSeedState } from '../../../../engine/seed';
import type {
  ConfigSnapshot,
  DateTimeField,
  SelectField,
  TextField,
} from '../../../../engine/types';
import { removeNode } from '../../../workflow/ops';
import {
  canShowNodeValueDefault,
  nodeValueLabel,
  nodeValueOptions,
  nodeValueWarning,
} from '../nodeValueConfig';

const BASE = {
  status: 'enabled' as const,
  pendingDelete: false,
  removedFromCanvas: false,
  required: false,
  widthRatio: 50 as const,
  tipHtml: '',
  createdAt: '2026-12-18 09:00:00',
  binding: {
    kind: 'column' as const,
    column: '',
    columnStatus: 'ready' as const,
  },
};

function selectField(
  sourceType: SelectField['sourceType'],
  valueDefault: SelectField['valueDefault'] = {
    mode: 'manual',
    nodeId: null,
  },
): SelectField {
  return {
    ...BASE,
    id: 'fld-select',
    type: 'select',
    name: '人员',
    sourceType,
    sourceId: sourceType === 'dict' ? 'os-wf-status' : null,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    optionRules: [],
    valueDefault,
  };
}

function datetimeField(
  valueDefault: DateTimeField['valueDefault'] = {
    mode: 'manual',
    nodeId: null,
  },
): DateTimeField {
  return {
    ...BASE,
    id: 'fld-date',
    type: 'datetime',
    name: '确认时间',
    format: 'datetime',
    range: { min: null, max: null },
    rangeMessage: '',
    defaultValue: null,
    valueDefault,
  };
}

function textField(): TextField {
  return {
    ...BASE,
    id: 'fld-text',
    type: 'text',
    name: '文本',
    maxLength: 32,
    defaultValue: '',
    unique: false,
  };
}

function l4Snapshot(involveApproval = true): ConfigSnapshot {
  const seed = createSeedState();
  const l4 = seed.ledgers.find((item) => item.id === 'L4');
  const snapshot = l4?.versions[0]?.snapshot;
  if (!snapshot) {
    throw new Error('种子缺少 L4');
  }
  const copy = deepClone(snapshot);
  copy.menu.involveApproval = involveApproval;
  return copy;
}

describe('节点取值配置（契约 v3.0）', () => {
  it('只在人员类选择器、日期字段且台账涉及审批时出现取值方式', () => {
    const withApproval = l4Snapshot(true);
    const withoutApproval = l4Snapshot(false);
    expect(canShowNodeValueDefault(withApproval, selectField('employee'))).toBe(
      true,
    );
    expect(
      canShowNodeValueDefault(withApproval, selectField('contractorPerson')),
    ).toBe(true);
    expect(
      canShowNodeValueDefault(withApproval, selectField('mixPerson')),
    ).toBe(true);
    expect(canShowNodeValueDefault(withApproval, datetimeField())).toBe(true);

    expect(canShowNodeValueDefault(withApproval, selectField('dept'))).toBe(
      false,
    );
    expect(canShowNodeValueDefault(withApproval, selectField('custom'))).toBe(
      false,
    );
    expect(canShowNodeValueDefault(withApproval, textField())).toBe(false);
    expect(
      canShowNodeValueDefault(withoutApproval, selectField('employee')),
    ).toBe(false);
    expect(canShowNodeValueDefault(withoutApproval, datetimeField())).toBe(
      false,
    );
  });

  it('节点下拉只列开始节点与审批节点，文案为「节点名称-节点类型」', () => {
    const snapshot = l4Snapshot();
    const options = nodeValueOptions(snapshot);
    expect(options).toEqual(
      expect.arrayContaining([
        { value: 'wf-l4-start', label: '申请阶段-开始节点' },
        { value: 'wf-l4-dept', label: '部门负责人审批-审批节点' },
      ]),
    );
    expect(options.some((option) => option.value === 'wf-l4-cond')).toBe(false);
    expect(options.some((option) => option.value === 'wf-l4-end')).toBe(false);
    const bound = datetimeField({ mode: 'node', nodeId: 'wf-l4-dept' });
    expect(nodeValueLabel(snapshot, bound)).toBe('部门负责人审批-审批节点');
    expect(nodeValueWarning(snapshot, bound)).toBeUndefined();
  });

  it('绑定的节点已删除时给出发布前提醒', () => {
    const snapshot = l4Snapshot();
    const bound = datetimeField({ mode: 'node', nodeId: 'wf-l4-deleted' });
    expect(nodeValueWarning(snapshot, bound)).toBe(
      '节点取值引用的节点已删除，请重新选择',
    );
    expect(nodeValueLabel(snapshot, bound)).toBeUndefined();
  });

  it('删除节点后字段自动回到手动取值', () => {
    const snapshot = l4Snapshot();
    const field = datetimeField({ mode: 'node', nodeId: 'wf-l4-dept' });
    snapshot.form.fields[field.id] = field;
    const nextWorkflow = removeNode(snapshot.workflow, 'wf-l4-dept');
    snapshot.workflow = nextWorkflow;
    const validIds = new Set(nextWorkflow.nodes.map((node) => node.id));
    const reset = resetNodeValueDefaultsForRemovedNodes(
      snapshot.form,
      validIds,
    );
    expect(reset).toBe(1);
    expect(field.valueDefault).toEqual({ mode: 'manual', nodeId: null });
  });
});
