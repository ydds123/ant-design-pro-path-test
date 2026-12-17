import {
  CaretRightFilled,
  CloseOutlined,
  SendOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Card, Tooltip } from 'antd';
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

const ASSIST_ITEMS: LibraryItem[] = [
  {
    kind: 'cc',
    label: '抄送节点',
    icon: <SendOutlined />,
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
      <span className="lc-wf-lib-label">{item.label}</span>
    </button>
  );
  if (disabled && disabledTip) {
    return <Tooltip title={disabledTip}>{button}</Tooltip>;
  }
  return button;
}

/** 左栏「流程组件库」：按附图分组与配色，拖拽 / 点击调用 bpmn-js create.start。 */
export default function NodeLibrary({
  hasStart,
  onCreate,
}: {
  hasStart: boolean;
  onCreate: (kind: CanvasNodeKind, event: Event) => void;
}) {
  return (
    <Card
      className="lc-wf-library-card"
      styles={{
        body: {
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        },
      }}
      style={{ height: '100%' }}
    >
      <div className="lc-wf-library-header">
        <div className="lc-wf-library-title">流程组件库</div>
        <div className="lc-wf-library-subtitle">拖拽组件到画布</div>
      </div>
      <div className="lc-wf-library-body">
        <div className="lc-wf-library-group-title">基础节点</div>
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
        <div className="lc-wf-library-group-title lc-wf-library-group-title-assist">
          辅助组件
        </div>
        {ASSIST_ITEMS.map((item) => (
          <LibraryButton key={item.kind} item={item} onCreate={onCreate} />
        ))}
      </div>
    </Card>
  );
}
