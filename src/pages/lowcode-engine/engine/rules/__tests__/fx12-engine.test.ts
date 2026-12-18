import { workflowColumns } from '../../../shared/workflowList/workflowColumns';
import { deepClone } from '../../clone';
import { SYSTEM_FIELDS } from '../../constants';
import { createSeedState } from '../../seed';
import { ledgerService } from '../../service';
import { __resetStoreForTest, getState, updateState } from '../../store';
import type {
  DateTimeField,
  FieldConfig,
  FormConfig,
  ListColumn,
  ListConfig,
  SelectField,
  SystemField,
  TextField,
} from '../../types';
import { cleanupFieldReferences } from '../fieldRefCleanup';
import {
  addFilterRefs,
  applyColumnSelection,
  fieldName,
  filterCandidates,
  isColumnSourceValid,
  listCandidates,
  moveFilterRef,
  removeFilterRef,
} from '../listColumns';
import { normalizeSystemFieldNames } from '../systemFieldNames';
import {
  checkValueAssignment,
  resolveValueSource,
  sourceCandidates,
  valueSourceCandidates,
} from '../valueSource';

const seed = createSeedState();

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
    column: 'f_test',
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

function datetimeField(id: string, name: string): DateTimeField {
  return {
    ...BASE,
    id,
    type: 'datetime',
    name,
    format: 'datetime',
    logic: 'normal',
    refFieldId: null,
    defaultValue: null,
  };
}

function selectField(
  id: string,
  name: string,
  overrides: Partial<SelectField>,
): SelectField {
  return {
    ...BASE,
    id,
    type: 'select',
    name,
    sourceType: 'custom',
    sourceId: null,
    customOptions: [],
    personRange: null,
    deptRange: null,
    selectMode: 'single',
    defaultOptionIds: [],
    conditionalDefaults: [],
    logicRules: [],
    ...overrides,
  };
}

function systemField(
  id: string,
  key: SystemField['systemKey'],
  name: string,
): SystemField {
  return {
    ...BASE,
    id,
    type: 'system',
    name,
    binding: { kind: 'system', systemKey: key },
    systemKey: key,
  };
}

function formOf(fields: FieldConfig[]): FormConfig {
  return {
    canvas: [
      {
        kind: 'group',
        id: 'grp-fx12',
        name: '基本信息',
        fieldIds: fields.map((field) => field.id),
      },
    ],
    fields: Object.fromEntries(fields.map((field) => [field.id, field])),
  };
}

function baseList(columns: ListColumn[]): ListConfig {
  return {
    columns,
    filters: [],
    pageSize: 50,
    fixFirstColumn: false,
    defaultSort: { ref: { kind: 'system', key: 'updateTime' }, order: 'desc' },
    toolbarOps: [{ key: 'add', enabled: true }],
    rowOps: [{ key: 'view', enabled: true }],
    batchWhitelist: { web: [], app: [] },
    category: null,
  };
}

function selectForm() {
  const custom1 = selectField('custom1', '自定义1', {
    sourceType: 'custom',
    customOptions: [
      { id: 'co-1', label: '选项一', order: 1, enabled: true },
      { id: 'co-2', label: '选项二', order: 2, enabled: true },
    ],
  });
  const custom2 = selectField('custom2', '自定义2', {
    sourceType: 'custom',
    customOptions: [{ id: 'co-3', label: '选项三', order: 1, enabled: true }],
  });
  const dict1a = selectField('dict1a', '字典1来源', {
    sourceType: 'dict',
    sourceId: 'os-wf-status',
  });
  const dict1b = selectField('dict1b', '字典1目标', {
    sourceType: 'dict',
    sourceId: 'os-wf-status',
  });
  const dict2 = selectField('dict2', '字典2', {
    sourceType: 'dict',
    sourceId: 'os-hazard-status',
  });
  const empSource = selectField('empSource', '登记人姓名', {
    sourceType: 'employee',
  });
  const empSingle = selectField('empSingle', '整改责任人', {
    sourceType: 'employee',
    selectMode: 'single',
  });
  const empMultiple = selectField('empMultiple', '多个责任人', {
    sourceType: 'employee',
    selectMode: 'multiple',
  });
  const empScoped = selectField('empScoped', '设备部人员', {
    sourceType: 'employee',
    personRange: { deptIds: ['d-equip'], roleIds: [] },
  });
  const deptSource = selectField('deptSource', '责任部门', {
    sourceType: 'dept',
  });
  const deptTarget = selectField('deptTarget', '部门目标', {
    sourceType: 'dept',
  });
  const areaSource = selectField('areaSource', '区域来源', {
    sourceType: 'area',
  });
  const areaTarget = selectField('areaTarget', '区域目标', {
    sourceType: 'area',
  });
  const measureTarget = selectField('measureTarget', '管控措施目标', {
    sourceType: 'measure',
  });
  return formOf([
    custom1,
    custom2,
    dict1a,
    dict1b,
    dict2,
    empSource,
    empSingle,
    empMultiple,
    empScoped,
    deptSource,
    deptTarget,
    areaSource,
    areaTarget,
    measureTarget,
  ]);
}

function sourceCtxOf(form: ReturnType<typeof selectForm>) {
  return {
    form,
    values: {},
    optionSources: deepClone(seed.platform.optionSources),
    businessData: deepClone(seed.platform.businessData),
    users: deepClone(seed.platform.users),
    depts: deepClone(seed.platform.depts),
    roles: deepClone(seed.platform.roles),
  };
}

describe('FX12 条件默认：选择器字段复制（同来源）', () => {
  it('企业员工目标：字段候选含其他企业员工字段，不含部门/字典/自定义字段', () => {
    const form = selectForm();
    const refs = sourceCandidates(form, form.fields.empSingle);
    const ids = refs.map((ref) =>
      ref.kind === 'field' ? ref.fieldId : `sys:${ref.key}`,
    );
    expect(ids).toContain('empSource');
    expect(ids).toContain('empMultiple');
    expect(ids).not.toContain('deptSource');
    expect(ids).not.toContain('dict1a');
    expect(ids).not.toContain('custom1');
    const candidates = valueSourceCandidates(
      form.fields.empSingle,
      form,
      seed.platform,
    );
    expect(candidates.kinds).toContain('field');
    expect(candidates.kinds).toContain('currentUser');
  });

  it('同一字典可复制，不同字典不可复制；自定义字段不能跨字段复制', () => {
    const form = selectForm();
    const dictTargetRefs = sourceCandidates(form, form.fields.dict1b).map(
      (ref) => (ref.kind === 'field' ? ref.fieldId : ''),
    );
    expect(dictTargetRefs).toContain('dict1a');
    expect(dictTargetRefs).not.toContain('dict2');

    const customRefs = sourceCandidates(form, form.fields.custom1).map((ref) =>
      ref.kind === 'field' ? ref.fieldId : '',
    );
    expect(customRefs).not.toContain('custom2');
    expect(
      checkValueAssignment(
        {
          targetFieldId: 'custom1',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'custom2' },
          },
        },
        form,
        seed.platform,
      )[0],
    ).toContain('类型不兼容');
  });

  it('企业部门、同一业务来源只能复制同来源类型的字段', () => {
    const form = selectForm();
    const deptRefs = sourceCandidates(form, form.fields.deptTarget).map(
      (ref) => (ref.kind === 'field' ? ref.fieldId : ''),
    );
    expect(deptRefs).toContain('deptSource');
    expect(deptRefs).not.toContain('empSource');

    const areaRefs = sourceCandidates(form, form.fields.areaTarget).map(
      (ref) => (ref.kind === 'field' ? ref.fieldId : ''),
    );
    expect(areaRefs).toContain('areaSource');
    expect(areaRefs).not.toContain('measureTarget');

    expect(
      checkValueAssignment(
        {
          targetFieldId: 'empSingle',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'deptSource' },
          },
        },
        form,
        seed.platform,
      )[0],
    ).toContain('类型不兼容');
    expect(
      checkValueAssignment(
        {
          targetFieldId: 'empSingle',
          source: {
            kind: 'field',
            ref: { kind: 'field', fieldId: 'empSource' },
          },
        },
        form,
        seed.platform,
      ),
    ).toEqual([]);
  });

  it('多选目标接受单选来源；单选目标接受多选来源时只取第一个；按目标候选范围校验', () => {
    const form = selectForm();
    const ctx = sourceCtxOf(form);
    const sourceSingleValue = [
      { sourceId: 'employee', id: 'u-zhangsan', label: '张三' },
    ];
    const sourceMultipleValue = [
      { sourceId: 'employee', id: 'u-zhangsan', label: '张三' },
      { sourceId: 'employee', id: 'u-lisi', label: '李四' },
    ];
    ctx.values = {
      empSource: sourceMultipleValue,
    };
    const single = resolveValueSource(
      {
        kind: 'field',
        ref: { kind: 'field', fieldId: 'empSource' },
      },
      form.fields.empSingle,
      ctx,
    );
    expect(single).toEqual([
      { sourceId: 'employee', id: 'u-zhangsan', label: '张三' },
    ]);
    const multiple = resolveValueSource(
      {
        kind: 'field',
        ref: { kind: 'field', fieldId: 'empSource' },
      },
      form.fields.empMultiple,
      ctx,
    );
    expect(multiple).toEqual(sourceMultipleValue);

    ctx.values = { empSource: sourceSingleValue };
    expect(
      resolveValueSource(
        {
          kind: 'field',
          ref: { kind: 'field', fieldId: 'empSource' },
        },
        form.fields.empMultiple,
        ctx,
      ),
    ).toEqual(sourceSingleValue);

    // 目标限定了人员范围：范围外的人不写入。
    expect(
      resolveValueSource(
        {
          kind: 'field',
          ref: { kind: 'field', fieldId: 'empSource' },
        },
        form.fields.empScoped,
        ctx,
      ),
    ).toBeUndefined();
    ctx.values = { empSource: sourceMultipleValue };
    expect(
      resolveValueSource(
        {
          kind: 'field',
          ref: { kind: 'field', fieldId: 'empSource' },
        },
        form.fields.empScoped,
        ctx,
      ),
    ).toEqual([{ sourceId: 'employee', id: 'u-lisi', label: '李四' }]);
  });

  it('同一字典字段复制取目标字典的合法候选', () => {
    const form = selectForm();
    const ctx = sourceCtxOf(form);
    ctx.values = {
      dict1a: [
        { sourceId: 'os-wf-status', id: 'oi-wf-draft', label: '草稿' },
        { sourceId: 'os-wf-status', id: 'missing', label: '不存在' },
      ],
    };
    expect(
      resolveValueSource(
        {
          kind: 'field',
          ref: { kind: 'field', fieldId: 'dict1a' },
        },
        form.fields.dict1b,
        ctx,
      ),
    ).toEqual([{ sourceId: 'os-wf-status', id: 'oi-wf-draft', label: '草稿' }]);
  });
});

describe('FX12 列表：单据编号列、筛选项独立于列、系统字段显示名', () => {
  it('隐患编码（serialNo）即使不建列也可作为列候选，并可加入与通过校验', () => {
    const serial = {
      ...textField('f-serial', '隐患编码'),
      type: 'serialNo' as const,
      binding: { kind: 'system' as const, systemKey: 'businessNo' as const },
      prefix: 'YH',
      suffix: '',
      vars: ['Y', 'M', 'D', 'SEQ'] as Array<'Y' | 'M' | 'D' | 'SEQ'>,
      ruleSource: 'createTime' as const,
    };
    const form = formOf([serial, textField('f-name', '隐患名称')]);
    const candidates = listCandidates(form);
    const serialCandidate = candidates.find(
      (candidate) =>
        candidate.ref.kind === 'field' && candidate.ref.fieldId === 'f-serial',
    );
    expect(serialCandidate?.typeLabel).toBe('单据编号');
    expect(serialCandidate?.state).toBe('available');
    expect(
      isColumnSourceValid({ kind: 'field', fieldId: 'f-serial' }, form),
    ).toBe(true);
    const list = baseList([]);
    const next = applyColumnSelection(
      list,
      [
        { kind: 'field', fieldId: 'f-serial' },
        { kind: 'field', fieldId: 'f-name' },
      ],
      form,
    );
    expect(next.columns.map((column) => column.ref)).toEqual([
      { kind: 'field', fieldId: 'f-serial' },
      { kind: 'field', fieldId: 'f-name' },
    ]);
    expect(next.columns.every((column) => !('filterable' in column))).toBe(
      true,
    );
  });

  it('筛选项候选包含非列字段与系统字段，不含单据编号和版本', () => {
    const serial: FieldConfig = {
      ...textField('f-serial', '隐患编码'),
      type: 'serialNo',
      binding: { kind: 'system', systemKey: 'businessNo' },
      prefix: '',
      suffix: '',
      vars: ['Y'],
      ruleSource: 'createTime',
    };
    const form = formOf([
      serial,
      textField('f-dept', '责任部门'),
      datetimeField('f-date', '日期'),
      systemField('f-status', 'status', '流程状态'),
    ]);
    const candidates = filterCandidates(form);
    const names = candidates.map((candidate) => candidate.name);
    expect(names).toContain('责任部门');
    expect(names).toContain('流程状态');
    expect(names).toContain('当前节点');
    expect(names).not.toContain('数据版本');
    expect(names).not.toContain('隐患编码');
    expect(fieldName({ kind: 'system', key: 'status' }, form)).toBe('流程状态');
    expect(fieldName({ kind: 'system', key: 'taskNodeName' }, form)).toBe(
      '当前节点',
    );
  });

  it('筛选项独立于列：增删排序按 ref 操作，删除字段时同步清理筛选引用', () => {
    const form = formOf([
      textField('f-a', '字段A'),
      textField('f-b', '字段B'),
      datetimeField('f-c', '字段C'),
    ]);
    const list = baseList([
      {
        ref: { kind: 'field', fieldId: 'f-a' },
        width: 160,
        appStyle: 'title',
      },
    ]);
    let next = addFilterRefs(list, [
      { kind: 'field', fieldId: 'f-b' },
      { kind: 'field', fieldId: 'f-b' },
      { kind: 'system', key: 'status' },
    ]);
    expect(next.filters).toEqual([
      { kind: 'field', fieldId: 'f-b' },
      { kind: 'system', key: 'status' },
    ]);
    next = addFilterRefs(next, [{ kind: 'field', fieldId: 'f-c' }]);
    next = moveFilterRef(next, 0, 2);
    expect(next.filters).toEqual([
      { kind: 'system', key: 'status' },
      { kind: 'field', fieldId: 'f-c' },
      { kind: 'field', fieldId: 'f-b' },
    ]);
    next = removeFilterRef(next, 'sys:status');
    expect(next.filters).toEqual([
      { kind: 'field', fieldId: 'f-c' },
      { kind: 'field', fieldId: 'f-b' },
    ]);

    const snapshot = {
      menu: {
        name: '测试',
        status: 'normal' as const,
        supportApp: false,
        webParentId: null,
        appParentId: null,
        webIcon: null,
        appIcon: null,
        involveApproval: false,
      },
      form,
      list: { ...list, filters: [{ kind: 'field' as const, fieldId: 'f-b' }] },
      workflow: {
        statusSourceId: 'os-wf-status',
        actionStatus: { back: null, withdraw: null, terminate: null },
        document: { titleFieldId: null, codeFieldId: null, deptFieldId: null },
        nodes: [],
        edges: [],
      },
    };
    const cleaned = cleanupFieldReferences(snapshot, 'f-b');
    expect(cleaned.snapshot.list.filters).toEqual([]);
    expect(cleaned.summary.list).toBe(1);
  });

  it('系统字段显示名统一为「流程状态」「当前节点」，历史默认名归一', () => {
    expect(SYSTEM_FIELDS.find((meta) => meta.key === 'status')?.label).toBe(
      '流程状态',
    );
    expect(
      SYSTEM_FIELDS.find((meta) => meta.key === 'taskNodeName')?.label,
    ).toBe('当前节点');
    const form = formOf([
      systemField('f-status', 'status', '状态'),
      systemField('f-node', 'taskNodeName', '当前任务节点名称'),
      systemField('f-custom', 'status', '我的状态名'),
    ]);
    const next = normalizeSystemFieldNames(form);
    expect(next.fields['f-status'].name).toBe('流程状态');
    expect(next.fields['f-node'].name).toBe('当前节点');
    expect(next.fields['f-custom'].name).toBe('我的状态名');
    const fallbackForm = formOf([textField('f-text', '文本')]);
    expect(
      checkValueAssignment(
        {
          targetFieldId: 'f-text',
          source: { kind: 'field', ref: { kind: 'system', key: 'status' } },
        },
        fallbackForm,
        seed.platform,
      ).join(''),
    ).toContain('流程状态');
    expect(
      checkValueAssignment(
        {
          targetFieldId: 'f-text',
          source: {
            kind: 'field',
            ref: { kind: 'system', key: 'taskNodeName' },
          },
        },
        fallbackForm,
        seed.platform,
      ).join(''),
    ).toContain('当前节点');
  });

  it('涉及审批台账的流程列固定在右侧，集中页保持原样', () => {
    const ledgerColumns = workflowColumns({
      optionSources: seed.platform.optionSources,
      variant: 'ledger',
      includeStatus: true,
    });
    expect(ledgerColumns.length).toBeGreaterThan(0);
    for (const column of ledgerColumns) {
      expect(column.fixed).toBe('right');
    }
    const centerColumns = workflowColumns({
      optionSources: seed.platform.optionSources,
      variant: 'center',
    });
    for (const column of centerColumns) {
      expect(column.fixed).toBeUndefined();
    }
  });
});

describe('FX12 待生效标签接口化与签字最小适配', () => {
  beforeEach(() => {
    __resetStoreForTest();
    updateState((draft) => {
      draft.demo.currentUserId = 'u-zhangsan';
    });
  });

  it('listWorkflowDocs 的 WorkflowDocRow 返回 pendingOperationKey', async () => {
    updateState((draft) => {
      const instance = draft.workflowInstances.find(
        (item) => item.id === 'wfi-l4-01',
      );
      if (!instance) {
        throw new Error('缺少 wfi-l4-01');
      }
      instance.pendingOperation = {
        key: 'terminate',
        fromNodeId: 'wf-l4-dept',
        requestedBy: 'u-sunqi',
        requestedAt: '2026-12-17 09:00:00',
        comment: '设备报废',
        targetUserId: null,
        approvalNodeId: 'wf-l4-equip',
      };
    });
    const page = await ledgerService.listWorkflowDocs({
      tab: 'all',
      terminal: 'web',
      ledgerId: 'L4',
      page: 1,
      pageSize: 100,
    });
    const row = page.rows.find((item) => item.recordId === '10028');
    expect(row?.pendingOperationKey).toBe('terminate');
    const normal = page.rows.find((item) => item.recordId === '10031');
    expect(normal?.pendingOperationKey).toBeNull();
  });

  it('saveUserSignature 写入签名库；approveTask 按签名库填 image/signerName/signedAt', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-lisi';
      draft.platform.userSignatures['u-lisi'] = 'data:image/png;base64,LIB';
    });
    const before = getState().records.find((item) => item.id === '10031');
    if (!before) {
      throw new Error('缺少记录 10031');
    }
    const saved = await ledgerService.approveTask({
      taskId: 'wft-l4-04-equip',
      terminal: 'web',
      baseRev: before.rev,
      values: {},
      comment: '同意实施',
      attachments: [],
      ccUserIds: [],
      signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
    });
    expect(saved.sys.status).toBe('oi-wf-approved');
    const action = getState().workflowActions.find(
      (item) =>
        item.instanceId === 'wfi-l4-04' &&
        item.action === 'approve' &&
        item.nodeId === 'wf-l4-equip',
    );
    expect(action?.signatures).toEqual([
      {
        userId: 'u-lisi',
        signerName: '李四',
        image: 'data:image/png;base64,LIB',
        signedAt: expect.any(String),
        method: 'handwrite',
      },
    ]);
  });

  it('签名库没有该人签名时 approveTask 拒绝并提示「请完成签字」', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-lisi';
      delete draft.platform.userSignatures['u-lisi'];
    });
    const before = getState().records.find((item) => item.id === '10031');
    if (!before) {
      throw new Error('缺少记录 10031');
    }
    await expect(
      ledgerService.approveTask({
        taskId: 'wft-l4-04-equip',
        terminal: 'web',
        baseRev: before.rev,
        values: {},
        comment: '同意实施',
        attachments: [],
        ccUserIds: [],
        signatures: [{ userId: 'u-lisi', method: 'handwrite' }],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '请完成签字',
    });
  });

  it('saveUserSignature 覆盖写入指定人员签名；getApprovalForm 返回 platform.signatureMethod', async () => {
    updateState((draft) => {
      draft.demo.currentUserId = 'u-lisi';
    });
    await ledgerService.saveUserSignature({
      userId: 'u-sunqi',
      image: 'data:image/png;base64,NEW',
    });
    expect(getState().platform.userSignatures['u-sunqi']).toBe(
      'data:image/png;base64,NEW',
    );
    const form = await ledgerService.getApprovalForm('wft-l4-04-equip');
    expect(form.signatureMethod).toBe('face');
  });
});
