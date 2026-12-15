import {
  AuditOutlined,
  BranchesOutlined,
  MailOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useDraggable } from '@dnd-kit/core';
import { Card } from 'antd';
import type { ReactNode } from 'react';
import InfoTip from '../../shared/InfoTip';
import {
  LIBRARY_NODE_KINDS,
  NODE_KIND_HINTS,
  NODE_KIND_LABELS,
  type WorkflowNodeKind,
} from './ops';
import './workflow.css';

/** 从节点类型拖出的数据。 */
export interface NodeLibraryDragData {
  source: 'wf-library';
  kind: Exclude<WorkflowNodeKind, 'start'>;
}

type LibraryKind = Exclude<WorkflowNodeKind, 'start'>;

const NODE_ICONS: Record<LibraryKind, ReactNode> = {
  approval: <AuditOutlined />,
  condition: <BranchesOutlined />,
  cc: <MailOutlined />,
  end: <StopOutlined />,
};

function LibraryCard({
  kind,
  onAdd,
}: {
  kind: LibraryKind;
  onAdd: (kind: LibraryKind) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `wf-library:${kind}`,
    data: { source: 'wf-library', kind } satisfies NodeLibraryDragData,
  });
  const label = NODE_KIND_LABELS[kind];
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={label}
      className="lc-wf-focusable"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        width: '100%',
        textAlign: 'left',
        padding: '8px 10px',
        border: '1px solid #f0f0f0',
        borderRadius: 6,
        background: '#fff',
        cursor: 'grab',
        opacity: isDragging ? 0.4 : 1,
        minWidth: 0,
        touchAction: 'none',
      }}
      onClick={() => onAdd(kind)}
      onKeyDown={(event) => {
        // 组件库卡片用 Enter / Space 直接添加，不走拖拽键盘拾起。
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          onAdd(kind);
        }
      }}
    >
      <span
        style={{
          color: '#1677ff',
          display: 'inline-flex',
          fontSize: 14,
          marginTop: 2,
        }}
      >
        {NODE_ICONS[kind]}
      </span>
      <span
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: 13,
            lineHeight: '20px',
            fontWeight: 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
        <span className="lc-wf-hint">{NODE_KIND_HINTS[kind]}</span>
      </span>
    </button>
  );
}

/** 左栏「节点类型」：审批节点、条件分支、抄送节点、结束节点。 */
export default function NodeLibrary({
  onAdd,
}: {
  onAdd: (kind: LibraryKind) => void;
}) {
  return (
    <Card
      styles={{
        body: {
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
        },
      }}
      style={{ height: '100%' }}
    >
      <div style={{ padding: '14px 14px 0' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          节点类型
          <InfoTip label="节点类型" title="拖拽到画布，或点击卡片添加" />
        </div>
      </div>
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {LIBRARY_NODE_KINDS.map((kind) => (
          <LibraryCard key={kind} kind={kind} onAdd={onAdd} />
        ))}
        <div className="lc-wf-hint" style={{ marginTop: 4 }}>
          开始节点固定一个，不在列表中，不可删除。
        </div>
      </div>
    </Card>
  );
}
