import { Card, Collapse } from 'antd';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import {
  type FormLayoutGroup,
  type FormLayoutStandalone,
  type FormValues,
  visibleFormLayout,
} from '../../engine/rules/formValues';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  FieldValue,
  FormConfig,
  ID,
  LedgerRecord,
  OptionSource,
} from '../../engine/types';
import FormRenderer from '../../shared/FormRenderer';

export interface AppApprovalFormProps {
  form: FormConfig;
  values: FormValues;
  errors: Record<ID, string>;
  record: LedgerRecord;
  optionSources: OptionSource[];
  selectCtx: SelectSourceCtx;
  ctx: DisplayCtx;
  readOnlyFieldIds: ID[];
  currentUserId?: ID | null;
  hiddenOptionIds?: Record<ID, ID[]>;
  onChange(fieldId: ID, value: FieldValue): void;
}

function groupSubForm(form: FormConfig, item: FormLayoutGroup): FormConfig {
  return {
    ...form,
    canvas: [
      {
        kind: 'group',
        id: item.id,
        name: item.name,
        fieldIds: item.fields.map((field) => field.id),
      },
    ],
  };
}

function standaloneSubForm(
  form: FormConfig,
  item: FormLayoutStandalone,
): FormConfig {
  return {
    ...form,
    canvas: [{ kind: 'standalone', fieldId: item.field.id }],
  };
}

/**
 * APP 审批页表单（Q05 第 2 节）：
 * 按当前节点字段权限返回的表单渲染；分组用可折叠面板包裹，字段单列展示，
 * 可编辑/只读与必填沿用共享 FormRenderer 的规则。
 */
export default function AppApprovalForm({
  form,
  values,
  errors,
  record,
  optionSources,
  selectCtx,
  ctx,
  readOnlyFieldIds,
  currentUserId,
  hiddenOptionIds,
  onChange,
}: AppApprovalFormProps) {
  const layout = visibleFormLayout(form);
  const groups = layout.filter(
    (item): item is FormLayoutGroup => item.kind === 'group',
  );
  const standalones = layout.filter(
    (item): item is FormLayoutStandalone => item.kind === 'standalone',
  );

  return (
    <div className="lc-app-approval-form">
      {groups.length > 0 ? (
        <Collapse
          defaultActiveKey={groups.map((group) => group.id)}
          items={groups.map((group) => ({
            key: group.id,
            label: group.name,
            children: (
              <FormRenderer
                form={groupSubForm(form, group)}
                mode="edit"
                values={values}
                onChange={onChange}
                errors={errors}
                record={record}
                optionSources={optionSources}
                selectCtx={selectCtx}
                ctx={ctx}
                layout="app"
                terminal="app"
                readOnlyFieldIds={readOnlyFieldIds}
                currentUserId={currentUserId}
                hiddenOptionIds={hiddenOptionIds}
              />
            ),
          }))}
        />
      ) : null}
      {standalones.map((item) => (
        <Card
          key={item.field.id}
          size="small"
          style={{ marginBottom: 8, borderRadius: 8 }}
          styles={{ body: { padding: 12 } }}
        >
          <FormRenderer
            form={standaloneSubForm(form, item)}
            mode="edit"
            values={values}
            onChange={onChange}
            errors={errors}
            record={record}
            optionSources={optionSources}
            selectCtx={selectCtx}
            ctx={ctx}
            layout="app"
            terminal="app"
            readOnlyFieldIds={readOnlyFieldIds}
            currentUserId={currentUserId}
            hiddenOptionIds={hiddenOptionIds}
          />
        </Card>
      ))}
    </div>
  );
}
