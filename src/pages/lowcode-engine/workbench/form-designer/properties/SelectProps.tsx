import { App, Button, Radio, Select, Tag, Tooltip, TreeSelect } from 'antd';
import { type ReactNode, useMemo, useState } from 'react';
import {
  SELECT_SOURCE_TYPES,
  selectSourceTypeLabel,
} from '../../../engine/constants';
import { createCustomOptionId } from '../../../engine/rules/fieldFactory';
import { validateFieldForPublish } from '../../../engine/rules/fieldProps';
import { removeOptionRuleRefs } from '../../../engine/rules/fieldRefCleanup';
import {
  canHaveDefault,
  canHaveRules,
  emptyBusinessData,
  type SelectSourceCtx,
  selectCandidates,
  selectModeLocked,
} from '../../../engine/rules/selectSource';
import { ledgerService } from '../../../engine/service';
import type {
  FormConfig,
  ID,
  OptionItem,
  SelectField,
  SelectSourceType,
} from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { useWorkbench } from '../../WorkbenchContext';
import {
  ERROR_STYLE,
  HINT_STYLE,
  PropGroup,
  PropItem,
  type UpdateField,
} from './CommonProps';
import CustomOptionsModal from './CustomOptionsModal';
import DeptRangeModal from './DeptRangeModal';
import DictPickerModal from './DictPickerModal';
import LogicOptionsModal from './LogicOptionsModal';
import LogicRulesModal from './LogicRulesModal';
import NodeValueDefaultEditor from './NodeValueDefaultEditor';
import { canShowNodeValueDefault } from './nodeValueConfig';
import {
  optionRuleSummary,
  validateOptionRulesForPublish,
} from './optionRuleValidation';
import PersonRangeModal from './PersonRangeModal';

export interface SelectPropsProps {
  field: SelectField;
  form: FormConfig;
  onUpdateField: UpdateField;
  /** 高级属性内的二级分组「条件默认」，紧随默认选项之后。 */
  conditionalSlot?: ReactNode;
}

interface TreeNode {
  value: ID;
  title: string;
  disabled?: boolean;
  children?: TreeNode[];
}

function buildOptionTree(items: OptionItem[], parentId: ID | null): TreeNode[] {
  return items
    .filter((item) => item.parentId === parentId)
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((item) => {
      const children = buildOptionTree(items, item.id);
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

function personRangeSummary(field: SelectField): string {
  const deptCount = field.personRange?.deptIds.length ?? 0;
  const roleCount = field.personRange?.roleIds.length ?? 0;
  const parts: string[] = [];
  if (deptCount > 0) {
    parts.push(`${deptCount} 个部门`);
  }
  if (roleCount > 0) {
    parts.push(`${roleCount} 个角色`);
  }
  return parts.length > 0 ? parts.join('、') : '不限';
}

/**
 * 选择器的高级属性（契约 v1.2，顺序对齐现有「票据配置」）：
 * 选项来源 → 可选范围 → 默认选项 → 选择方式 → 是否逻辑表单。
 */
export default function SelectProps({
  field,
  form,
  onUpdateField,
  conditionalSlot,
}: SelectPropsProps) {
  const { modal } = App.useApp();
  const { ledger, snapshot, updateSnapshot } = useWorkbench();
  const [dictOpen, setDictOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [logicOpen, setLogicOpen] = useState(false);
  const [logicOptionsOpen, setLogicOptionsOpen] = useState(false);

  const sourcesRequest = useServiceRequest(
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
    sourcesRequest.loading ||
    businessRequest.loading ||
    usersRequest.loading ||
    deptsRequest.loading ||
    rolesRequest.loading;
  const loadError =
    sourcesRequest.error ??
    businessRequest.error ??
    usersRequest.error ??
    deptsRequest.error ??
    rolesRequest.error;
  const reloadAll = () => {
    sourcesRequest.reload();
    businessRequest.reload();
    usersRequest.reload();
    deptsRequest.reload();
    rolesRequest.reload();
  };

  const selectCtx: SelectSourceCtx = useMemo(
    () => ({
      optionSources: sourcesRequest.data ?? [],
      businessData: businessRequest.data ?? emptyBusinessData(),
      users: usersRequest.data ?? [],
      depts: deptsRequest.data ?? [],
      roles: rolesRequest.data ?? [],
    }),
    [
      sourcesRequest.data,
      businessRequest.data,
      usersRequest.data,
      deptsRequest.data,
      rolesRequest.data,
    ],
  );

  const publishMessages = validateFieldForPublish(field, form, selectCtx);
  const optionRuleWarning =
    validateOptionRulesForPublish(field, form, selectCtx).join('；') ||
    undefined;
  const showNodeValue = canShowNodeValueDefault(snapshot, field);
  const { items, hierarchical } = selectCandidates(field, selectCtx);
  const selectableItems = items.filter((item) => item.selectable);
  const update = (mutator: (target: SelectField) => void) =>
    onUpdateField(field.id, (target) => {
      if (target.type === 'select') {
        mutator(target);
      }
    });

  const multiple = field.selectMode === 'multiple';
  const lockedMode = selectModeLocked(field.sourceType);
  const source = field.sourceId
    ? (sourcesRequest.data ?? []).find((item) => item.id === field.sourceId)
    : undefined;

  const hasRangeConfig =
    field.customOptions.length > 0 ||
    field.personRange !== null ||
    field.deptRange !== null;
  const hasAnyConfig =
    hasRangeConfig ||
    field.defaultOptionIds.length > 0 ||
    field.conditionalDefaults.length > 0 ||
    field.logicRules.length > 0 ||
    field.optionRules.length > 0;

  const applySourceType = (next: SelectSourceType) => {
    update((target) => {
      target.sourceType = next;
      target.sourceId = null;
      target.customOptions =
        next === 'custom'
          ? [
              {
                id: createCustomOptionId(),
                label: '自定义1',
                order: 10,
                enabled: true,
              },
            ]
          : [];
      target.personRange = null;
      target.deptRange = null;
      target.defaultOptionIds = [];
      target.conditionalDefaults = [];
      target.logicRules = [];
      target.optionRules = [];
      target.selectMode = 'single';
      if (
        next !== 'employee' &&
        next !== 'contractorPerson' &&
        next !== 'mixPerson'
      ) {
        target.valueDefault = { mode: 'manual', nodeId: null };
      }
    });
  };

  const handleSourceTypeChange = (next: SelectSourceType) => {
    if (next === field.sourceType) {
      return;
    }
    if (hasAnyConfig) {
      modal.confirm({
        title: '更换选项来源',
        content:
          '更换来源会清空可选范围、默认选项、条件默认、逻辑表单和逻辑选项，是否继续？',
        okText: '继续',
        okButtonProps: { danger: true },
        cancelText: '取消',
        autoFocusButton: 'cancel',
        onOk: () => applySourceType(next),
      });
      return;
    }
    applySourceType(next);
  };

  const handleSelectMode = (next: 'single' | 'multiple') => {
    if (next === field.selectMode) {
      return;
    }
    update((target) => {
      target.selectMode = next;
      target.defaultOptionIds = [];
    });
  };

  const handleLogicToggle = (next: boolean) => {
    if (next) {
      setLogicOpen(true);
      return;
    }
    const close = () =>
      update((target) => {
        target.logicRules = [];
      });
    if (field.logicRules.length > 0) {
      modal.confirm({
        title: '关闭逻辑表单',
        content: '关闭后将清空逻辑表单规则，是否继续？',
        okText: '继续',
        okButtonProps: { danger: true },
        cancelText: '取消',
        autoFocusButton: 'cancel',
        onOk: close,
      });
      return;
    }
    close();
  };

  const treeData = hierarchical ? buildOptionTree(items, null) : [];
  const flatOptions = selectableItems.map((item) => ({
    value: item.id,
    label: item.label,
  }));

  let defaultControl = null;
  if (loading) {
    defaultControl = <Select disabled placeholder="正在加载…" />;
  } else if (loadError) {
    defaultControl = (
      <div>
        <Select disabled placeholder="加载失败，请重新加载" />
        <Button type="link" size="small" onClick={reloadAll}>
          重新加载
        </Button>
      </div>
    );
  } else if (hierarchical) {
    defaultControl = (
      <TreeSelect
        style={{ width: '100%' }}
        allowClear
        multiple={multiple}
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
        {...(multiple ? { mode: 'multiple' as const } : {})}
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

  let rangeControl = null;
  let rangeHint: string | undefined;
  switch (field.sourceType) {
    case 'custom':
      rangeControl = (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button size="small" onClick={() => setCustomOpen(true)}>
            配置选项
          </Button>
          <span style={HINT_STYLE}>{field.customOptions.length} 个选项</span>
        </div>
      );
      break;
    case 'dict':
      rangeControl = (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button size="small" onClick={() => setDictOpen(true)}>
            选择字典
          </Button>
          <span style={source ? undefined : HINT_STYLE}>
            {source ? source.name : '未选择字典'}
          </span>
        </div>
      );
      break;
    case 'employee':
      rangeControl = (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button size="small" onClick={() => setPersonOpen(true)}>
            人员范围
          </Button>
          <span style={HINT_STYLE}>{personRangeSummary(field)}</span>
        </div>
      );
      break;
    case 'dept':
      rangeControl = (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button size="small" onClick={() => setDeptOpen(true)}>
            部门范围
          </Button>
          <span style={HINT_STYLE}>
            {field.deptRange && field.deptRange.deptIds.length > 0
              ? `${field.deptRange.deptIds.length} 个部门`
              : '不限'}
          </span>
        </div>
      );
      break;
    case 'area':
    case 'analysisObject':
    case 'analysisUnit':
    case 'measure':
    case 'workPermit':
    case 'contractorPerson':
    case 'mixPerson':
    case 'contractorCompany':
    case 'empCert':
    case 'contractorCert':
    case 'mixCert':
    case 'deptOrCompany':
    case 'mobileCamera':
      rangeControl = null;
      rangeHint = `取平台${selectSourceTypeLabel(field.sourceType)}数据，无需配置`;
      break;
    default:
      rangeControl = <span style={HINT_STYLE}>请先选择选项来源</span>;
  }

  const logicEnabled = field.logicRules.length > 0;

  return (
    <>
      <PropItem label="选项来源" required warning={publishMessages.sourceType}>
        <Select
          style={{ width: '100%' }}
          placeholder="请选择选项来源"
          value={field.sourceType ?? undefined}
          options={SELECT_SOURCE_TYPES.map((item) => ({
            value: item.type,
            label: item.label,
          }))}
          showSearch={{ optionFilterProp: 'label' }}
          onChange={(value) =>
            handleSourceTypeChange(value as SelectSourceType)
          }
        />
      </PropItem>

      <PropItem
        label="可选范围"
        required={field.sourceType === 'custom' || field.sourceType === 'dict'}
        warning={publishMessages.customOptions ?? publishMessages.sourceId}
        hint={rangeHint}
      >
        {rangeControl}
      </PropItem>

      {canHaveDefault(field.sourceType) ? (
        <PropItem label="默认选项" warning={publishMessages.defaultOptionIds}>
          {defaultControl}
        </PropItem>
      ) : null}

      {conditionalSlot}

      {showNodeValue ? (
        <div style={{ marginBottom: 16 }}>
          <PropGroup title="默认值">
            <NodeValueDefaultEditor
              field={field}
              snapshot={snapshot}
              onUpdateField={onUpdateField}
            />
          </PropGroup>
        </div>
      ) : null}

      {canHaveRules(field.sourceType) ? (
        <PropItem label="逻辑选项" warning={optionRuleWarning}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button size="small" onClick={() => setLogicOptionsOpen(true)}>
              配置
            </Button>
            <span style={HINT_STYLE}>{optionRuleSummary(field)}</span>
          </div>
        </PropItem>
      ) : null}

      <PropItem label="选择方式" required warning={publishMessages.selectMode}>
        <Radio.Group
          value={field.selectMode}
          onChange={(event) =>
            handleSelectMode(event.target.value as 'single' | 'multiple')
          }
        >
          <Radio value="single">单选</Radio>
          {lockedMode === 'single' ? (
            <Tooltip title="区域只能单选">
              <span style={{ display: 'inline-block', marginInlineStart: 8 }}>
                <Radio value="multiple" disabled>
                  多选
                </Radio>
              </span>
            </Tooltip>
          ) : (
            <Radio value="multiple" style={{ marginInlineStart: 8 }}>
              多选
            </Radio>
          )}
        </Radio.Group>
      </PropItem>

      {canHaveRules(field.sourceType) ? (
        <PropItem label="是否逻辑表单" required>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Radio.Group
              value={logicEnabled ? 'yes' : 'no'}
              onChange={(event) =>
                handleLogicToggle(event.target.value === 'yes')
              }
            >
              <Radio value="no">否</Radio>
              <Radio value="yes">是</Radio>
            </Radio.Group>
            <Button
              size="small"
              disabled={!logicEnabled}
              onClick={() => setLogicOpen(true)}
            >
              配置
            </Button>
            {logicEnabled ? (
              <Tag color="cyan">{field.logicRules.length} 条规则</Tag>
            ) : null}
          </div>
        </PropItem>
      ) : null}

      {loadError ? (
        <div>
          <div style={ERROR_STYLE}>候选数据加载失败，请重新加载</div>
          <Button size="small" onClick={reloadAll}>
            重新加载
          </Button>
        </div>
      ) : null}

      <DictPickerModal
        open={dictOpen}
        currentSourceId={field.sourceId}
        onCancel={() => setDictOpen(false)}
        onConfirm={(sourceId) => {
          setDictOpen(false);
          update((target) => {
            target.sourceId = sourceId;
            target.defaultOptionIds = [];
            target.conditionalDefaults = [];
            target.logicRules = [];
          });
        }}
      />
      <CustomOptionsModal
        open={customOpen}
        field={field}
        ledgerId={ledger?.id ?? null}
        onCancel={() => setCustomOpen(false)}
        onSave={(options) => {
          setCustomOpen(false);
          updateSnapshot((draft) => {
            const target = draft.form.fields[field.id];
            if (!target || target.type !== 'select') {
              return;
            }
            const nextIds = new Set(options.map((option) => option.id));
            const removedIds = new Set(
              target.customOptions
                .map((option) => option.id)
                .filter((id) => !nextIds.has(id)),
            );
            target.customOptions = options;
            const validIds = new Set(
              options.filter((option) => option.enabled).map((o) => o.id),
            );
            target.defaultOptionIds = target.defaultOptionIds.filter((id) =>
              validIds.has(id),
            );
            target.conditionalDefaults = target.conditionalDefaults.filter(
              (rule) => validIds.has(rule.triggerOptionId),
            );
            target.logicRules = target.logicRules.filter((rule) =>
              rule.triggerOptionIds.every((id) => validIds.has(id)),
            );
            removeOptionRuleRefs(target, removedIds);
            if (removedIds.size > 0) {
              // 其他字段的逻辑选项条件引用了本字段被删除的选项时同步清理。
              for (const other of Object.values(draft.form.fields)) {
                if (other.type !== 'select' || other.id === field.id) {
                  continue;
                }
                removeOptionRuleRefs(other, removedIds);
              }
            }
          });
        }}
      />
      <PersonRangeModal
        open={personOpen}
        deptIds={field.personRange?.deptIds ?? []}
        roleIds={field.personRange?.roleIds ?? []}
        onCancel={() => setPersonOpen(false)}
        onSave={(range) => {
          setPersonOpen(false);
          update((target) => {
            target.personRange =
              range.deptIds.length === 0 && range.roleIds.length === 0
                ? null
                : range;
          });
        }}
      />
      <DeptRangeModal
        open={deptOpen}
        deptIds={field.deptRange?.deptIds ?? []}
        onCancel={() => setDeptOpen(false)}
        onSave={(deptIds) => {
          setDeptOpen(false);
          update((target) => {
            target.deptRange = deptIds.length === 0 ? null : { deptIds };
          });
        }}
      />
      <LogicRulesModal
        open={logicOpen}
        field={field}
        form={form}
        selectCtx={selectCtx}
        onCancel={() => setLogicOpen(false)}
        onSave={(rules) => {
          setLogicOpen(false);
          update((target) => {
            target.logicRules = rules;
          });
        }}
      />
      <LogicOptionsModal
        open={logicOptionsOpen}
        field={field}
        form={form}
        selectCtx={selectCtx}
        onCancel={() => setLogicOptionsOpen(false)}
        onSave={(rules) => {
          setLogicOptionsOpen(false);
          update((target) => {
            target.optionRules = rules;
          });
        }}
      />
    </>
  );
}
