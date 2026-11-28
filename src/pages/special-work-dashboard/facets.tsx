import type { TreeSelectProps } from 'antd';
import { Select, Tag, TreeSelect, theme } from 'antd';
import type { FC, ReactNode } from 'react';
import { applicantUnitNames } from './model';
import {
  kindKey,
  kindLabel,
  LIFECYCLE_STATUSES,
  type LifeCycleStatus,
  parseKindKey,
  TERMINATION_SUBSETS,
  type TerminationKind,
  WORK_TYPE_LEVELS,
  WORK_TYPES,
  type WorkLevel,
  type WorkStatus,
  type WorkType,
} from './types';

export interface FacetOption {
  value: string;
  label: string;
  count: number;
  unit: string;
}

export const facetOptions = (
  values: readonly string[],
  counts: Map<string, number>,
  unit: string,
  /** 需要把取值翻成另一种叫法时给（例如报警优先级「紧急」→「一级紧急报警」） */
  labelOf?: (value: string) => string,
): FacetOption[] =>
  values.map((value) => ({
    value,
    label: labelOf ? labelOf(value) : value,
    count: counts.get(value) ?? 0,
    unit,
  }));

export const FACET_SELECT = {
  mode: 'multiple' as const,
  allowClear: true,
  maxTagCount: 'responsive' as const,
  showSearch: { optionFilterProp: 'label' } as const,
  popupMatchSelectWidth: false,
  styles: { popup: { root: { minWidth: 220 } } },
} as const;

export const FacetOptionContent: FC<{
  label?: ReactNode;
  count?: number;
  unit?: string;
}> = ({ label, count, unit }) => {
  const { token } = theme.useToken();
  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 16,
        width: '100%',
      }}
    >
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <span
        style={{
          flex: 'none',
          color: token.colorTextTertiary,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {count ?? 0}
        <span style={{ marginLeft: 2 }}>{unit}</span>
      </span>
    </span>
  );
};

export const renderFacetOption = (option: {
  label?: ReactNode;
  data?: { count?: number; unit?: string };
}) => (
  <FacetOptionContent
    label={option.label}
    count={option.data?.count}
    unit={option.data?.unit}
  />
);

/**
 * 申请单位筛选：申请单位 = 企业申请部门（`applicantDeptName`），与「申请单位统计」图、
 * 明细「申请单位」列、导出同一口径；作业单位（谁来干活）不参与这里。
 *
 * 单位类型（企业部门 / 承包商公司）的前置下拉已移除：申请单位本来就是企业部门数据，
 * 没有第二个分支。承包商作业的票照样按提出申请的部门归集，不会被漏掉。
 */
export const ApplicantUnitFilter: FC<{
  applicantUnits: string[];
  unitCounts: Map<string, number>;
  onChange: (applicantUnits: string[]) => void;
}> = ({ applicantUnits, unitCounts, onChange }) => (
  <Select
    {...FACET_SELECT}
    aria-label="申请单位"
    placeholder="全部企业部门"
    style={{ minWidth: 216 }}
    value={applicantUnits}
    options={facetOptions(applicantUnitNames, unitCounts, '张')}
    optionRender={renderFacetOption}
    onChange={onChange}
  />
);

/** 「作业票种类」树的节点：父级是作业类型，子级是作业级别 */
export interface KindTreeNode {
  value: string;
  /** 下拉里显示的名字（后面跟条数） */
  title: string;
  /** 已选项标签里显示的名字（不带条数） */
  label: string;
  count: number;
  unit: string;
  children?: KindTreeNode[];
}

/** 树节点名称靠左、统计值贴右；父子层级只改变左侧缩进，不改变右侧数值列。 */
export const renderKindTreeTitle = (node?: KindTreeNode) =>
  node ? (
    <FacetOptionContent
      label={node.label}
      count={node.count}
      unit={node.unit}
    />
  ) : null;

/** 已选标签只显示名称；统计值只属于下拉选项，不带回选择框。 */
export const renderKindTag: NonNullable<TreeSelectProps['tagRender']> = ({
  value,
  closable,
  onClose,
}) => (
  <Tag
    closable={closable}
    onClose={onClose}
    variant="filled"
    style={{ marginInlineEnd: 4 }}
  >
    {kindLabel(parseKindKey(String(value)))}
  </Tag>
);

/**
 * 「作业票种类」的下拉树：类型是父级、级别是子级，不分级的类型自己就是叶子。
 *
 * 父级的条数 = 它下面各级别之和；勾父级等于一次性勾上它的全部级别——
 * 这也正是原来「作业类型」和「作业级别」两个下拉合起来想说的事，
 * 只是分开摆的时候，「动火全部级别 + 高处Ⅰ级」这种组合根本表达不出来。
 */
export const kindTreeData = (counts: Map<string, number>): KindTreeNode[] =>
  WORK_TYPES.map((workType: WorkType) => {
    const levels = WORK_TYPE_LEVELS[workType];
    if (levels.length === 0) {
      const key = kindKey({ workType, workLevel: '' });
      const count = counts.get(key) ?? 0;
      return {
        value: key,
        title: `${workType}（${count} 张）`,
        label: workType,
        count,
        unit: '张',
      };
    }
    const children = levels.map((level: WorkLevel) => {
      const kind = { workType, workLevel: level };
      const key = kindKey(kind);
      const count = counts.get(key) ?? 0;
      return {
        value: key,
        title: `${kindLabel(kind)}（${count} 张）`,
        label: kindLabel(kind),
        count,
        unit: '张',
      };
    });
    const total = children.reduce((acc, child) => acc + child.count, 0);
    return {
      value: kindKey({ workType, workLevel: '' }),
      title: `${workType}（${total} 张）`,
      label: workType,
      count: total,
      unit: '张',
      children,
    };
  });

// ---------------------------------------------------------------- 作业状态（含已终止子集）

const TERMINATED_STATUS = '已终止';
const terminatedSubsetKey = (kind: TerminationKind) =>
  `${TERMINATED_STATUS}|${kind}`;

/**
 * 作业状态树：五类生命周期，「已终止」展开成手动终止 / 自动终止两个子集。
 *
 * 源数据里是「已取消 / 已关闭」两个状态，看板把它们归并为「已终止」；
 * 这里再把子集放出来：筛「手动终止」时同时落到 lifecycleStatuses=['已终止']
 * 与 workStatuses=['已取消']，图、明细、导出的条数才对得上。
 */
export const statusTreeData = (
  lifecycleCounts: Map<string, number>,
  terminationCounts: Map<string, number>,
): KindTreeNode[] =>
  LIFECYCLE_STATUSES.map((status) => {
    if (status !== TERMINATED_STATUS) {
      const count = lifecycleCounts.get(status) ?? 0;
      return {
        value: status,
        title: `${status}（${count} 张）`,
        label: status,
        count,
        unit: '张',
      };
    }
    const children = TERMINATION_SUBSETS.map((item) => {
      const count = terminationCounts.get(item.kind) ?? 0;
      return {
        value: terminatedSubsetKey(item.kind),
        title: `${item.label}（${count} 张）`,
        label: item.label,
        count,
        unit: '张',
      };
    });
    const total = children.reduce((acc, child) => acc + child.count, 0);
    return {
      value: TERMINATED_STATUS,
      title: `${TERMINATED_STATUS}（${total} 张）`,
      label: TERMINATED_STATUS,
      count: total,
      unit: '张',
      children,
    };
  });

export interface LifecycleSelection {
  lifecycleStatuses: LifeCycleStatus[];
  workStatuses: WorkStatus[];
}

/** 树的选中键 → 筛选条件：父级「已终止」不细分，子集落到源系统状态 */
export const parseStatusKeys = (keys: string[]): LifecycleSelection => {
  const lifecycleStatuses = new Set<LifeCycleStatus>();
  const workStatuses = new Set<WorkStatus>();
  for (const key of keys) {
    if (key.startsWith(`${TERMINATED_STATUS}|`)) {
      const kind = key.slice(TERMINATED_STATUS.length + 1) as TerminationKind;
      const subset = TERMINATION_SUBSETS.find((item) => item.kind === kind);
      if (!subset) continue;
      lifecycleStatuses.add('已终止');
      workStatuses.add(subset.status);
      continue;
    }
    if (LIFECYCLE_STATUSES.includes(key as LifeCycleStatus)) {
      lifecycleStatuses.add(key as LifeCycleStatus);
    }
  }
  return {
    lifecycleStatuses: [...lifecycleStatuses],
    workStatuses: [...workStatuses],
  };
};

/** 筛选条件 → 树的选中键：子集单开时显示子集标签，两个子集都在时收回父级 */
export const statusKeysOf = (
  lifecycleStatuses: LifeCycleStatus[],
  workStatuses: WorkStatus[],
): string[] => {
  const keys: string[] = [];
  for (const status of lifecycleStatuses) {
    if (status !== TERMINATED_STATUS) {
      keys.push(status);
      continue;
    }
    const subsets = TERMINATION_SUBSETS.filter((item) =>
      workStatuses.includes(item.status),
    );
    if (subsets.length === 0 || subsets.length === TERMINATION_SUBSETS.length) {
      keys.push(TERMINATED_STATUS);
    } else {
      keys.push(terminatedSubsetKey(subsets[0].kind));
    }
  }
  return keys;
};

/** 作业状态筛选：树形多选，已终止可展开到手动终止 / 自动终止 */
export const LifecycleStatusFilter: FC<{
  lifecycleStatuses: LifeCycleStatus[];
  workStatuses: WorkStatus[];
  lifecycleCounts: Map<string, number>;
  terminationCounts: Map<string, number>;
  onChange: (selection: LifecycleSelection) => void;
}> = ({
  lifecycleStatuses,
  workStatuses,
  lifecycleCounts,
  terminationCounts,
  onChange,
}) => (
  <TreeSelect
    multiple
    treeCheckable
    showSearch
    allowClear
    treeDefaultExpandAll
    showCheckedStrategy={TreeSelect.SHOW_PARENT}
    maxTagCount="responsive"
    placeholder="全部状态"
    style={{ minWidth: 216 }}
    popupMatchSelectWidth={false}
    styles={{ popup: { root: { minWidth: 240 } } }}
    treeNodeFilterProp="title"
    treeNodeLabelProp="label"
    value={statusKeysOf(lifecycleStatuses, workStatuses)}
    treeData={statusTreeData(lifecycleCounts, terminationCounts)}
    treeTitleRender={renderKindTreeTitle}
    onChange={(keys: string[]) => onChange(parseStatusKeys(keys))}
  />
);
