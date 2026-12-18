import { Alert, Button, Modal, Radio, Select, Switch, Tooltip } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deepClone } from '../../engine/clone';
import {
  applyCategoryConfig,
  type CategoryAvailability,
  categoryAvailability,
  effectiveCountScope,
  normalizeCategoryDepth,
} from '../../engine/rules/category';
import {
  type CategoryConstraints,
  categoryConstraintsFor,
} from '../../engine/rules/categoryNodes';
import {
  emptyBusinessData,
  type SelectSourceCtx,
} from '../../engine/rules/selectSource';
import { ledgerService } from '../../engine/service';
import type { CategoryConfig, CategoryTreeField, ID } from '../../engine/types';
import InfoTip from '../../shared/InfoTip';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { useWorkbench } from '../WorkbenchContext';
import CategoryNodesModal from './CategoryNodesModal';

const LOAD_FAILED = '加载失败，请重新加载';
const CUSTOM_TOOLTIP = '表单中没有已启用的分类树组件';
const SELECTOR_TOOLTIP = '表单中没有已启用的单选选择器';
const NO_SOURCE_TEXT = '请先在表单中添加分类树组件或单选选择器';
const CUSTOM_LOCK_HINT = '选择本来源后，该组件的「必填」锁定为开启';
const DEPTH_HINT = '设置分类的最大层级（1–4 层）';
const FLAT_COUNT_TOOLTIP = '平铺分类只统计对应分类数据';
const HIDE_TREE_HINT = '关闭分类树只隐藏展示，保留来源配置、字段和记录归属';
const FIELD_REQUIRED_TEXT = '请选择引用字段';

const LABEL_STYLE = { fontSize: 14, fontWeight: 600, marginBottom: 8 };
const SECTION_STYLE = { marginBottom: 20 };
const HINT_STYLE = { color: '#595959', fontSize: 12 };

type CategorySource = 'custom' | 'selector';

interface CategoryDraft extends Omit<CategoryConfig, 'source'> {
  source: CategorySource | null;
}

interface SelectorOption {
  value: ID;
  label: string;
  hierarchical: boolean;
}

const DEPTH_OPTIONS: Array<{
  value: CategoryConfig['maxDepth'];
  label: string;
}> = [
  { value: 1, label: '1 层' },
  { value: 2, label: '2 层' },
  { value: 3, label: '3 层' },
  { value: 4, label: '4 层' },
];

const DEFAULT_CATEGORY: CategoryConfig = {
  source: 'custom',
  fieldId: null,
  structure: 'tree',
  maxDepth: 4,
  duplicateRule: 'forbidSameLevel',
  countScope: 'selfAndChildren',
  showTree: true,
  showCount: true,
};

interface SourceCardProps {
  selected: boolean;
  disabled: boolean;
  title: string;
  description: string;
  tooltip: string;
  onSelect(): void;
}

function SourceCard({
  selected,
  disabled,
  title,
  description,
  tooltip,
  onSelect,
}: SourceCardProps) {
  const card = (
    <div
      onClick={disabled ? undefined : onSelect}
      style={{
        flex: 1,
        minWidth: 0,
        border: selected ? '1px solid #1677ff' : '1px solid #d9d9d9',
        background: selected ? '#e6f4ff' : '#fff',
        borderRadius: 8,
        padding: '10px 12px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <Radio checked={selected} disabled={disabled} onChange={() => onSelect()}>
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          {title}
          <InfoTip
            label={title}
            title={disabled ? `${description}；${tooltip}` : description}
            fontSize={12}
          />
        </span>
      </Radio>
    </div>
  );
  return <div style={{ flex: 1, minWidth: 0, display: 'flex' }}>{card}</div>;
}

function RadioOption({
  value,
  title,
  description,
  disabled,
  tooltip,
}: {
  value: string;
  title: string;
  description: string;
  disabled?: boolean;
  tooltip?: string;
}) {
  const radio = (
    <Radio value={value} disabled={disabled}>
      <span
        style={{
          fontSize: 14,
          display: 'inline-flex',
          alignItems: 'center',
        }}
      >
        {title}
        <InfoTip
          label={title}
          title={
            disabled && tooltip ? `${description}；${tooltip}` : description
          }
          fontSize={12}
        />
      </span>
    </Radio>
  );
  return <div style={{ marginBottom: 12 }}>{radio}</div>;
}

interface CategorySettingsDrawerProps {
  open: boolean;
  onClose(): void;
}

/** 「分类树配置」抽屉（PRD 3.4「设置分类树展示」、5.5，原型 rId151 右侧）。 */
export default function CategorySettingsDrawer({
  open,
  onClose,
}: CategorySettingsDrawerProps) {
  const { snapshot, saveWith } = useWorkbench();
  const request = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const businessRequest = useServiceRequest(
    () => ledgerService.listBusinessData(),
    [],
  );
  const usersRequest = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsRequest = useServiceRequest(() => ledgerService.listDepts(), []);
  const rolesRequest = useServiceRequest(() => ledgerService.listRoles(), []);
  const loading =
    request.loading ||
    businessRequest.loading ||
    usersRequest.loading ||
    deptsRequest.loading ||
    rolesRequest.loading;
  const error =
    request.error ??
    businessRequest.error ??
    usersRequest.error ??
    deptsRequest.error ??
    rolesRequest.error;
  const selectCtx: SelectSourceCtx = useMemo(
    () => ({
      optionSources: request.data ?? [],
      businessData: businessRequest.data ?? emptyBusinessData(),
      users: usersRequest.data ?? [],
      depts: deptsRequest.data ?? [],
      roles: rolesRequest.data ?? [],
    }),
    [
      request.data,
      businessRequest.data,
      usersRequest.data,
      deptsRequest.data,
      rolesRequest.data,
    ],
  );
  const reloadAll = useCallback(() => {
    request.reload();
    businessRequest.reload();
    usersRequest.reload();
    deptsRequest.reload();
    rolesRequest.reload();
  }, [
    request.reload,
    businessRequest.reload,
    usersRequest.reload,
    deptsRequest.reload,
    rolesRequest.reload,
  ]);
  const [local, setLocal] = useState<CategoryDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [nodesOpen, setNodesOpen] = useState(false);
  const [nodesSaving, setNodesSaving] = useState(false);
  const initRef = useRef(false);
  const customInitRef = useRef(false);
  const savedSelectorRef = useRef<ID | null>(null);

  const availability: CategoryAvailability = useMemo(
    () => categoryAvailability(snapshot.form, selectCtx),
    [snapshot.form, selectCtx],
  );

  useEffect(() => {
    if (!open) {
      initRef.current = false;
      customInitRef.current = false;
      savedSelectorRef.current = null;
      setLocal(null);
      setSaving(false);
      setFieldError(null);
      setNodesOpen(false);
      setNodesSaving(false);
      return;
    }
    request.reload();
    businessRequest.reload();
    usersRequest.reload();
    deptsRequest.reload();
    rolesRequest.reload();
  }, [open]);

  useEffect(() => {
    if (!open || initRef.current || loading || error) {
      return;
    }
    initRef.current = true;
    const current = snapshot.list.category;
    savedSelectorRef.current =
      current?.source === 'selector' ? current.fieldId : null;

    let source: CategorySource | null = null;
    let fieldId: ID | null = null;
    if (current) {
      source = current.source;
      fieldId = current.fieldId;
    } else if (availability.customFieldId) {
      source = 'custom';
      fieldId = availability.customFieldId;
    } else if (availability.selectorCandidates.length > 0) {
      source = 'selector';
      fieldId = null;
    }

    const base = current ?? DEFAULT_CATEGORY;
    const candidate =
      source === 'selector'
        ? availability.selectorCandidates.find(
            (item) => item.fieldId === fieldId,
          )
        : undefined;
    const hierarchical =
      source === 'custom'
        ? base.structure === 'tree'
        : (candidate?.hierarchical ?? false);

    setLocal({
      ...deepClone(base),
      source,
      fieldId,
      maxDepth: normalizeCategoryDepth(base.maxDepth),
      countScope: effectiveCountScope(base, hierarchical),
    });
    customInitRef.current = current?.source === 'custom';
  }, [open, loading, error, request.data, availability, snapshot]);

  const handleCancel = useCallback(() => {
    setLocal(null);
    setFieldError(null);
    onClose();
  }, [onClose]);

  const patch = (next: Partial<CategoryDraft>) => {
    setLocal((previous) => (previous ? { ...previous, ...next } : previous));
  };

  const handleSelectCustom = () => {
    if (!availability.customFieldId) {
      return;
    }
    setFieldError(null);
    setLocal((previous) => {
      if (!previous) {
        return previous;
      }
      if (!customInitRef.current) {
        customInitRef.current = true;
        return {
          ...previous,
          source: 'custom',
          fieldId: availability.customFieldId,
          structure: 'tree',
          maxDepth: 4,
          duplicateRule: 'forbidSameLevel',
          countScope: 'selfAndChildren',
        };
      }
      return {
        ...previous,
        source: 'custom',
        fieldId: availability.customFieldId,
      };
    });
  };

  const handleSelectSelector = () => {
    if (availability.selectorCandidates.length === 0) {
      return;
    }
    setFieldError(null);
    setLocal((previous) => {
      if (!previous) {
        return previous;
      }
      const fieldId = savedSelectorRef.current;
      const candidate = fieldId
        ? availability.selectorCandidates.find(
            (item) => item.fieldId === fieldId,
          )
        : undefined;
      const countScope = fieldId
        ? candidate?.hierarchical
          ? 'selfAndChildren'
          : 'self'
        : previous.countScope;
      return { ...previous, source: 'selector', fieldId, countScope };
    });
  };

  const handleChangeField = (fieldId: ID) => {
    setFieldError(null);
    setLocal((previous) => {
      if (!previous) {
        return previous;
      }
      const candidate = availability.selectorCandidates.find(
        (item) => item.fieldId === fieldId,
      );
      const hierarchical = candidate?.hierarchical ?? false;
      const countScope = hierarchical
        ? previous.fieldId
          ? previous.countScope
          : 'selfAndChildren'
        : 'self';
      return { ...previous, fieldId, countScope };
    });
  };

  const selectorCandidate =
    local?.source === 'selector' && local.fieldId
      ? availability.selectorCandidates.find(
          (item) => item.fieldId === local.fieldId,
        )
      : undefined;
  const hierarchical =
    local?.source === 'custom'
      ? local.structure === 'tree'
      : (selectorCandidate?.hierarchical ?? false);
  const displayCountScope = hierarchyScope(local, hierarchical);

  const canConfirm =
    !!local &&
    local.source !== null &&
    !saving &&
    !loading &&
    !error &&
    (availability.customFieldId !== null ||
      availability.selectorCandidates.length > 0);

  const handleOk = async () => {
    if (!local || !canConfirm || local.source === null) {
      return;
    }
    if (local.source === 'selector' && !local.fieldId) {
      setFieldError(FIELD_REQUIRED_TEXT);
      return;
    }
    setFieldError(null);
    const next: CategoryConfig = {
      source: local.source,
      fieldId: local.fieldId,
      structure: local.structure,
      maxDepth: normalizeCategoryDepth(local.maxDepth),
      duplicateRule: local.duplicateRule,
      countScope: hierarchyScope(local, hierarchical),
      showTree: local.showTree,
      showCount: local.showCount,
    };
    setSaving(true);
    const result = await saveWith(
      (draft) => {
        applyCategoryConfig(draft, next);
      },
      {
        failureMessage: (reason) => `列表配置未保存：${reason}。请修正后重试`,
      },
    );
    setSaving(false);
    if (result) {
      onClose();
    }
  };

  const customFieldName =
    local?.source === 'custom' && local.fieldId
      ? snapshot.form.fields[local.fieldId]?.name
      : undefined;

  const maintainFieldId =
    local?.source === 'custom'
      ? (local.fieldId ?? availability.customFieldId)
      : null;
  const maintainFieldRaw = maintainFieldId
    ? snapshot.form.fields[maintainFieldId]
    : undefined;
  const maintainField: CategoryTreeField | null =
    maintainFieldRaw?.type === 'categoryTree' ? maintainFieldRaw : null;
  const maintainConstraints: CategoryConstraints =
    maintainFieldId && local
      ? {
          structure: local.structure,
          maxDepth: normalizeCategoryDepth(local.maxDepth),
          duplicateRule: local.duplicateRule,
        }
      : maintainFieldId
        ? categoryConstraintsFor(snapshot, maintainFieldId)
        : { structure: 'tree', maxDepth: 4, duplicateRule: 'forbidSameLevel' };

  const handleMaintainOk = async (
    nodes: CategoryTreeField['nodes'],
    removedIds: ID[],
  ) => {
    if (!maintainField) {
      return;
    }
    setNodesSaving(true);
    const result = await saveWith(
      (draft) => {
        const target = draft.form.fields[maintainField.id];
        if (!target || target.type !== 'categoryTree') {
          return;
        }
        target.nodes = deepClone(nodes);
        if (removedIds.length > 0) {
          target.defaultOptionIds = target.defaultOptionIds.filter(
            (optionId) => !removedIds.includes(optionId),
          );
          target.logicRules = (target.logicRules ?? [])
            .map((rule) => ({
              ...rule,
              triggerOptionIds: rule.triggerOptionIds.filter(
                (optionId) => !removedIds.includes(optionId),
              ),
            }))
            .filter((rule) => rule.triggerOptionIds.length > 0);
        }
      },
      {
        failureMessage: (reason) => `列表配置未保存：${reason}。请修正后重试`,
      },
    );
    setNodesSaving(false);
    if (result) {
      setNodesOpen(false);
    }
  };

  const renderBody = () => {
    if (loading) {
      return <div style={HINT_STYLE}>正在加载…</div>;
    }
    if (error) {
      return (
        <Alert
          type="error"
          showIcon
          title={LOAD_FAILED}
          action={
            <Button size="small" onClick={reloadAll}>
              重新加载
            </Button>
          }
        />
      );
    }
    if (!local) {
      return null;
    }

    return (
      <div>
        <div style={SECTION_STYLE}>
          <div style={LABEL_STYLE}>数据来源</div>
          <div style={{ display: 'flex', gap: 12 }}>
            <SourceCard
              selected={local.source === 'custom'}
              disabled={!availability.customFieldId}
              title="自定义新增分类"
              description="在本页面自行维护分类"
              tooltip={CUSTOM_TOOLTIP}
              onSelect={handleSelectCustom}
            />
            <SourceCard
              selected={local.source === 'selector'}
              disabled={availability.selectorCandidates.length === 0}
              title="引用表单选择器"
              description="引用已有表单的分类数据"
              tooltip={SELECTOR_TOOLTIP}
              onSelect={handleSelectSelector}
            />
          </div>
          {!availability.customFieldId &&
          availability.selectorCandidates.length === 0 ? (
            <div style={{ ...HINT_STYLE, marginTop: 8 }}>{NO_SOURCE_TEXT}</div>
          ) : null}

          {local.source === 'custom' ? (
            <div
              style={{
                marginTop: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{ fontSize: 14, display: 'flex', alignItems: 'center' }}
              >
                关联组件：{customFieldName ?? '—'}
                <InfoTip
                  label="关联组件"
                  title={CUSTOM_LOCK_HINT}
                  fontSize={12}
                />
              </div>
              {maintainField ? (
                <Button size="small" onClick={() => setNodesOpen(true)}>
                  维护分类
                </Button>
              ) : (
                <Tooltip title="请先添加并启用分类树组件">
                  <Button size="small" disabled>
                    维护分类
                  </Button>
                </Tooltip>
              )}
              {maintainField ? (
                <span style={HINT_STYLE}>
                  共 {maintainField.nodes.length} 个节点
                </span>
              ) : null}
            </div>
          ) : null}

          {local.source === 'selector' ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ marginBottom: 8 }}>
                <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>
                引用字段
              </div>
              <Select<ID, SelectorOption>
                aria-label="引用字段"
                style={{ width: '100%' }}
                value={local.fieldId ?? undefined}
                placeholder="请选择引用字段"
                showSearch={{ optionFilterProp: 'label' }}
                status={fieldError ? 'error' : undefined}
                options={availability.selectorCandidates.map((item) => ({
                  value: item.fieldId,
                  label: item.name,
                  hierarchical: item.hierarchical,
                }))}
                optionRender={(option) => (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span>{option.data.label}</span>
                    <span style={{ color: '#595959' }}>
                      {option.data.hierarchical ? '分级' : '平铺'}
                    </span>
                  </div>
                )}
                notFoundContent={
                  availability.selectorCandidates.length === 0
                    ? '暂无可选项'
                    : '未找到匹配选项'
                }
                onChange={(value) => handleChangeField(value)}
              />
              {fieldError ? (
                <div style={{ color: '#cf1322', fontSize: 12 }}>
                  {fieldError}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {local.source === 'custom' ? (
          <>
            <div style={SECTION_STYLE}>
              <div style={LABEL_STYLE}>分类结构</div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    whiteSpace: 'nowrap',
                  }}
                >
                  是否层级分类
                  <InfoTip
                    label="是否层级分类"
                    title="关闭为平铺分类，只有一层"
                    fontSize={12}
                  />
                </span>
                <Switch
                  aria-label="是否层级分类"
                  checked={local.structure === 'tree'}
                  onChange={(checked) => {
                    patch({
                      structure: checked ? 'tree' : 'flat',
                      countScope: checked ? local.countScope : 'self',
                    });
                  }}
                />
              </div>
              {local.structure === 'tree' ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    层级深度
                    <InfoTip
                      label="层级深度"
                      title={DEPTH_HINT}
                      fontSize={12}
                    />
                  </span>
                  <Select<CategoryConfig['maxDepth']>
                    aria-label="层级深度"
                    style={{ width: 120 }}
                    value={local.maxDepth}
                    options={DEPTH_OPTIONS}
                    onChange={(value) => patch({ maxDepth: value })}
                  />
                </div>
              ) : null}
            </div>

            <div style={SECTION_STYLE}>
              <div style={LABEL_STYLE}>分类重复规则</div>
              <Radio.Group
                value={local.duplicateRule}
                onChange={(event) => {
                  patch({
                    duplicateRule: event.target.value as
                      | 'forbidSameLevel'
                      | 'allow',
                  });
                }}
              >
                <RadioOption
                  value="forbidSameLevel"
                  title="同级不允许重复"
                  description="同一父级下分类名称不可重复"
                />
                <RadioOption
                  value="allow"
                  title="完全允许重复"
                  description="分类名称可在任意层级重复"
                />
              </Radio.Group>
            </div>
          </>
        ) : null}

        <div style={SECTION_STYLE}>
          <div style={LABEL_STYLE}>分类统计规则</div>
          <Radio.Group
            value={displayCountScope}
            onChange={(event) => {
              patch({
                countScope: event.target.value as 'self' | 'selfAndChildren',
              });
            }}
          >
            <RadioOption
              value="self"
              title="对应分类数据"
              description="仅统计归属于该分类的直接数据，不包含子分类"
            />
            <RadioOption
              value="selfAndChildren"
              title="对应分类数据及子数据"
              description="统计该分类及其所有子分类的数据（含多级子分类）"
              disabled={!hierarchical}
              tooltip={FLAT_COUNT_TOOLTIP}
            />
          </Radio.Group>
        </div>

        <div style={SECTION_STYLE}>
          <div style={LABEL_STYLE}>显示设置</div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
              显示分类树
              <InfoTip
                label="显示分类树"
                title={HIDE_TREE_HINT}
                fontSize={12}
              />
            </span>
            <Switch
              aria-label="显示分类树"
              checked={local.showTree}
              onChange={(checked) => patch({ showTree: checked })}
            />
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <span>显示统计</span>
            <Switch
              aria-label="显示统计"
              checked={local.showCount}
              onChange={(checked) => patch({ showCount: checked })}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      width={560}
      centered
      destroyOnHidden
      title="分类树配置"
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto', paddingTop: 8 } }}
      onCancel={() => {
        if (!saving) {
          handleCancel();
        }
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button disabled={saving} onClick={handleCancel}>
            取消
          </Button>
          <Button
            type="primary"
            loading={saving}
            disabled={!canConfirm}
            onClick={() => {
              void handleOk();
            }}
          >
            {saving ? '保存中…' : '确定'}
          </Button>
        </div>
      }
    >
      {renderBody()}
      <CategoryNodesModal
        open={nodesOpen}
        field={maintainField}
        constraints={maintainConstraints}
        saving={nodesSaving}
        onCancel={() => setNodesOpen(false)}
        onOk={(nodes, removedIds) => {
          void handleMaintainOk(nodes, removedIds);
        }}
      />
    </Modal>
  );
}

function hierarchyScope(
  local: CategoryDraft | null,
  hierarchical: boolean,
): 'self' | 'selfAndChildren' {
  if (!local || !hierarchical) {
    return 'self';
  }
  return local.countScope;
}
