import { Alert, Select } from 'antd';
import { useState } from 'react';
import { visibleFormLayout } from '../../engine/rules/formValues';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import type {
  FieldConfig,
  FormConfig,
  ID,
  OptionSource,
  Post,
  SystemField,
  WorkflowConfig,
} from '../../engine/types';
import {
  FormField,
  IssueBanner,
  PanelSection,
  type PatchWorkflow,
  StatusSelect,
} from './NodePanelParts';
import {
  type StatusSwitchResult,
  statusOptionsOf,
  switchStatusSource,
} from './ops';

export interface WorkflowPlatformData extends SelectSourceCtx {
  posts: Post[];
}

interface ClearedNotice {
  nodeNames: string[];
  actions: Array<keyof WorkflowConfig['actionStatus']>;
  count: number;
}

function canvasFields(form: FormConfig): FieldConfig[] {
  const fields: FieldConfig[] = [];
  for (const item of visibleFormLayout(form)) {
    if (item.kind === 'group') {
      fields.push(...item.fields);
    } else {
      fields.push(item.field);
    }
  }
  return fields;
}

function systemFields(form: FormConfig): SystemField[] {
  return Object.values(form.fields).filter(
    (field): field is SystemField =>
      field.type === 'system' &&
      field.status === 'enabled' &&
      !field.pendingDelete,
  );
}

function fieldOptions(fields: FieldConfig[], systemLabel?: boolean) {
  return fields.map((field) => ({
    value: field.id,
    label:
      systemLabel && field.type === 'system'
        ? (SYSTEM_LABELS[field.systemKey] ?? field.name)
        : field.name,
  }));
}

const ACTION_ROWS: Array<{
  key: keyof WorkflowConfig['actionStatus'];
  label: string;
}> = [
  { key: 'back', label: '退回' },
  { key: 'withdraw', label: '撤回' },
  { key: 'terminate', label: '终止' },
];

const SYSTEM_LABELS: Record<string, string> = {
  createDept: '创建部门',
  updateDept: '最近编辑部门',
  businessNo: '单据编号',
};

/** 点画布空白处时右栏显示的「流程设置」（Q02 规格第 4 节）。 */
export default function ProcessSettingsPanel({
  workflow,
  form,
  platform,
  patchWorkflow,
  issues,
}: {
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: WorkflowPlatformData;
  patchWorkflow: PatchWorkflow;
  issues: string[];
}) {
  const [cleared, setCleared] = useState<ClearedNotice | null>(null);

  const dictSources = platform.optionSources.filter((item) => item.enabled);
  const currentDict = platform.optionSources.find(
    (item) => item.id === workflow.statusSourceId,
  );
  const statusOptions = statusOptionsOf(
    platform.optionSources,
    workflow.statusSourceId,
  );

  const onCanvas = canvasFields(form);
  const systems = systemFields(form);
  const titleOptions = fieldOptions(
    onCanvas.filter(
      (field) => field.type === 'text' || field.type === 'textarea',
    ),
  );
  const codeOptions = fieldOptions(
    [
      ...onCanvas.filter((field) => field.type === 'serialNo'),
      ...systems.filter((field) => field.systemKey === 'businessNo'),
    ],
    true,
  );
  const deptOptions = fieldOptions(
    [
      ...onCanvas.filter(
        (field) =>
          field.type === 'select' &&
          (field.sourceType === 'dept' ||
            field.sourceType === 'deptOrCompany' ||
            field.sourceType === 'area'),
      ),
      ...systems.filter(
        (field) =>
          field.systemKey === 'createDept' || field.systemKey === 'updateDept',
      ),
    ],
    true,
  );

  const handleDictChange = (nextSourceId: ID) => {
    const dict: OptionSource | undefined = platform.optionSources.find(
      (item) => item.id === nextSourceId,
    );
    if (!dict) {
      return;
    }
    const result: StatusSwitchResult = switchStatusSource(
      workflow,
      nextSourceId,
      dict,
    );
    patchWorkflow((draft) => {
      Object.assign(draft, result.workflow);
    });
    if (result.clearedCount > 0) {
      setCleared({
        nodeNames: result.clearedNodeNames,
        actions: result.clearedActions,
        count: result.clearedCount,
      });
    } else {
      setCleared(null);
    }
  };

  const handleActionChange = (
    key: keyof WorkflowConfig['actionStatus'],
    value: ID | null,
  ) => {
    patchWorkflow((draft) => {
      draft.actionStatus[key] = value;
    });
    if (value !== null) {
      setCleared((previous) => {
        if (!previous) {
          return previous;
        }
        const actions = previous.actions.filter((item) => item !== key);
        return {
          ...previous,
          actions,
          count: previous.nodeNames.length + actions.length,
        };
      });
    }
  };

  const clearedText = cleared
    ? [
        ...cleared.nodeNames,
        ...cleared.actions.map(
          (key) => ACTION_ROWS.find((row) => row.key === key)?.label ?? key,
        ),
      ]
    : [];

  return (
    <div>
      {issues.length > 0 ? <IssueBanner message={issues[0]} /> : null}
      {cleared && cleared.count > 0 ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title={`已清空 ${cleared.count} 个不在新字典中的状态，请重新选择`}
          description={clearedText.join('、')}
        />
      ) : null}
      <PanelSection title="状态字典">
        <FormField
          label="状态字典"
          required
          info="默认通用，可自行配置状态的数据字典"
        >
          <Select<ID>
            style={{ width: '100%' }}
            value={workflow.statusSourceId}
            aria-label="状态字典"
            options={dictSources.map((source) => ({
              value: source.id,
              label: source.name,
            }))}
            onChange={handleDictChange}
          />
        </FormField>
        {currentDict ? (
          <div className="lc-wf-hint">
            当前字典：{currentDict.name}（{statusOptions.length} 个状态）
          </div>
        ) : null}
      </PanelSection>

      <PanelSection title="动作状态">
        {ACTION_ROWS.map((row) => (
          <FormField key={row.key} label={row.label}>
            <StatusSelect
              value={workflow.actionStatus[row.key]}
              options={statusOptions}
              ariaLabel={`${row.label}状态`}
              invalid={Boolean(cleared?.actions.includes(row.key))}
              onChange={(value) => handleActionChange(row.key, value)}
            />
          </FormField>
        ))}
      </PanelSection>

      <PanelSection title="单据取值">
        <FormField label="单据名称字段" hint="不选择时取台账名称">
          <Select<ID>
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder="请选择"
            style={{ width: '100%' }}
            aria-label="单据名称字段"
            value={workflow.document.titleFieldId ?? undefined}
            options={titleOptions}
            onChange={(value) =>
              patchWorkflow((draft) => {
                draft.document.titleFieldId = value ?? null;
              })
            }
          />
        </FormField>
        <FormField label="单据编号字段" hint="不选择时取业务编号">
          <Select<ID>
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder="请选择"
            style={{ width: '100%' }}
            aria-label="单据编号字段"
            value={workflow.document.codeFieldId ?? undefined}
            options={codeOptions}
            onChange={(value) =>
              patchWorkflow((draft) => {
                draft.document.codeFieldId = value ?? null;
              })
            }
          />
        </FormField>
        <FormField label="所属部门/区域字段" hint="不选择时取发起人部门">
          <Select<ID>
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder="请选择"
            style={{ width: '100%' }}
            aria-label="所属部门/区域字段"
            value={workflow.document.deptFieldId ?? undefined}
            options={deptOptions}
            onChange={(value) =>
              patchWorkflow((draft) => {
                draft.document.deptFieldId = value ?? null;
              })
            }
          />
        </FormField>
      </PanelSection>
    </div>
  );
}
