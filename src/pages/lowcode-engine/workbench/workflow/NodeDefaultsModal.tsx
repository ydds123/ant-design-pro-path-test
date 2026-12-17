import { PlusOutlined } from '@ant-design/icons';
import { Alert, App, Button, Modal } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { nodeDefaultTargetFields } from '../../engine/rules/nodeDefaults';
import {
  draftToValueSource,
  isValueSourceDraftComplete,
  type ValueSourceDraft,
  valueSourceToDraft,
} from '../../engine/rules/valueSource';
import type {
  ApprovalNode,
  FormConfig,
  ID,
  StartNode,
  ValueAssignment,
} from '../../engine/types';
import ValueAssignmentRow from '../form-designer/properties/ValueAssignmentRow';
import type { WorkflowPlatformData } from './platform';

export interface NodeDefaultsModalProps {
  open: boolean;
  node: StartNode | ApprovalNode;
  form: FormConfig;
  platform: WorkflowPlatformData;
  onCancel: () => void;
  onSave: (assignments: ValueAssignment[]) => void;
}

interface DraftAssignment {
  key: ID;
  targetFieldId?: ID;
  source?: ValueSourceDraft;
}

let keySeq = 0;
function nextKey(): ID {
  keySeq += 1;
  return `node-default-${Date.now()}-${keySeq}`;
}

function emptyAssignment(): DraftAssignment {
  return { key: nextKey() };
}

/**
 * 节点默认值弹窗（开始节点 / 审批节点共用，720 宽）：
 * 一行一条「目标字段 → 来源」，目标候选只列本节点表单内容里可编辑的字段；
 * 保存时自动去掉目标已不可编辑的行并提示去掉了几条。
 */
export default function NodeDefaultsModal({
  open,
  node,
  form,
  platform,
  onCancel,
  onSave,
}: NodeDefaultsModalProps) {
  const { message } = App.useApp();
  const [draft, setDraft] = useState<DraftAssignment[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  const targetOptions = useMemo(
    () => nodeDefaultTargetFields(form, node.fieldPermissions),
    [form, node.fieldPermissions],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrors([]);
    const existing = (node.fieldDefaults ?? []).map((assignment) => ({
      key: nextKey(),
      targetFieldId: assignment.targetFieldId,
      source: valueSourceToDraft(assignment.source),
    }));
    setDraft(existing.length > 0 ? existing : [emptyAssignment()]);
  }, [open, node.fieldDefaults]);

  const updateAssignment = (
    key: ID,
    next: Partial<Omit<DraftAssignment, 'key'>>,
  ) => {
    setErrors([]);
    setDraft((previous) =>
      previous.map((item) => (item.key === key ? { ...item, ...next } : item)),
    );
  };

  const addAssignment = () => {
    setErrors([]);
    setDraft((previous) => [...previous, emptyAssignment()]);
  };

  const removeAssignment = (key: ID) => {
    setErrors([]);
    setDraft((previous) =>
      previous.length > 1
        ? previous.filter((item) => item.key !== key)
        : previous,
    );
  };

  const handleSave = () => {
    const nextErrors: string[] = [];
    const editableIds = new Set(targetOptions.map((field) => field.id));
    const assignments: ValueAssignment[] = [];
    let removed = 0;
    let rowIndex = 0;
    for (const item of draft) {
      if (!item.targetFieldId && !item.source) {
        continue;
      }
      rowIndex += 1;
      if (
        !item.targetFieldId ||
        !item.source ||
        !isValueSourceDraftComplete(item.source)
      ) {
        nextErrors.push(`第 ${rowIndex} 条默认值：请补全目标字段与来源`);
        continue;
      }
      const source = draftToValueSource(item.source);
      if (!source) {
        nextErrors.push(`第 ${rowIndex} 条默认值：请补全目标字段与来源`);
        continue;
      }
      if (!editableIds.has(item.targetFieldId)) {
        removed += 1;
        continue;
      }
      assignments.push({ targetFieldId: item.targetFieldId, source });
    }
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }
    if (removed > 0) {
      message.info(`已自动移除 ${removed} 条目标不可编辑的默认值`);
    }
    onSave(assignments);
  };

  return (
    <Modal
      open={open}
      title={`配置默认值 · ${node.name}`}
      width={720}
      destroyOnHidden
      onCancel={onCancel}
      onOk={handleSave}
      okText="确定"
      cancelText="取消"
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {draft.map((assignment) => (
          <ValueAssignmentRow
            key={assignment.key}
            targetFieldId={assignment.targetFieldId}
            source={assignment.source}
            targetOptions={targetOptions}
            form={form}
            platform={platform}
            optionSources={platform.optionSources}
            targetPlaceholder="请选择可编辑的目标字段"
            targetAriaLabel="目标字段"
            sourceAriaLabel="来源种类"
            canRemove={draft.length > 1}
            onChange={(next) => updateAssignment(assignment.key, next)}
            onRemove={() => removeAssignment(assignment.key)}
          />
        ))}
        <Button
          type="dashed"
          block
          icon={<PlusOutlined />}
          onClick={addAssignment}
        >
          新增默认值
        </Button>
        {errors.length > 0 ? (
          <Alert
            type="error"
            showIcon
            title="请修正以下问题"
            description={
              <div>
                {errors.map((text) => (
                  <div key={text}>{text}</div>
                ))}
              </div>
            }
          />
        ) : null}
      </div>
    </Modal>
  );
}
