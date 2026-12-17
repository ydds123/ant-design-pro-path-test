import {
  DeleteOutlined,
  HolderOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Button,
  Dropdown,
  Input,
  Modal,
  Radio,
  Select,
  Switch,
  Tooltip,
  theme,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { deepClone } from '../../engine/clone';
import {
  EFFECT_AFTER_OPERATION_KEYS,
  NODE_OPERATION_NAMES,
  NODE_OPERATION_ORDER,
  nextLevelNodes,
} from '../../engine/rules/workflowOperations';
import type {
  ApprovalNode,
  ID,
  NodeOperation,
  NodeOperationKey,
  WorkflowConfig,
  WorkflowNode,
} from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import { workflowCssVars } from '../../shared/workflow/tokens';
import { NODE_KIND_LABELS } from './ops';

const LABEL_MAX = 6;
const DESCRIPTION =
  '配置当前节点可执行的操作按钮：可选择操作类（主要操作/其他操作，一个节点最多两个主要操作，其余折叠到「更多」）；排在前面的主要操作显示为主按钮';
const EFFECT_TIP = '开启后对应操作后先走审批节点，审批通过操作才生效。';
const PRIMARY_FULL_TIP = '一个节点最多两个主要操作';
const EFFECT_UNSUPPORTED_TIP = '该操作不支持审批后生效';
const NO_NEXT_LEVEL_TIP = '当前节点没有可选的下一级节点';
const LABEL_ERROR = '按钮文案需为 1–6 个字';
const EFFECT_ERROR = '请选择审批后生效的节点';

interface OperationDraft extends NodeOperation {
  /** 开关是否打开（打开后还没选节点时仍记为 true，便于确定时校验）。 */
  effectEnabled: boolean;
}

interface RowError {
  label?: string;
  effect?: string;
}

type ErrorMap = Partial<Record<NodeOperationKey, RowError>>;

function toDraft(operations: NodeOperation[]): OperationDraft[] {
  return deepClone(operations).map((operation) => ({
    ...operation,
    effectEnabled: operation.effectAfterNodeId !== null,
  }));
}

function nodeOptionLabel(node: WorkflowNode): string {
  return `${node.name}-${NODE_KIND_LABELS[node.kind]}`;
}

interface OperationRowProps {
  operation: OperationDraft;
  primaryCount: number;
  nextLevel: WorkflowNode[];
  error?: RowError;
  onChange: (mutate: (draft: OperationDraft) => void) => void;
  onRemove: () => void;
}

function OperationRow({
  operation,
  primaryCount,
  nextLevel,
  error,
  onChange,
  onRemove,
}: OperationRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: operation.key });
  const operationName = NODE_OPERATION_NAMES[operation.key];
  const supportsEffect = EFFECT_AFTER_OPERATION_KEYS.has(operation.key);
  const hasNextLevel = nextLevel.length > 0;
  const effectDisabled = !supportsEffect || !hasNextLevel;
  const effectTooltip = !supportsEffect
    ? EFFECT_UNSUPPORTED_TIP
    : !hasNextLevel
      ? NO_NEXT_LEVEL_TIP
      : '';
  const primaryDisabled = primaryCount >= 2 && operation.category !== 'primary';
  const selectOptions = nextLevel.map((node) => ({
    value: node.id,
    label: nodeOptionLabel(node),
  }));
  if (
    operation.effectAfterNodeId &&
    !selectOptions.some(
      (option) => option.value === operation.effectAfterNodeId,
    )
  ) {
    selectOptions.push({
      value: operation.effectAfterNodeId,
      label: '（目标节点不在下一级节点中）',
    });
  }

  return (
    <div
      ref={setNodeRef}
      className="lc-wf-op-item"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
    >
      <div className="lc-wf-op-row">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="lc-wf-op-handle"
          aria-label={`拖动排序：${operationName}`}
        >
          <HolderOutlined />
        </button>
        <span className="lc-wf-op-name">{operationName}</span>
        <Input
          size="small"
          value={operation.label}
          aria-label={`${operationName}按钮文案`}
          placeholder="1–6 个字"
          status={error?.label ? 'error' : undefined}
          onChange={(event) =>
            onChange((draft) => {
              draft.label = event.target.value;
            })
          }
        />
        <Radio.Group
          size="small"
          value={operation.category}
          onChange={(event) => {
            const category = event.target.value as NodeOperation['category'];
            onChange((draft) => {
              draft.category = category;
            });
          }}
        >
          <Tooltip title={primaryDisabled ? PRIMARY_FULL_TIP : undefined}>
            <span className="lc-wf-op-radio-wrap">
              <Radio value="primary" disabled={primaryDisabled}>
                主要操作
              </Radio>
            </span>
          </Tooltip>
          <Radio value="other">其他操作</Radio>
        </Radio.Group>
        <div className="lc-wf-op-effect">
          <Tooltip title={effectTooltip || undefined}>
            <span className="lc-wf-op-effect-switch">
              <Switch
                size="small"
                aria-label={`${operationName}审批后生效`}
                disabled={effectDisabled}
                checked={!effectDisabled && operation.effectEnabled}
                onChange={(checked) =>
                  onChange((draft) => {
                    draft.effectEnabled = checked;
                    if (!checked) {
                      draft.effectAfterNodeId = null;
                    }
                  })
                }
              />
            </span>
          </Tooltip>
          <InfoTip
            title={EFFECT_TIP}
            label={`${operationName}审批后生效`}
            fontSize={12}
          />
          {operation.effectEnabled && !effectDisabled ? (
            <Select<ID>
              size="small"
              allowClear
              style={{ width: 128 }}
              aria-label={`${operationName}审批后生效节点`}
              placeholder="请选择节点"
              status={error?.effect ? 'error' : undefined}
              value={operation.effectAfterNodeId ?? undefined}
              options={selectOptions}
              onChange={(next) =>
                onChange((draft) => {
                  draft.effectAfterNodeId = next ?? null;
                })
              }
            />
          ) : null}
        </div>
        <Tooltip title="删除操作">
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            aria-label={`删除操作：${operationName}`}
            onClick={onRemove}
          />
        </Tooltip>
      </div>
      {error?.label ? (
        <div className="lc-wf-op-error" role="alert">
          {error.label}
        </div>
      ) : null}
      {error?.effect ? (
        <div className="lc-wf-op-error" role="alert">
          {error.effect}
        </div>
      ) : null}
    </div>
  );
}

export interface NodeOperationsModalProps {
  open: boolean;
  nodeName: string;
  nodeId: ID;
  workflow: WorkflowConfig;
  operations: ApprovalNode['operations'];
  onCancel: () => void;
  onSave: (operations: ApprovalNode['operations']) => void;
}

/**
 * 审批节点「节点操作配置」弹窗（契约 v2.3）：
 * 可拖拽排序的操作列表（按钮文案、主要/其他、审批后生效、删除），
 * 「新增操作」只能从尚未添加的通用操作里选。
 */
export default function NodeOperationsModal({
  open,
  nodeName,
  nodeId,
  workflow,
  operations,
  onCancel,
  onSave,
}: NodeOperationsModalProps) {
  const { token } = theme.useToken();
  const [draft, setDraft] = useState<OperationDraft[]>(() =>
    toDraft(operations),
  );
  const [errors, setErrors] = useState<ErrorMap>({});

  useEffect(() => {
    if (open) {
      setDraft(toDraft(operations));
      setErrors({});
    }
  }, [open, operations]);

  const nextLevel = useMemo(
    () => nextLevelNodes(workflow, nodeId),
    [workflow, nodeId],
  );
  const primaryCount = draft.filter(
    (operation) => operation.category === 'primary',
  ).length;
  const availableKeys = NODE_OPERATION_ORDER.filter(
    (key) => !draft.some((operation) => operation.key === key),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const patchOperation = (
    key: NodeOperationKey,
    mutate: (operation: OperationDraft) => void,
  ) => {
    setDraft((previous) =>
      previous.map((operation) => {
        if (operation.key !== key) {
          return operation;
        }
        const next = { ...operation };
        mutate(next);
        return next;
      }),
    );
    setErrors((previous) => {
      if (!previous[key]) {
        return previous;
      }
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const removeOperation = (key: NodeOperationKey) => {
    setDraft((previous) =>
      previous.filter((operation) => operation.key !== key),
    );
    setErrors((previous) => {
      if (!previous[key]) {
        return previous;
      }
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const addOperation = (key: NodeOperationKey) => {
    setDraft((previous) => {
      if (previous.some((operation) => operation.key === key)) {
        return previous;
      }
      const primaryUsed = previous.filter(
        (operation) => operation.category === 'primary',
      ).length;
      const prefersPrimary = key === 'approve' || key === 'draft';
      return [
        ...previous,
        {
          key,
          label: NODE_OPERATION_NAMES[key],
          category: prefersPrimary && primaryUsed < 2 ? 'primary' : 'other',
          effectAfterNodeId: null,
          effectEnabled: false,
        },
      ];
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setDraft((previous) => {
      const from = previous.findIndex(
        (operation) => operation.key === active.id,
      );
      const to = previous.findIndex((operation) => operation.key === over.id);
      if (from < 0 || to < 0) {
        return previous;
      }
      return arrayMove(previous, from, to);
    });
  };

  const handleSave = () => {
    const nextLevelIds = new Set(nextLevel.map((node) => node.id));
    const nextErrors: ErrorMap = {};
    for (const operation of draft) {
      const rowError: RowError = {};
      const label = operation.label.trim();
      if (label.length === 0 || label.length > LABEL_MAX) {
        rowError.label = LABEL_ERROR;
      }
      if (operation.effectEnabled) {
        if (
          !operation.effectAfterNodeId ||
          !nextLevelIds.has(operation.effectAfterNodeId)
        ) {
          rowError.effect = EFFECT_ERROR;
        }
      }
      if (rowError.label || rowError.effect) {
        nextErrors[operation.key] = rowError;
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    onSave(
      draft.map((operation) => ({
        key: operation.key,
        label: operation.label.trim(),
        category: operation.category,
        effectAfterNodeId: operation.effectEnabled
          ? operation.effectAfterNodeId
          : null,
      })),
    );
  };

  const addMenu = (
    <Tooltip
      title={availableKeys.length === 0 ? '已添加全部通用操作' : undefined}
    >
      <span style={{ display: 'block' }}>
        <Dropdown
          trigger={['click']}
          disabled={availableKeys.length === 0}
          menu={{
            items: availableKeys.map((key) => ({
              key,
              label: NODE_OPERATION_NAMES[key],
            })),
            onClick: ({ key }) => addOperation(key as NodeOperationKey),
          }}
        >
          <Button
            type="dashed"
            block
            icon={<PlusOutlined aria-hidden />}
            disabled={availableKeys.length === 0}
            style={{ marginTop: 12 }}
          >
            新增操作
          </Button>
        </Dropdown>
      </span>
    </Tooltip>
  );

  return (
    <Modal
      open={open}
      title={`节点操作配置${nodeName ? ` · ${nodeName}` : ''}`}
      width={720}
      destroyOnHidden
      onCancel={onCancel}
      styles={{
        body: {
          maxHeight: '60vh',
          overflowX: 'hidden',
          overflowY: 'auto',
        },
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" onClick={handleSave}>
            确定
          </Button>
        </div>
      }
    >
      <div className="lc-wf-operations-modal" style={workflowCssVars(token)}>
        <div className="lc-wf-hint">{DESCRIPTION}</div>
        {draft.length === 0 ? (
          <div className="lc-wf-hint">
            暂无可执行操作，请点击下方「新增操作」
          </div>
        ) : (
          <>
            <div className="lc-wf-op-head">
              <span />
              <span>操作项</span>
              <span>按钮文案</span>
              <span>操作类</span>
              <span>审批后生效</span>
              <span />
            </div>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={draft.map((operation) => operation.key)}
                strategy={verticalListSortingStrategy}
              >
                {draft.map((operation) => (
                  <OperationRow
                    key={operation.key}
                    operation={operation}
                    primaryCount={primaryCount}
                    nextLevel={nextLevel}
                    error={errors[operation.key]}
                    onChange={(mutate) => patchOperation(operation.key, mutate)}
                    onRemove={() => removeOperation(operation.key)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </>
        )}
        {addMenu}
      </div>
    </Modal>
  );
}
