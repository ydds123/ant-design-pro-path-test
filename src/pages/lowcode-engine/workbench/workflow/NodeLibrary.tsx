import {
  CaretRightFilled,
  CloseOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Tooltip } from 'antd';
import type { ReactNode } from 'react';
import type { CanvasNodeKind } from '../../shared/workflow/canvas/types';
import './workflow.css';

interface LibraryItem {
  kind: CanvasNodeKind;
  label: string;
  icon: ReactNode;
}

const BASE_ITEMS: LibraryItem[] = [
  {
    kind: 'start',
    label: '开始节点',
    icon: <CaretRightFilled />,
  },
  {
    kind: 'approval',
    label: '审批节点',
    icon: <UserOutlined />,
  },
  {
    kind: 'condition',
    label: '条件节点',
    icon: <CloseOutlined />,
  },
  {
    kind: 'end',
    label: '结束节点',
    icon: <span className="lc-wf-end-glyph" />,
  },
];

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
      aria-label={item.label}
      draggable={!disabled}
      disabled={disabled}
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
    </button>
  );
  const tip = disabled && disabledTip ? disabledTip : item.label;
  if (disabled) {
    return (
      <Tooltip title={tip}>
        <span className="lc-wf-lib-tooltip-wrap">{button}</span>
      </Tooltip>
    );
  }
  return <Tooltip title={tip}>{button}</Tooltip>;
}

/** 左栏「流程组件库」：浮在画布上的紧凑图标面板，拖拽 / 点击调用 bpmn-js create.start。 */
export default function NodeLibrary({
  hasStart,
  onCreate,
}: {
  hasStart: boolean;
  onCreate: (kind: CanvasNodeKind, event: Event) => void;
}) {
  return (
    <div className="lc-wf-palette" role="toolbar" aria-label="流程组件库">
      <div className="lc-wf-palette-group">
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
