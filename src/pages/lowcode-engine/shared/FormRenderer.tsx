import { Card, Col, Collapse, Row } from 'antd';
import { type ReactNode, useId, useMemo } from 'react';
import { applyConditionalDefaults } from '../engine/rules/conditionalDefaults';
import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import {
  type FormLayoutGroup,
  type FormLayoutStandalone,
  type FormMode,
  type FormValues,
  visibleFormLayout,
} from '../engine/rules/formValues';
import {
  applyLogicVisibility,
  hiddenByLogic,
} from '../engine/rules/logicRules';
import { visibleOptionsForNode } from '../engine/rules/nodeDefaults';
import {
  emptyBusinessData,
  type SelectSourceCtx,
  selectSourceNeedsPlatformData,
} from '../engine/rules/selectSource';
import { ledgerService } from '../engine/service';
import { nowStr } from '../engine/time';
import type {
  FieldConfig,
  FieldType,
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
  Role,
  SystemFieldKey,
  Terminal,
} from '../engine/types';
import { FIELD_REGISTRY } from './fields/registry';
import TipIcon from './TipIcon';
import { useServiceRequest } from './useServiceRequest';

type SysValues = Partial<Record<SystemFieldKey, FieldValue>>;

/**
 * 可以直接挂 htmlFor 的字段类型：它们渲染单个可聚焦原生控件。
 * 复合控件（附件、富文本、地图、自定义表格）改用 `role=group` + `aria-labelledby` 关联标题。
 */
const LABELABLE_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  'text',
  'textarea',
  'number',
  'datetime',
  'serialNo',
  'select',
  'categoryTree',
  'system',
]);

export interface FormRendererProps {
  form: FormConfig;
  mode: FormMode;
  values: FormValues;
  onChange?(fieldId: ID, value: FieldValue): void;
  errors?: Record<ID, string>;
  /** 新增为 null */
  record: LedgerRecord | null;
  optionSources: OptionSource[];
  /** 选择器候选上下文；不传时由渲染器按需读取业务数据与角色。 */
  selectCtx?: SelectSourceCtx;
  ctx: DisplayCtx;
  /** 条件默认的来源系统字段值；不传时按记录（编辑）或当前用户（新增）推导。 */
  sysValues?: SysValues;
  /** 当前操作人（演示身份）：当前操作人/当前部门来源与条件默认需要。 */
  currentUserId?: ID | null;
  /** 当前节点隐藏的选项（按字段 id）：节点隐藏选项在候选里去掉，已有值照常显示。 */
  hiddenOptionIds?: Record<ID, ID[]>;
  /** 布局：web=按字段占比两列；app=单列、分组为卡片（PRD 4.2）。默认 web。 */
  layout?: 'web' | 'app';
  /** 运行端，透传给字段控件（如附件强制拍照）。默认 web。 */
  terminal?: Terminal;
  /**
   * 审批模式只读覆盖（P05）：编辑模式下这些字段按只读展示，
   * 其余字段仍可编辑。用于节点字段权限中「可见但不可编辑」的字段。
   */
  readOnlyFieldIds?: ID[];
}

/** 从记录与显示上下文推导条件默认可用的系统字段值（PRD 5.4）。 */
function recordSysValues(
  record: LedgerRecord | null,
  ctx: DisplayCtx,
): SysValues {
  if (!record) {
    return {};
  }
  const userName = (id: ID) =>
    ctx.users.find((user) => user.id === id)?.name ?? id;
  const deptName = (id: ID) =>
    ctx.depts.find((dept) => dept.id === id)?.name ?? id;
  return {
    createBy: userName(record.sys.createBy),
    updateBy: userName(record.sys.updateBy),
    createDept: deptName(record.sys.createDeptId),
    updateDept: deptName(record.sys.updateDeptId),
    businessNo: record.sys.businessNo,
    createTime: record.sys.createTime,
    updateTime: record.sys.updateTime,
  };
}

interface FieldBlockProps {
  field: FieldConfig;
  mode: FormMode;
  value: FieldValue | undefined;
  error?: string;
  onChange?: (fieldId: ID, value: FieldValue) => void;
  record: LedgerRecord | null;
  optionSources: OptionSource[];
  selectCtx: SelectSourceCtx;
  ctx: DisplayCtx;
  terminal: Terminal;
  /** 本渲染实例的 id 前缀：同一页面里详情与抽屉同时存在时避免 id 冲突。 */
  idPrefix: string;
  /** 审批模式只读覆盖：即使 mode=edit 也按查看态展示。 */
  readOnly?: boolean;
  /** 当前节点隐藏的选项 id。 */
  hiddenOptionIds?: ID[];
}

function FieldBlock({
  field,
  mode,
  value,
  error,
  onChange,
  record,
  optionSources,
  selectCtx,
  ctx,
  terminal,
  idPrefix,
  readOnly = false,
  hiddenOptionIds,
}: FieldBlockProps) {
  const entry = FIELD_REGISTRY[field.type];
  const optionView = visibleOptionsForNode(field, hiddenOptionIds, selectCtx);
  const fieldMode = readOnly && mode !== 'view' ? 'view' : mode;
  const withStar = fieldMode !== 'view' && field.required;
  const labelable = fieldMode !== 'view' && LABELABLE_TYPES.has(field.type);
  // HTML id 不能含空白与引号；useId 已保证实例前缀唯一。
  const uid = `${idPrefix}-${field.id}`.replace(/[^A-Za-z0-9_-]/g, '-');
  const labelId = `label-${uid}`;
  const controlId = `control-${uid}`;
  const errorId = `error-${uid}`;
  const labelColor =
    fieldMode === 'view' ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.85)';
  const editProps = {
    controlId: labelable ? controlId : undefined,
    describedBy: error ? errorId : undefined,
    invalid: Boolean(error),
  };
  return (
    <div
      id={`field-${field.id}`}
      data-field-id={field.id}
      style={{ marginBottom: 16 }}
    >
      <div style={{ marginBottom: 4, lineHeight: '22px' }}>
        {withStar ? (
          <span
            aria-hidden="true"
            style={{ color: '#ff4d4f', marginInlineEnd: 4 }}
          >
            *
          </span>
        ) : null}
        {labelable ? (
          <label htmlFor={controlId} style={{ color: labelColor }}>
            {field.name}
          </label>
        ) : (
          <span id={labelId} style={{ color: labelColor }}>
            {field.name}
          </span>
        )}
        <TipIcon html={field.tipHtml} />
      </div>
      {fieldMode === 'view' ? (
        <entry.View
          field={field}
          value={value}
          record={record}
          ctx={ctx}
          terminal={terminal}
        />
      ) : labelable ? (
        <entry.Edit
          field={optionView.field}
          value={value}
          onChange={(next) => onChange?.(field.id, next)}
          error={error}
          optionSources={optionSources}
          selectCtx={optionView.selectCtx}
          mode={mode}
          record={record}
          ctx={ctx}
          terminal={terminal}
          {...editProps}
        />
      ) : (
        <fieldset
          aria-labelledby={labelId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
        >
          <entry.Edit
            field={optionView.field}
            value={value}
            onChange={(next) => onChange?.(field.id, next)}
            error={error}
            optionSources={optionSources}
            selectCtx={optionView.selectCtx}
            mode={mode}
            record={record}
            ctx={ctx}
            terminal={terminal}
          />
        </fieldset>
      )}
      {error ? (
        <div
          id={errorId}
          role="alert"
          style={{ color: '#ff4d4f', fontSize: 12, marginTop: 4 }}
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 表单渲染器：按画布分组与字段占比排版，新增、编辑、查看三种模式共用（PRD 3.3、5.1）。
 * 不自带保存按钮，由调用方放置。
 *
 * layout='app'（PRD 4.2）：单列排版、忽略字段占比；新增/编辑时分组为卡片，
 * 查看时分组用可折叠面板且默认全部展开。
 */
export default function FormRenderer({
  form,
  mode,
  values,
  onChange,
  errors,
  record,
  optionSources,
  selectCtx,
  ctx,
  sysValues,
  currentUserId,
  hiddenOptionIds,
  layout = 'web',
  terminal = 'web',
  readOnlyFieldIds,
}: FormRendererProps) {
  const appLayout = layout === 'app';
  const formUid = useId();

  // 没有传入完整上下文时，按需读取业务数据与角色（运行端页面已各自传入）。
  const needsPlatformData = useMemo(
    () =>
      !selectCtx &&
      Object.values(form.fields).some(
        (field) =>
          field.type === 'select' &&
          selectSourceNeedsPlatformData(field.sourceType),
      ),
    [form.fields, selectCtx],
  );
  const businessReq = useServiceRequest(
    () =>
      needsPlatformData
        ? ledgerService.listBusinessData()
        : Promise.resolve(emptyBusinessData()),
    [needsPlatformData],
  );
  const rolesReq = useServiceRequest<Role[]>(
    () =>
      needsPlatformData
        ? ledgerService.listRoles()
        : Promise.resolve<Role[]>([]),
    [needsPlatformData],
  );
  const resolvedSelectCtx: SelectSourceCtx = selectCtx ?? {
    optionSources,
    businessData: businessReq.data ?? emptyBusinessData(),
    users: ctx.users,
    depts: ctx.depts,
    roles: rolesReq.data ?? [],
  };

  // 被逻辑表单隐藏的字段不渲染（PRD 3.3「不显示、不校验」）。
  const hidden = hiddenByLogic(form, values);
  const formLayout: Array<FormLayoutGroup | FormLayoutStandalone> = [];
  for (const item of visibleFormLayout(form)) {
    if (item.kind === 'standalone') {
      if (!hidden.has(item.field.id)) {
        formLayout.push(item);
      }
      continue;
    }
    const fields = item.fields.filter((field) => !hidden.has(field.id));
    if (fields.length > 0) {
      formLayout.push({ ...item, fields });
    }
  }

  /**
   * 选择器/分类树改选后依次执行条件默认（PRD 5.4）与逻辑表单显隐：
   * 先合并本次改选，再算条件默认，最后按新隐藏的目标清空值并回填默认值。
   */
  const handleFieldChange = (fieldId: ID, value: FieldValue) => {
    if (!onChange) {
      return;
    }
    const current = { ...values, [fieldId]: value };
    const field = form.fields[fieldId];
    const now = nowStr();
    const currentUser =
      currentUserId !== undefined && currentUserId !== null
        ? (ctx.users.find((user) => user.id === currentUserId) ?? null)
        : null;
    const currentDept = currentUser
      ? (ctx.depts.find((dept) => dept.id === currentUser.deptId) ?? null)
      : null;
    const derivedSysValues = record
      ? recordSysValues(record, ctx)
      : currentUser
        ? {
            createBy: currentUser.name,
            updateBy: currentUser.name,
            createDept: currentDept?.name ?? null,
            updateDept: currentDept?.name ?? null,
            createTime: now,
            updateTime: now,
            businessNo: null,
          }
        : {};
    const withDefaults =
      field &&
      (field.type === 'select' || field.type === 'categoryTree') &&
      field.conditionalDefaults.length > 0
        ? applyConditionalDefaults(form, current, fieldId, {
            currentUser,
            currentDept,
            now,
            users: ctx.users,
            depts: ctx.depts,
            roles: resolvedSelectCtx.roles,
            optionSources: resolvedSelectCtx.optionSources,
            businessData: resolvedSelectCtx.businessData,
            sysValues: sysValues ?? derivedSysValues,
          })
        : current;
    const next = applyLogicVisibility(
      form,
      values,
      withDefaults,
      resolvedSelectCtx,
    );
    for (const targetId of Object.keys(next)) {
      if (JSON.stringify(next[targetId]) !== JSON.stringify(values[targetId])) {
        onChange(targetId, next[targetId]);
      }
    }
  };

  const renderBlock = (field: FieldConfig) => (
    <FieldBlock
      field={field}
      mode={mode}
      value={values[field.id]}
      error={errors?.[field.id]}
      onChange={handleFieldChange}
      record={record}
      optionSources={optionSources}
      selectCtx={resolvedSelectCtx}
      ctx={ctx}
      terminal={terminal}
      idPrefix={formUid}
      readOnly={readOnlyFieldIds?.includes(field.id) ?? false}
      hiddenOptionIds={hiddenOptionIds?.[field.id]}
    />
  );

  /** APP 单列：每个字段整行（span=24），忽略字段占比。 */
  const appFields = (fields: FieldConfig[]): ReactNode => (
    <Row gutter={16}>
      {fields.map((field) => (
        <Col key={field.id} span={24}>
          {renderBlock(field)}
        </Col>
      ))}
    </Row>
  );

  if (appLayout && mode === 'view') {
    const groupItems = formLayout
      .filter((item): item is FormLayoutGroup => item.kind === 'group')
      .map((item) => ({
        key: item.id,
        label: item.name,
        children: appFields(item.fields),
      }));
    const standalones = formLayout.filter(
      (item): item is FormLayoutStandalone => item.kind === 'standalone',
    );
    return (
      <div>
        {groupItems.length > 0 ? (
          <Collapse
            defaultActiveKey={groupItems.map((item) => item.key)}
            items={groupItems}
          />
        ) : null}
        {standalones.map((item) => (
          <Card key={item.field.id} size="small" style={{ marginBottom: 12 }}>
            {appFields([item.field])}
          </Card>
        ))}
      </div>
    );
  }

  if (appLayout) {
    return (
      <div>
        {formLayout.map((item) => {
          if (item.kind === 'standalone') {
            return (
              <Card
                key={item.field.id}
                size="small"
                style={{ marginBottom: 12 }}
              >
                {appFields([item.field])}
              </Card>
            );
          }
          return (
            <Card
              key={item.id}
              size="small"
              title={item.name}
              style={{ marginBottom: 12 }}
            >
              {appFields(item.fields)}
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div>
      {formLayout.map((item) => {
        if (item.kind === 'standalone') {
          return (
            <div
              key={item.field.id}
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
              }}
            >
              {renderBlock(item.field)}
            </div>
          );
        }
        return (
          <div key={item.id} style={{ marginBottom: 24 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingBottom: 8,
                marginBottom: 16,
                borderBottom: '1px solid #f0f0f0',
              }}
            >
              <span
                style={{
                  width: 3,
                  height: 16,
                  borderRadius: 2,
                  background: '#1677ff',
                  display: 'inline-block',
                }}
              />
              <span style={{ fontSize: 16, fontWeight: 600 }}>{item.name}</span>
            </div>
            <Row gutter={16}>
              {item.fields.map((field) => (
                <Col key={field.id} span={field.widthRatio === 100 ? 24 : 12}>
                  {renderBlock(field)}
                </Col>
              ))}
            </Row>
          </div>
        );
      })}
    </div>
  );
}
