import { Card } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import type { FormConfig, WorkflowConfig } from '../../engine/types';
import type { CanvasSelection } from '../../shared/workflow/canvas/types';
import ApprovalNodePanel from './ApprovalNodePanel';
import CcNodePanel from './CcNodePanel';
import ConditionNodePanel from './ConditionNodePanel';
import EdgePanel from './EdgePanel';
import EndNodePanel from './EndNodePanel';
import type { PatchWorkflow } from './NodePanelParts';
import type { WorkflowPlatformData } from './platform';
import StartNodePanel from './StartNodePanel';

export interface NodePropertyPanelProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: WorkflowPlatformData;
  selectedTarget: CanvasSelection | null;
  patchWorkflow: PatchWorkflow;
  renameNode: (nodeId: string, name: string) => void;
  onOpenPermissions: (nodeId: string) => void;
  onOpenOperations: (nodeId: string) => void;
  onOpenDefaults: (nodeId: string) => void;
  onOpenCondition: (edgeId: string) => void;
}

/** 浮层「流程节点配置」：按画布选中对象显示对应节点 / 连线面板。 */
export default function NodePropertyPanel({
  workflow,
  form,
  platform,
  selectedTarget,
  patchWorkflow,
  renameNode,
  onOpenPermissions,
  onOpenOperations,
  onOpenDefaults,
  onOpenCondition,
}: NodePropertyPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectedId = selectedTarget?.id ?? null;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedId]);

  const node =
    selectedTarget?.kind === 'node'
      ? workflow.nodes.find((item) => item.id === selectedTarget.id)
      : undefined;
  const edge =
    selectedTarget?.kind === 'edge'
      ? workflow.edges.find((item) => item.id === selectedTarget.id)
      : undefined;

  let content: ReactNode = (
    <div className="lc-wf-panel-empty">点击画布中的节点或连线进行配置</div>
  );
  if (selectedTarget?.kind === 'edge' && edge) {
    content = (
      <EdgePanel
        edge={edge}
        workflow={workflow}
        form={form}
        onOpenCondition={() => onOpenCondition(edge.id)}
      />
    );
  } else if (node) {
    const rename = (name: string) => renameNode(node.id, name);
    switch (node.kind) {
      case 'start':
        content = (
          <StartNodePanel
            node={node}
            workflow={workflow}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
            onOpenPermissions={() => onOpenPermissions(node.id)}
            onOpenDefaults={() => onOpenDefaults(node.id)}
          />
        );
        break;
      case 'approval':
        content = (
          <ApprovalNodePanel
            key={node.id}
            node={node}
            workflow={workflow}
            form={form}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
            onOpenPermissions={() => onOpenPermissions(node.id)}
            onOpenOperations={() => onOpenOperations(node.id)}
            onOpenDefaults={() => onOpenDefaults(node.id)}
          />
        );
        break;
      case 'condition':
        content = <ConditionNodePanel node={node} renameNode={rename} />;
        break;
      case 'cc':
        content = (
          <CcNodePanel
            node={node}
            form={form}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
          />
        );
        break;
      case 'end':
        content = (
          <EndNodePanel
            node={node}
            workflow={workflow}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
          />
        );
        break;
    }
  }

  return (
    <Card
      className="lc-wf-panel-card"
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
      <div className="lc-wf-panel-header">流程节点配置</div>
      <div ref={scrollRef} className="lc-wf-panel-body">
        {content}
      </div>
    </Card>
  );
}
