/**
 * 状态写值（契约 v2.0，Q-通用说明第 2 节）。
 * 记录的 sys.status 写状态字典的选项 id；配置为 null 时保持原值不变。
 * 纯函数，不依赖 React 与 store。
 */
import {
  DEFAULT_WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_DICT_ID,
  WORKFLOW_STATUS_OPTION_IDS,
} from '../constants';
import type { ID, OptionSource, WorkflowConfig } from '../types';

export type StatusOptionColor =
  | 'default'
  | 'processing'
  | 'success'
  | 'warning'
  | 'error';

export interface ResolvedStatusOption {
  optionId: ID;
  label: string;
  color: StatusOptionColor;
  /** 选项所属的状态字典；回退到默认状态标签时为空串 */
  sourceId: ID;
  sourceName: string;
}

export type StatusPlatform =
  | { optionSources?: OptionSource[] | null }
  | OptionSource[]
  | null
  | undefined;

const DEFAULT_STATUS_COLORS: Record<string, StatusOptionColor> = {
  [WORKFLOW_STATUS_OPTION_IDS.draft]: 'default',
  [WORKFLOW_STATUS_OPTION_IDS.pending]: 'warning',
  [WORKFLOW_STATUS_OPTION_IDS.processing]: 'processing',
  [WORKFLOW_STATUS_OPTION_IDS.approved]: 'success',
  [WORKFLOW_STATUS_OPTION_IDS.rejected]: 'error',
  [WORKFLOW_STATUS_OPTION_IDS.withdrawn]: 'default',
  [WORKFLOW_STATUS_OPTION_IDS.terminated]: 'error',
};

/**
 * 在全部状态字典里解析选项 id（Q06-3）：
 * 历史记录保留写入时的选项 id，按它所属的那个字典显示标签与颜色，
 * 不先回退到默认标签；只有全部字典都找不到时才按默认状态字典兜底。
 */
export function resolveStatusOption(
  optionId: ID | null | undefined,
  platform: StatusPlatform,
): ResolvedStatusOption | null {
  if (!optionId) {
    return null;
  }
  const sources = Array.isArray(platform)
    ? platform
    : (platform?.optionSources ?? []);
  for (const source of sources) {
    const option = source.items.find((item) => item.id === optionId);
    if (option) {
      return {
        optionId,
        label: option.label,
        color: option.color ?? 'default',
        sourceId: source.id,
        sourceName: source.name,
      };
    }
  }
  const label = DEFAULT_WORKFLOW_STATUS_LABELS[optionId];
  if (label) {
    return {
      optionId,
      label,
      color: DEFAULT_STATUS_COLORS[optionId] ?? 'default',
      sourceId: WORKFLOW_STATUS_DICT_ID,
      sourceName: '',
    };
  }
  return {
    optionId,
    label: optionId,
    color: 'default',
    sourceId: '',
    sourceName: '',
  };
}

export type NextStatusEvent =
  | { type: 'notInvolved' }
  | { type: 'saveDraft' }
  | { type: 'advanceToNode'; nodeId: ID }
  | { type: 'advanceToEnd'; nodeId: ID }
  | { type: 'terminate' }
  | { type: 'backToStart' }
  | { type: 'backToNode'; nodeId: ID }
  | { type: 'withdraw' }
  | { type: 'unchanged' };

function nodeStatusOptionId(
  config: WorkflowConfig,
  nodeId: ID,
): ID | null | undefined {
  const node = config.nodes.find((item) => item.id === nodeId);
  if (!node) {
    return undefined;
  }
  if (
    node.kind === 'start' ||
    node.kind === 'approval' ||
    node.kind === 'end'
  ) {
    return node.statusOptionId;
  }
  return undefined;
}

export type NextStatusResult =
  | { action: 'set'; statusOptionId: ID | null }
  | { action: 'keep' };

const KEEP: NextStatusResult = { action: 'keep' };

function setOption(optionId: ID | null | undefined): NextStatusResult {
  if (!optionId) {
    return KEEP;
  }
  return { action: 'set', statusOptionId: optionId };
}

/**
 * 返回要写入的选项 id（或「不变」，契约 v3.0 的 sys.status 规则）：
 * - notInvolved：不涉及审批的台账写 null；
 * - saveDraft：开始节点的状态；
 * - advanceToNode：到达的审批节点的状态；
 * - advanceToEnd：到达的结束节点的状态；
 * - backToStart / backToNode：写退回目标节点的节点状态（退回发起人即开始节点的状态）；
 * - withdraw：写开始节点的状态；
 * - terminate：不改 sys.status（展示时按实例 terminated 显示灰色「已终止」）；
 * - unchanged：比例未达成、转办等不变更状态。
 */
export function nextStatus(
  config: WorkflowConfig,
  event: NextStatusEvent,
): NextStatusResult {
  switch (event.type) {
    case 'notInvolved':
      return { action: 'set', statusOptionId: null };
    case 'saveDraft': {
      const start = config.nodes.find((node) => node.kind === 'start');
      return start ? setOption(start.statusOptionId) : KEEP;
    }
    case 'advanceToNode': {
      const node = config.nodes.find(
        (item) => item.id === event.nodeId && item.kind === 'approval',
      );
      return node && node.kind === 'approval'
        ? setOption(node.statusOptionId)
        : KEEP;
    }
    case 'advanceToEnd': {
      const node = config.nodes.find(
        (item) => item.id === event.nodeId && item.kind === 'end',
      );
      return node && node.kind === 'end'
        ? setOption(node.statusOptionId)
        : KEEP;
    }
    case 'terminate':
      return KEEP;
    case 'backToStart': {
      const start = config.nodes.find((node) => node.kind === 'start');
      return start ? setOption(start.statusOptionId) : KEEP;
    }
    case 'backToNode': {
      const optionId = nodeStatusOptionId(config, event.nodeId);
      return optionId === undefined ? KEEP : setOption(optionId ?? null);
    }
    case 'withdraw': {
      const start = config.nodes.find((node) => node.kind === 'start');
      return start ? setOption(start.statusOptionId) : KEEP;
    }
    case 'unchanged':
      return KEEP;
  }
}
