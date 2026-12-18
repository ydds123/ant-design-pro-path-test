import { DeleteOutlined } from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Input,
  InputNumber,
  Select,
  Tooltip,
  theme,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import {
  emptySelectSourceCtx,
  selectCandidates,
  selectSourceKey,
} from '../../../engine/rules/selectSource';
import {
  fieldRefKey,
  fieldRefLabel,
  isFixedValueCompatible,
  isFixedValueTarget,
  isValueSourceDraftCompatible,
  VALUE_SOURCE_KIND_LABELS,
  type ValueSourceDraft,
  type ValueSourcePlatform,
  valueSourceCandidates,
} from '../../../engine/rules/valueSource';
import type {
  FieldConfig,
  FieldValue,
  FormConfig,
  ID,
  OptionSource,
  SelectField,
} from '../../../engine/types';

export interface ValueAssignmentRowProps {
  targetFieldId?: ID;
  source?: ValueSourceDraft;
  targetOptions: FieldConfig[];
  form: FormConfig;
  platform?: ValueSourcePlatform;
  optionSources: OptionSource[];
  targetPlaceholder?: string;
  targetAriaLabel?: string;
  sourceAriaLabel?: string;
  canRemove?: boolean;
  onChange(next: { targetFieldId?: ID; source?: ValueSourceDraft }): void;
  onRemove?: () => void;
}

function fixedDateTimeValue(value: FieldValue | undefined): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function FixedValueControl({
  target,
  value,
  optionSources,
  ariaLabel,
  onChange,
}: {
  target: FieldConfig;
  value: FieldValue | undefined;
  optionSources: OptionSource[];
  ariaLabel: string;
  onChange(value: FieldValue | undefined): void;
}) {
  if (target.type === 'text' || target.type === 'textarea') {
    const text = typeof value === 'string' ? value : '';
    if (target.type === 'textarea') {
      return (
        <Input.TextArea
          aria-label={ariaLabel}
          rows={1}
          maxLength={target.maxLength}
          placeholder="请输入固定值"
          value={text}
          onChange={(event) =>
            onChange(
              event.target.value.length > 0 ? event.target.value : undefined,
            )
          }
        />
      );
    }
    return (
      <Input
        aria-label={ariaLabel}
        maxLength={target.maxLength}
        placeholder="请输入固定值"
        value={text}
        onChange={(event) =>
          onChange(
            event.target.value.length > 0 ? event.target.value : undefined,
          )
        }
      />
    );
  }
  if (target.type === 'number') {
    return (
      <InputNumber
        aria-label={ariaLabel}
        style={{ width: '100%' }}
        controls={false}
        placeholder="请输入固定值"
        value={typeof value === 'number' ? value : null}
        onChange={(next) =>
          onChange(typeof next === 'number' ? next : undefined)
        }
      />
    );
  }
  if (target.type === 'datetime') {
    const text = fixedDateTimeValue(value);
    const parsed = text ? dayjs(text) : null;
    const withTime = target.format === 'datetime';
    return (
      <DatePicker
        aria-label={ariaLabel}
        style={{ width: '100%' }}
        format={withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'}
        showTime={withTime ? { format: 'HH:mm' } : false}
        placeholder="请选择固定值"
        value={parsed?.isValid() ? parsed : null}
        onChange={(date) => {
          if (!date) {
            onChange(undefined);
            return;
          }
          onChange(
            withTime
              ? date.format('YYYY-MM-DD HH:mm:00')
              : date.format('YYYY-MM-DD'),
          );
        }}
      />
    );
  }
  if (target.type === 'select' && isFixedValueTarget(target)) {
    const select = target as SelectField;
    const sourceKey = selectSourceKey(select);
    const { items } = selectCandidates(
      select,
      emptySelectSourceCtx(optionSources),
    );
    const candidates = items.filter((item) => item.selectable);
    const multiple = select.selectMode === 'multiple';
    const selectedIds = Array.isArray(value)
      ? value
          .map((item) =>
            typeof item === 'object' && item !== null && 'id' in item
              ? String(item.id)
              : null,
          )
          .filter((id): id is ID => id !== null)
      : [];
    const byId = new Map(candidates.map((item) => [item.id, item]));
    return (
      <Select
        aria-label={ariaLabel}
        style={{ width: '100%' }}
        allowClear
        showSearch={{ optionFilterProp: 'label' }}
        placeholder="请选择固定值"
        mode={multiple ? 'multiple' : undefined}
        options={candidates.map((item) => ({
          value: item.id,
          label: item.label,
        }))}
        value={multiple ? selectedIds : (selectedIds[0] ?? undefined)}
        onChange={(next: ID | ID[] | undefined) => {
          const ids = Array.isArray(next)
            ? next
            : next === undefined || next === null
              ? []
              : [next];
          if (ids.length === 0 || sourceKey === null) {
            onChange(undefined);
            return;
          }
          const refs = ids
            .map((id) => byId.get(id))
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .map((item) => ({
              sourceId: sourceKey,
              id: item.id,
              label: item.label,
            }));
          onChange(refs.length > 0 ? refs : undefined);
        }}
      />
    );
  }
  return null;
}

/**
 * 「目标字段 → 来源」行组件（条件默认与节点默认值共用）：
 * 先选目标，再选来源种类，最后按种类选具体的字段或固定值。
 * 换目标字段后来源不再兼容时清空来源，并就地提示。
 */
export default function ValueAssignmentRow({
  targetFieldId,
  source,
  targetOptions,
  form,
  platform,
  optionSources,
  targetPlaceholder = '请选择目标字段',
  targetAriaLabel = '目标字段',
  sourceAriaLabel = '来源种类',
  canRemove = false,
  onChange,
  onRemove,
}: ValueAssignmentRowProps) {
  const { token } = theme.useToken();
  const [hint, setHint] = useState<string | undefined>(undefined);
  const target = targetFieldId ? form.fields[targetFieldId] : undefined;
  const candidates = target
    ? valueSourceCandidates(target, form, platform)
    : { kinds: [], fields: [] };
  const selectedKind = source?.kind;

  const handleTargetChange = (nextId: ID | undefined) => {
    const nextTarget = nextId ? form.fields[nextId] : undefined;
    const currentSource = source;
    let nextSource = currentSource;
    let nextHint: string | undefined;
    if (!nextId || !nextTarget) {
      nextSource = undefined;
    } else if (
      currentSource &&
      !isValueSourceDraftCompatible(currentSource, nextTarget, form, platform)
    ) {
      nextSource = undefined;
      nextHint = '来源与新的目标字段不兼容，已清空来源';
    } else if (
      currentSource?.kind === 'fixed' &&
      !isFixedValueCompatible(nextTarget, currentSource.value)
    ) {
      nextSource = { kind: 'fixed' };
      nextHint = '原固定值与新的目标字段不兼容，已清空固定值';
    }
    setHint(nextHint);
    onChange({ targetFieldId: nextId, source: nextSource });
  };

  const handleKindChange = (kind: ValueSourceDraft['kind'] | undefined) => {
    setHint(undefined);
    if (!kind) {
      onChange({ targetFieldId, source: undefined });
      return;
    }
    if (kind === 'field') {
      onChange({ targetFieldId, source: { kind: 'field' } });
    } else if (kind === 'fixed') {
      onChange({ targetFieldId, source: { kind: 'fixed' } });
    } else {
      onChange({ targetFieldId, source: { kind } });
    }
  };

  const removeButton = canRemove ? (
    <span
      style={{
        width: 24,
        flex: '0 0 24px',
        display: 'inline-flex',
        justifyContent: 'center',
      }}
    >
      <Tooltip title="删除该赋值">
        <Button
          type="text"
          size="small"
          danger
          aria-label="删除该赋值"
          icon={<DeleteOutlined />}
          style={{ padding: 0 }}
          onClick={onRemove}
        />
      </Tooltip>
    </span>
  ) : null;

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Select
          style={{ flex: 1, minWidth: 0 }}
          placeholder={targetPlaceholder}
          showSearch={{ optionFilterProp: 'label' }}
          options={targetOptions.map((item) => ({
            label: item.name,
            value: item.id,
          }))}
          value={targetFieldId}
          notFoundContent="暂无可选项"
          aria-label={targetAriaLabel}
          onChange={(value: ID | undefined) => handleTargetChange(value)}
        />
        <Select
          style={{ width: 140, flex: '0 0 140px' }}
          placeholder="请选择来源"
          options={candidates.kinds.map((kind) => ({
            value: kind,
            label: VALUE_SOURCE_KIND_LABELS[kind],
          }))}
          value={selectedKind}
          disabled={!target}
          notFoundContent="暂无可选项"
          aria-label={sourceAriaLabel}
          onChange={(value: ValueSourceDraft['kind'] | undefined) =>
            handleKindChange(value)
          }
        />
        {selectedKind === 'field' ? (
          <Select
            style={{ flex: 1, minWidth: 0 }}
            popupMatchSelectWidth={false}
            placeholder="请选择来源字段"
            showSearch={{ optionFilterProp: 'label' }}
            options={candidates.fields.map((ref) => ({
              label: fieldRefLabel(ref, form),
              value: fieldRefKey(ref),
            }))}
            value={source?.ref ? fieldRefKey(source.ref) : undefined}
            notFoundContent="暂无可选项"
            aria-label="来源字段"
            onChange={(value: string) => {
              const ref = candidates.fields.find(
                (item) => fieldRefKey(item) === value,
              );
              onChange({
                targetFieldId,
                source: ref ? { kind: 'field', ref } : { kind: 'field' },
              });
            }}
          />
        ) : selectedKind === 'fixed' && target ? (
          <div style={{ flex: 1, minWidth: 0 }}>
            <FixedValueControl
              target={target}
              value={source?.value}
              optionSources={optionSources}
              ariaLabel="固定值"
              onChange={(value) =>
                onChange({
                  targetFieldId,
                  source: { kind: 'fixed', value },
                })
              }
            />
          </div>
        ) : (
          <span style={{ flex: 1, minWidth: 0 }} />
        )}
        {removeButton}
      </div>
      {hint ? (
        <span style={{ fontSize: 13, color: token.colorWarning }}>{hint}</span>
      ) : null}
    </div>
  );
}
