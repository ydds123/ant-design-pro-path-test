import { Card } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { FormConfig, WorkflowConfig } from '../../engine/types';
import type { CanvasSelection } from '../../shared/workflow/canvas/types';
import ApprovalNodePanel from './ApprovalNodePanel';
import CcNodePanel from './CcNodePanel';
import ConditionNodePanel from './ConditionNodePanel';
import EdgePanel from './EdgePanel';
import EndNodePanel from './EndNodePanel';
import type { PatchWorkflow } from './NodePanelParts';
import { resolveIssueTarget } from './ops';
import ProcessSettingsPanel, {
  type WorkflowPlatformData,
} from './ProcessSettingsPanel';
import StartNodePanel from './StartNodePanel';

export interface NodePropertyPanelProps {
  workflow: WorkflowConfig;
  form: FormConfig;
  platform: WorkflowPlatformData;
  selectedTarget: CanvasSelection | null;
  issues: ValidationIssue[];
  patchWorkflow: PatchWorkflow;
  renameNode: (nodeId: string, name: string) => void;
  onOpenPermissions: (nodeId: string) => void;
  onOpenOperations: (nodeId: string) => void;
  onOpenCondition: (edgeId: string) => void;
}

function issueMessageFor(
  issues: ValidationIssue[],
  workflow: WorkflowConfig,
  target: CanvasSelection | null,
): string | undefined {
  if (!target) {
    return undefined;
  }
  for (const issue of issues) {
    const location = resolveIssueTarget(issue.target, workflow);
    if (
      location &&
      location.kind === target.kind &&
      location.id === target.id
    ) {
      return issue.message;
    }
  }
  return undefined;
}

function processIssueMessages(
  issues: ValidationIssue[],
  workflow: WorkflowConfig,
): string[] {
  const messages: string[] = [];
  for (const issue of issues) {
    if (resolveIssueTarget(issue.target, workflow) !== null) {
      continue;
    }
    if (!messages.includes(issue.message)) {
      messages.push(issue.message);
    }
  }
  return messages;
}

/** 右栏「流程节点配置」：按画布选中对象切换节点 / 连线 / 流程设置面板。 */
export default function NodePropertyPanel({
  workflow,
  form,
  platform,
  selectedTarget,
  issues,
  patchWorkflow,
  renameNode,
  onOpenPermissions,
  onOpenOperations,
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

  let content: ReactNode;
  if (selectedTarget?.kind === 'edge' && edge) {
    content = (
      <EdgePanel
        edge={edge}
        workflow={workflow}
        form={form}
        issueMessage={issueMessageFor(issues, workflow, selectedTarget)}
        onOpenCondition={() => onOpenCondition(edge.id)}
      />
    );
  } else if (node) {
    const issueMessage = issueMessageFor(issues, workflow, selectedTarget);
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
            issueMessage={issueMessage}
            onOpenPermissions={() => onOpenPermissions(node.id)}
          />
        );
        break;
      case 'approval':
        content = (
          <ApprovalNodePanel
            node={node}
            workflow={workflow}
            form={form}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
            issueMessage={issueMessage}
            onOpenPermissions={() => onOpenPermissions(node.id)}
            onOpenOperations={() => onOpenOperations(node.id)}
          />
        );
        break;
      case 'condition':
        content = (
          <ConditionNodePanel
            node={node}
            renameNode={rename}
            issueMessage={issueMessage}
          />
        );
        break;
      case 'cc':
        content = (
          <CcNodePanel
            node={node}
            form={form}
            platform={platform}
            patchWorkflow={patchWorkflow}
            renameNode={rename}
            issueMessage={issueMessage}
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
            issueMessage={issueMessage}
          />
        );
        break;
    }
  } else {
    content = (
      <ProcessSettingsPanel
        workflow={workflow}
        form={form}
        platform={platform}
        patchWorkflow={patchWorkflow}
        issues={processIssueMessages(issues, workflow)}
      />
    );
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
