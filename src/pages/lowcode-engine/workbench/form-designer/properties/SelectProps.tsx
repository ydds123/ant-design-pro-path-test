import { App, Button, Select, Tag, TreeSelect } from 'antd';
import { useState } from 'react';
import { validateFieldForPublish } from '../../../engine/rules/fieldProps';
import { ledgerService } from '../../../engine/service';
import type {
  FormConfig,
  ID,
  OptionItem,
  SelectField,
} from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import {
  ERROR_STYLE,
  HINT_STYLE,
  PropItem,
  type UpdateField,
} from './CommonProps';
import ConditionalDefaultsEditor from './ConditionalDefaultsEditor';
import SourcePickerModal, {
  optionSourceKindLabel,
  optionSourceModeLabel,
} from './SourcePickerModal';

export interface SelectPropsProps {
  field: SelectField;
  form: FormConfig;
  onUpdateField: UpdateField;
}

interface TreeNode {
  value: ID;
  title: string;
  disabled?: boolean;
  children?: TreeNode[];
}

function ancestorsEnabled(items: OptionItem[], parentId: ID | null): boolean {
  let current = parentId;
  const guard = new Set<ID>();
  while (current !== null && !guard.has(current)) {
    guard.add(current);
    const parent = items.find((item) => item.id === current);
    if (!parent) {
      return false;
    }
    if (!parent.enabled) {
      return false;
    }
    current = parent.parentId;
  }
  return true;
}

function buildTree(items: OptionItem[], parentId: ID | null): TreeNode[] {
  return items
    .filter((item) => item.parentId === parentId && item.enabled)
    .sort((left, right) => left.order - right.order)
    .map((item) => {
      const children = buildTree(items, item.id);
      const node: TreeNode = {
        value: item.id,
        title: item.label,
        disabled: !item.selectable,
      };
      if (children.length > 0) {
        node.children = children;
      }
      return node;
    });
}

/** 选择器的高级属性：选项来源、沿用范围与默认选项（PRD 3.3、5.4）。 */
export default function SelectProps({
  field,
  form,
  onUpdateField,
}: SelectPropsProps) {
  const { modal } = App.useApp();
  const [pickerOpen, setPickerOpen] = useState(false);
  const request = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const sources = request.data ?? [];
  const source = field.sourceId
    ? sources.find((item) => item.id === field.sourceId)
    : undefined;
  const publishMessages = validateFieldForPublish(field, form, sources);
  const update = (mutator: (target: SelectField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'select') {
        mutator(target);
      }
    });

  const multiple = source?.selectMode === 'multiple';
  const flatOptions = source
    ? source.items
        .filter(
          (item) =>
            item.enabled &&
            item.selectable &&
            ancestorsEnabled(source.items, item.parentId),
        )
        .sort((left, right) => left.order - right.order)
        .map((item) => ({ label: item.label, value: item.id }))
    : [];
  const treeData = source ? buildTree(source.items, null) : [];

  const handleConfirm = (sourceId: ID) => {
    setPickerOpen(false);
    if (sourceId === field.sourceId) {
      return;
    }
    const apply = () => {
      update((target) => {
        target.sourceId = sourceId;
        target.defaultOptionIds = [];
        target.conditionalDefaults = [];
      });
    };
    if (field.conditionalDefaults.length > 0) {
      modal.confirm({
        title: '更换选项来源',
        content: '更换来源会清空默认选项和条件默认，是否继续？',
        okText: '继续',
        cancelText: '取消',
        onOk: apply,
      });
      return;
    }
    apply();
  };

  let sourceSummary = null;
  if (field.sourceId) {
    if (source) {
      sourceSummary = (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 13 }}>{source.name}</span>
          <Tag color="blue">{optionSourceKindLabel(source)}</Tag>
          <Tag>{optionSourceModeLabel(source)}</Tag>
        </div>
      );
    } else if (request.loading) {
      sourceSummary = <div style={HINT_STYLE}>正在加载…</div>;
    } else {
      sourceSummary = (
        <div>
          <div style={ERROR_STYLE}>加载失败，请重新加载</div>
          <Button type="link" size="small" onClick={request.reload}>
            重新加载
          </Button>
        </div>
      );
    }
  }

  let defaultControl = null;
  if (!field.sourceId) {
    defaultControl = <Select disabled placeholder="请先选择选项来源" />;
  } else if (request.loading) {
    defaultControl = <Select disabled placeholder="正在加载…" />;
  } else if (request.error || !source) {
    defaultControl = (
      <div>
        <Select disabled placeholder="加载失败，请重新加载" />
        <Button type="link" size="small" onClick={request.reload}>
          重新加载
        </Button>
      </div>
    );
  } else if (source.hierarchical) {
    defaultControl = (
      <TreeSelect
        style={{ width: '100%' }}
        allowClear
        multiple={multiple}
        maxCount={multiple ? source.maxCount : undefined}
        showSearch={{
          filterTreeNode: (input, node) =>
            String(node.title ?? '').includes(input),
        }}
        treeDefaultExpandAll
        placeholder="请选择默认选项"
        treeData={treeData}
        value={
          multiple
            ? field.defaultOptionIds
            : (field.defaultOptionIds[0] ?? undefined)
        }
        onChange={(value: string | string[]) => {
          const next = Array.isArray(value) ? value : value ? [value] : [];
          update((target) => {
            target.defaultOptionIds = next;
          });
        }}
      />
    );
  } else {
    defaultControl = (
      <Select
        style={{ width: '100%' }}
        allowClear
        showSearch={{ optionFilterProp: 'label' }}
        placeholder="请选择默认选项"
        options={flatOptions}
        notFoundContent="暂无可选项"
        {...(multiple
          ? { mode: 'multiple' as const, maxCount: source.maxCount }
          : {})}
        value={
          multiple
            ? field.defaultOptionIds
            : (field.defaultOptionIds[0] ?? undefined)
        }
        onChange={(value: string | string[] | undefined) => {
          const next = Array.isArray(value) ? value : value ? [value] : [];
          update((target) => {
            target.defaultOptionIds = next;
          });
        }}
      />
    );
  }

  return (
    <>
      <PropItem label="选项来源" required warning={publishMessages.sourceId}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {sourceSummary}
          <Button size="small" onClick={() => setPickerOpen(true)}>
            {field.sourceId ? '选择来源' : '请选择选项来源'}
          </Button>
        </div>
      </PropItem>

      {source ? (
        <PropItem label="可选范围">
          <span style={HINT_STYLE}>
            沿用来源：{optionSourceModeLabel(source)}
          </span>
        </PropItem>
      ) : null}

      <PropItem label="默认选项" warning={publishMessages.defaultOptionIds}>
        {defaultControl}
      </PropItem>

      <ConditionalDefaultsEditor
        field={field}
        form={form}
        optionSources={sources}
        onUpdateField={onUpdateField}
      />

      <SourcePickerModal
        open={pickerOpen}
        currentSourceId={field.sourceId}
        onCancel={() => setPickerOpen(false)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
