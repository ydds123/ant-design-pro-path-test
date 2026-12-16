import { SettingOutlined } from '@ant-design/icons';
import {
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Button, Result, Skeleton, Tooltip, Typography } from 'antd';
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { SelectSourceCtx } from '../../engine/rules/selectSource';
import {
  defaultWorkflow,
  isApprovalInvolved,
} from '../../engine/rules/workflow';
import { validateWorkflowGraph } from '../../engine/rules/workflowValidate';
import { ledgerService } from '../../engine/service';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { ID, WorkflowConfig, WorkflowNode } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { LAYOUT, useDesignerLayout, useFillHeight } from '../layout';
import { focusInvolveApprovalField } from '../menu/involveApprovalAnchor';
import { useWorkbench } from '../WorkbenchContext';
import EdgeConditionModal from './EdgeConditionModal';
import FieldPermissionModal from './FieldPermissionModal';
import NodeLibrary, { type NodeLibraryDragData } from './NodeLibrary';
import NodePropertyPanel from './NodePropertyPanel';
import {
  addEdge,
  addNode,
  createWorkflowIdGen,
  moveEdge,
  removeEdge,
  removeNode,
  resolveIssueTarget,
  updateEdgeCondition,
  WORKFLOW_LOCATE_EVENT,
  type WorkflowNodeKind,
} from './ops';
import WorkflowCanvas from './WorkflowCanvas';
import './workflow.css';

/** 收起后的右栏图标条（与表单设计器一致）。 */
function CollapsedRail({
  triggerRef,
  onExpand,
}: {
  triggerRef: RefObject<HTMLButtonElement | null>;
  onExpand: () => void;
}) {
  const label = '展开节点属性';
  return (
    <section
      className="lc-wf-rail"
      aria-label="节点属性（已收起）"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        width: LAYOUT.rail,
        zIndex: 5,
        boxShadow: '-2px 0 8px rgba(0,0,0,0.06)',
      }}
    >
      <Tooltip title={label} placement="left">
        <Button
          ref={triggerRef}
          type="text"
          icon={<SettingOutlined />}
          aria-label={label}
          onClick={onExpand}
        />
      </Tooltip>
      <span
        aria-hidden
        style={{
          writingMode: 'vertical-rl',
          fontSize: 12,
          color: 'rgba(0,0,0,0.45)',
          letterSpacing: 2,
        }}
      >
        节点属性
      </span>
    </section>
  );
}

/**
 * 工作台第 4 页签「流程与审批」：
 * 左栏节点类型、中栏流程画布、右栏属性面板，配置即时写入工作台快照。
 */
export default function WorkflowTab() {
  const { snapshot, updateSnapshot, issues, gotoTab } = useWorkbench();
  const workflow = snapshot.workflow;
  const form = snapshot.form;
  const involved = isApprovalInvolved(snapshot);

  const platformRequest = useServiceRequest<SelectSourceCtx>(async () => {
    const [optionSources, businessData, depts, users, roles] =
      await Promise.all([
        ledgerService.listOptionSources(),
        ledgerService.listBusinessData(),
        ledgerService.listDepts(),
        ledgerService.listUsers(),
        ledgerService.listRoles(),
      ]);
    return { optionSources, businessData, depts, users, roles };
  }, []);

  const layout = useDesignerLayout();
  const fill = useFillHeight<HTMLDivElement>();
  const rightTriggerRef = useRef<HTMLButtonElement>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<ID | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<ID | null>(null);
  const [permissionNodeId, setPermissionNodeId] = useState<ID | null>(null);
  const [conditionEdgeId, setConditionEdgeId] = useState<ID | null>(null);
  const [draggingKind, setDraggingKind] = useState<WorkflowNodeKind | null>(
    null,
  );

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const workflowRef = useRef(workflow);
  workflowRef.current = workflow;

  // 涉及审批且节点为空（如旧数据迁移）时用默认流程初始化。
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) {
      return;
    }
    initializedRef.current = true;
    if (!involved || workflow.nodes.length !== 0) {
      return;
    }
    updateSnapshot((draft) => {
      if (draft.workflow.nodes.length !== 0) {
        return;
      }
      draft.workflow = defaultWorkflow(
        draft.form,
        createWorkflowIdGen(draft.workflow),
      );
    });
  }, [involved, workflow.nodes.length, updateSnapshot]);

  // 画布上方：流程配置校验问题清单（Q02 重做设计器时按现有系统接入完整交互）。
  const validation = useMemo(() => {
    const platform = platformRequest.data;
    if (!involved || !platform) {
      return { save: [], publish: [] };
    }
    const issues = validateWorkflowGraph(workflow, form, {
      optionSources: platform.optionSources,
      users: platform.users,
      depts: platform.depts,
      roles: platform.roles,
    });
    return { save: issues, publish: issues };
  }, [workflow, form, involved, platformRequest.data]);

  // 保存 / 发布回传的 workflow 页签问题（P03 接入后出现）。
  const contextWorkflowIssues = useMemo(
    () => issues.filter((issue) => issue.tab === 'workflow'),
    [issues],
  );

  // 节点 / 连线标红：实时发布校验问题 + 保存 / 发布回传问题。
  const liveIssues = useMemo(() => {
    const seen = new Set<string>();
    const result: ValidationIssue[] = [];
    for (const issue of [...validation.publish, ...contextWorkflowIssues]) {
      const key = `${issue.target}|${issue.message}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      result.push(issue);
    }
    return result;
  }, [validation, contextWorkflowIssues]);

  const nodeErrors = useMemo(() => {
    const map = new Map<ID, string>();
    for (const issue of liveIssues) {
      const location = resolveIssueTarget(issue.target, workflow);
      if (location?.kind === 'node' && !map.has(location.id)) {
        map.set(location.id, issue.message);
      }
    }
    return map;
  }, [liveIssues, workflow]);

  const edgeErrors = useMemo(() => {
    const map = new Map<ID, string>();
    for (const issue of liveIssues) {
      const location = resolveIssueTarget(issue.target, workflow);
      if (location?.kind === 'edge' && !map.has(location.id)) {
        map.set(location.id, issue.message);
      }
    }
    return map;
  }, [liveIssues, workflow]);

  const openPropertyPanel = useCallback(() => {
    const current = layoutRef.current;
    if (current.narrow) {
      if (!current.rightOverlayOpen) {
        current.toggleRight();
      }
      return;
    }
    if (current.rightCollapsed) {
      current.toggleRight();
    }
  }, []);

  const locateTarget = useCallback(
    (target: string) => {
      const currentWorkflow = workflowRef.current;
      const location = resolveIssueTarget(target, currentWorkflow);
      if (!location) {
        return;
      }
      if (location.kind === 'node') {
        setSelectedEdgeId(null);
        setSelectedNodeId(location.id);
        setConditionEdgeId(null);
        openPropertyPanel();
        window.setTimeout(() => {
          document
            .getElementById(`wf-node-${location.id}`)
            ?.scrollIntoView({ block: 'center' });
        }, 0);
        return;
      }
      const edge = currentWorkflow.edges.find(
        (item) => item.id === location.id,
      );
      setSelectedEdgeId(location.id);
      if (edge) {
        setSelectedNodeId(edge.sourceId);
      }
      setConditionEdgeId(location.id);
      window.setTimeout(() => {
        document
          .getElementById(`wf-edge-${location.id}`)
          ?.scrollIntoView({ block: 'center' });
      }, 0);
    },
    [openPropertyPanel],
  );

  // 问题清单点「定位」：选中目标节点并打开属性面板，或打开连线条件弹窗。
  useEffect(() => {
    const onLocate = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (typeof target === 'string') {
        locateTarget(target);
      }
    };
    window.addEventListener(WORKFLOW_LOCATE_EVENT, onLocate);
    return () => window.removeEventListener(WORKFLOW_LOCATE_EVENT, onLocate);
  }, [locateTarget]);

  // 保存 / 发布校验失败时，自动选中并定位第一条能定位到节点或连线的 workflow 问题。
  useEffect(() => {
    const first = contextWorkflowIssues.find(
      (issue) => resolveIssueTarget(issue.target, workflowRef.current) !== null,
    );
    if (first) {
      locateTarget(first.target);
    }
  }, [contextWorkflowIssues, locateTarget]);

  // 右栏覆盖层 Esc 关闭，焦点回到触发按钮。
  const rightOverlayOpen = layout.rightOverlayOpen;
  useEffect(() => {
    if (!rightOverlayOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        layout.closeRightOverlay();
        window.requestAnimationFrame(() => rightTriggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rightOverlayOpen, layout]);

  const selectNode = useCallback(
    (nodeId: ID) => {
      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
      openPropertyPanel();
    },
    [openPropertyPanel],
  );

  const selectEdge = useCallback((edgeId: ID) => {
    setSelectedEdgeId(edgeId);
    const edge = workflowRef.current.edges.find((item) => item.id === edgeId);
    if (edge) {
      setSelectedNodeId(edge.sourceId);
    }
  }, []);

  const goMenuApproval = () => {
    gotoTab('menu');
    window.setTimeout(() => {
      focusInvolveApprovalField();
    }, 0);
  };

  const handleAddNode = (kind: WorkflowNodeKind) => {
    const result = addNode(
      workflow,
      form,
      kind,
      selectedNodeId,
      createWorkflowIdGen(workflow),
    );
    updateSnapshot((draft) => {
      draft.workflow = result.workflow;
    });
    setSelectedNodeId(result.nodeId);
    setSelectedEdgeId(null);
    openPropertyPanel();
    window.setTimeout(() => {
      const card = document.getElementById(`wf-node-${result.nodeId}`);
      card?.scrollIntoView({ block: 'nearest' });
      card?.querySelector<HTMLButtonElement>('.lc-wf-node-select')?.focus();
    }, 0);
  };

  const updateNode = useCallback(
    (nodeId: ID, mutator: (node: WorkflowNode) => void) => {
      updateSnapshot((draft) => {
        const node = draft.workflow.nodes.find((item) => item.id === nodeId);
        if (node) {
          mutator(node);
        }
      });
    },
    [updateSnapshot],
  );

  const applyWorkflow = useCallback(
    (next: WorkflowConfig) => {
      updateSnapshot((draft) => {
        draft.workflow = next;
      });
    },
    [updateSnapshot],
  );

  const handleDeleteNode = (nodeId: ID) => {
    const next = removeNode(workflow, nodeId);
    updateSnapshot((draft) => {
      draft.workflow = removeNode(draft.workflow, nodeId);
    });
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
    if (
      selectedEdgeId &&
      !next.edges.some((edge) => edge.id === selectedEdgeId)
    ) {
      setSelectedEdgeId(null);
    }
    if (permissionNodeId === nodeId) {
      setPermissionNodeId(null);
    }
  };

  const handleAddEdge = (nodeId: ID) => {
    const result = addEdge(workflow, nodeId, createWorkflowIdGen(workflow));
    if (!result) {
      return;
    }
    updateSnapshot((draft) => {
      draft.workflow = result.workflow;
    });
    setSelectedEdgeId(result.edgeId);
    setSelectedNodeId(nodeId);
  };

  const handleDeleteEdge = useCallback(
    (edgeId: ID) => {
      updateSnapshot((draft) => {
        draft.workflow = removeEdge(draft.workflow, edgeId);
      });
      setSelectedEdgeId((previous) => (previous === edgeId ? null : previous));
    },
    [updateSnapshot],
  );

  const handleMoveEdge = useCallback(
    (edgeId: ID, offset: -1 | 1) => {
      updateSnapshot((draft) => {
        draft.workflow = moveEdge(draft.workflow, edgeId, offset);
      });
    },
    [updateSnapshot],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as NodeLibraryDragData | undefined;
    if (data?.source === 'wf-library') {
      setDraggingKind(data.kind);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const dragData = event.active.data.current as
      | NodeLibraryDragData
      | undefined;
    const dropData = event.over?.data.current as
      | { source?: string }
      | undefined;
    setDraggingKind(null);
    if (dragData?.source === 'wf-library' && dropData?.source === 'wf-canvas') {
      handleAddNode(dragData.kind);
    }
  };

  if (!involved) {
    return (
      <Result
        status="info"
        title="当前台账不涉及审批"
        subTitle="如需审批，请在菜单配置中把『是否涉及审批』改为『是』"
        extra={
          <Button type="primary" onClick={goMenuApproval}>
            去菜单配置
          </Button>
        }
      />
    );
  }

  if (!platformRequest.data) {
    if (platformRequest.error && !platformRequest.loading) {
      return (
        <Result
          status="error"
          title="平台数据加载失败"
          subTitle={platformRequest.error.message}
          extra={
            <Button type="primary" onClick={platformRequest.reload}>
              重新加载
            </Button>
          }
        />
      );
    }
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }

  const platform = platformRequest.data;
  const rightInline = !layout.narrow && !layout.rightCollapsed;
  const rightRailVisible = !rightInline && !layout.rightOverlayOpen;
  const permissionNode = permissionNodeId
    ? workflow.nodes.find((node) => node.id === permissionNodeId)
    : undefined;
  const conditionEdge = conditionEdgeId
    ? workflow.edges.find((edge) => edge.id === conditionEdgeId)
    : undefined;

  const handleCloseOverlay = () => {
    layout.closeRightOverlay();
    window.requestAnimationFrame(() => rightTriggerRef.current?.focus());
  };

  const panel = (overlay: boolean) => (
    <NodePropertyPanel
      workflow={workflow}
      form={form}
      platform={platform}
      nodeId={selectedNodeId}
      selectedEdgeId={selectedEdgeId}
      issueMessage={selectedNodeId ? nodeErrors.get(selectedNodeId) : undefined}
      edgeErrors={edgeErrors}
      overlay={overlay}
      onClose={overlay ? handleCloseOverlay : undefined}
      onUpdateNode={updateNode}
      onApplyWorkflow={applyWorkflow}
      onAddEdge={handleAddEdge}
      onDeleteNode={handleDeleteNode}
      onOpenPermissions={(nodeId) => setPermissionNodeId(nodeId)}
      onEditEdgeCondition={(edgeId) => setConditionEdgeId(edgeId)}
      onSelectEdge={selectEdge}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingKind(null)}
    >
      <div
        ref={fill.ref}
        className="lc-wf-layout"
        style={{ height: fill.height }}
      >
        <div className="lc-wf-toolbar" style={{ marginBottom: 12 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            流程配置随台账草稿保存、随台账版本发布，发布后新提交的记录按此流程审批
          </Typography.Text>
        </div>

        <div className="lc-wf-main">
          <section
            aria-label="节点类型"
            style={{
              width: LAYOUT.left,
              flex: `0 0 ${LAYOUT.left}px`,
              minHeight: 0,
            }}
          >
            <NodeLibrary onAdd={handleAddNode} />
          </section>

          <section
            aria-label="流程画布"
            style={{ flex: 1, minWidth: 0, minHeight: 0 }}
          >
            <WorkflowCanvas
              workflow={workflow}
              form={form}
              platform={platform}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              nodeErrors={nodeErrors}
              edgeErrors={edgeErrors}
              publishIssues={validation.publish}
              draggingKind={draggingKind}
              onSelectNode={selectNode}
              onSelectEdge={selectEdge}
              onAddEdge={handleAddEdge}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              onMoveEdge={handleMoveEdge}
              onEditCondition={(edgeId) => {
                selectEdge(edgeId);
                setConditionEdgeId(edgeId);
              }}
              onLocateIssue={(issue) => locateTarget(issue.target)}
            />
          </section>

          {rightInline ? (
            <section
              aria-label="节点属性"
              style={{
                width: LAYOUT.right,
                flex: `0 0 ${LAYOUT.right}px`,
                minHeight: 0,
              }}
            >
              {panel(false)}
            </section>
          ) : null}
        </div>

        {rightRailVisible ? (
          <CollapsedRail
            triggerRef={rightTriggerRef}
            onExpand={() => layout.toggleRight()}
          />
        ) : null}

        {layout.rightOverlayOpen ? (
          <div
            className="lc-wf-overlay-panel"
            role="dialog"
            aria-modal="false"
            aria-label="节点属性"
            style={{ width: LAYOUT.rightOverlay }}
          >
            {panel(true)}
          </div>
        ) : null}

        {permissionNode && permissionNode.kind === 'approval' ? (
          <FieldPermissionModal
            open
            form={form}
            permissions={permissionNode.fieldPermissions}
            onCancel={() => setPermissionNodeId(null)}
            onSave={(perms) => {
              if (!permissionNodeId) {
                return;
              }
              const targetId = permissionNodeId;
              updateNode(targetId, (node) => {
                if (node.kind === 'approval') {
                  node.fieldPermissions = perms;
                }
              });
              setPermissionNodeId(null);
            }}
          />
        ) : null}

        <EdgeConditionModal
          open={Boolean(conditionEdge)}
          edge={conditionEdge ?? null}
          workflow={workflow}
          form={form}
          selectCtx={platform}
          onCancel={() => setConditionEdgeId(null)}
          onSave={(condition, isDefault) => {
            if (!conditionEdgeId) {
              return;
            }
            const edgeId = conditionEdgeId;
            updateSnapshot((draft) => {
              draft.workflow = updateEdgeCondition(
                draft.workflow,
                edgeId,
                condition,
                isDefault,
              );
            });
            setConditionEdgeId(null);
          }}
        />
      </div>
    </DndContext>
  );
}
