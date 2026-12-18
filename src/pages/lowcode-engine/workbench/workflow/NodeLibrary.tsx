import {
  CaretRightFilled,
  CloseOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Tooltip } from 'antd';
import type { CSSProperties, ReactNode } from 'react';
import type { CanvasNodeKind } from '../../shared/workflow/canvas/types';
import './workflow.css';

interface LibraryItem {
  kind: CanvasNodeKind;
  label: string;
  tooltip: string;
  icon: ReactNode;
}

/** 工具栏宽度上限 96px：图标 + 名称竖向排列，整体保持紧凑。 */
export const NODE_LIBRARY_WIDTH = 96;

const BASE_ITEMS: LibraryItem[] = [
  {
    kind: 'start',
    label: '开始',
    tooltip: '开始节点',
    icon: <CaretRightFilled />,
  },
  {
    kind: 'approval',
    label: '审批',
    tooltip: '审批节点',
    icon: <UserOutlined />,
  },
  {
    kind: 'condition',
    label: '条件',
    tooltip: '条件节点',
    icon: <CloseOutlined />,
  },
  {
    kind: 'end',
    label: '结束',
    tooltip: '结束节点',
    icon: <span className="lc-wf-end-glyph" />,
  },
];

const PALETTE_STYLE: CSSProperties = {
  width: NODE_LIBRARY_WIDTH,
  maxWidth: NODE_LIBRARY_WIDTH,
  boxSizing: 'border-box',
  padding: 4,
  gap: 4,
};

const GROUP_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

const ITEM_STYLE: CSSProperties = {
  width: '100%',
  height: 34,
  minHeight: 34,
  justifyContent: 'flex-start',
  gap: 6,
  padding: '0 6px',
  boxSizing: 'border-box',
};

function LibraryButton({
  item,
  disabled,
  disabledTip,
  onCreate,
}: {
  item: LibraryItem;
  disabled?: boolean;
  disabledTip?: string;
  onCreate: (kind: CanvasNodeKind, event: Event) => void;
}) {
  const button = (
    <button
      type="button"
      className="lc-wf-lib-item lc-wf-focusable"
      aria-label={item.tooltip}
      draggable={!disabled}
      disabled={disabled}
      style={ITEM_STYLE}
      onClick={(event) => {
        if (disabled || event.detail === 0) {
          return;
        }
        onCreate(item.kind, event.nativeEvent);
      }}
      onDragStart={(event) => {
        if (disabled) {
          event.preventDefault();
          return;
        }
        event.dataTransfer?.setData('text/plain', item.kind);
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
        }
        onCreate(item.kind, event.nativeEvent);
      }}
    >
      <span className={`lc-wf-lib-icon lc-wf-lib-icon-${item.kind}`}>
        <span className="lc-wf-lib-icon-inner">{item.icon}</span>
      </span>
      <span className="lc-wf-lib-label">{item.label}</span>
    </button>
  );
  const tip = disabled && disabledTip ? disabledTip : item.tooltip;
  if (disabled) {
    return (
      <Tooltip title={tip}>
        <span className="lc-wf-lib-tooltip-wrap" style={{ width: '100%' }}>
          {button}
        </span>
      </Tooltip>
    );
  }
  return <Tooltip title={tip}>{button}</Tooltip>;
}

/** 左栏「流程组件库」：浮在画布上的紧凑竖向面板，图标 + 名称；拖拽 / 点击调用 bpmn-js create.start。 */
export default function NodeLibrary({
  hasStart,
  onCreate,
}: {
  hasStart: boolean;
  onCreate: (kind: CanvasNodeKind, event: Event) => void;
}) {
  return (
    <div
      className="lc-wf-palette"
      role="toolbar"
      aria-label="流程组件库"
      style={PALETTE_STYLE}
    >
      <div className="lc-wf-palette-group" style={GROUP_STYLE}>
        {BASE_ITEMS.map((item) => (
          <LibraryButton
            key={item.kind}
            item={item}
            disabled={item.kind === 'start' && hasStart}
            disabledTip={
              item.kind === 'start' && hasStart
                ? '只能有一个开始节点'
                : undefined
            }
            onCreate={onCreate}
          />
        ))}
      </div>
    </div>
  );
}
