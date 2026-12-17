import { App, Button, Result, Skeleton, theme } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deepClone } from '../../engine/clone';
import {
  defaultWorkflow,
  isApprovalInvolved,
} from '../../engine/rules/workflow';
import {
  allNodesUnpositioned,
  autoLayoutWorkflow,
} from '../../engine/rules/workflowLayout';
import { validateWorkflowGraph } from '../../engine/rules/workflowValidate';
import { ledgerService } from '../../engine/service';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { FormConfig, ID, WorkflowConfig } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import type { FlowCanvasHandle } from '../../shared/workflow/canvas/FlowCanvas';
import type { CanvasSelection } from '../../shared/workflow/canvas/types';
import { workflowCssVars } from '../../shared/workflow/tokens';
import { useFillHeight } from '../layout';
import { focusInvolveApprovalField } from '../menu/involveApprovalAnchor';
import { useWorkbench } from '../WorkbenchContext';
import EdgeConditionModal from './EdgeConditionModal';
import FieldPermissionModal from './FieldPermissionModal';
import NodeDefaultsModal from './NodeDefaultsModal';
import NodeLibrary from './NodeLibrary';
import NodeOperationsModal from './NodeOperationsModal';
import NodePropertyPanel from './NodePropertyPanel';
import {
  createWorkflowIdGen,
  resolveIssueTarget,
  WORKFLOW_LAYOUT_EVENT,
  WORKFLOW_LOCATE_EVENT,
  workflowIssueLocationLabel,
} from './ops';
import type { WorkflowPlatformData } from './platform';
import WorkflowCanvas, { type CanvasHistoryState } from './WorkflowCanvas';
import './workflow.css';

export default function WorkflowTab() {
  const { token } = theme.useToken();
  const { message, notification } = App.useApp();
  const { snapshot, updateSnapshot, issues, gotoTab } = useWorkbench();
  const workflow = snapshot.workflow;
  const form = snapshot.form;
  const involved = isApprovalInvolved(snapshot);

  const platformRequest = useServiceRequest<WorkflowPlatformData>(async () => {
    const [optionSources, businessData, depts, users, roles, posts] =
      await Promise.all([
        ledgerService.listOptionSources(),
        ledgerService.listBusinessData(),
        ledgerService.listDepts(),
        ledgerService.listUsers(),
        ledgerService.listRoles(),
        ledgerService.listPosts(),
      ]);
    return {
      optionSources,
      businessData,
      depts,
      users,
      roles,
      posts,
    };
  }, []);

  const fill = useFillHeight<HTMLDivElement>();
  const canvasRef = useRef<FlowCanvasHandle>(null);

  const [selectedTarget, setSelectedTarget] = useState<CanvasSelection | null>(
    null,
  );
  const [permissionNodeId, setPermissionNodeId] = useState<ID | null>(null);
  const [operationsNodeId, setOperationsNodeId] = useState<ID | null>(null);
  const [defaultsNodeId, setDefaultsNodeId] = useState<ID | null>(null);
  const [conditionEdgeId, setConditionEdgeId] = useState<ID | null>(null);
  const [history, setHistory] = useState<CanvasHistoryState>({
    canUndo: false,
    canRedo: false,
    zoom: 1,
  });
  const [layouting, setLayouting] = useState(false);
  const layoutingRef = useRef(false);

  const workflowRef = useRef(workflow);
  workflowRef.current = workflow;
  const formRef = useRef<FormConfig>(form);
  formRef.current = form;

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

  const applyWorkflow = useCallback(
    (next: WorkflowConfig) => {
      workflowRef.current = next;
      updateSnapshot((draft) => {
        draft.workflow = next;
      });
    },
    [updateSnapshot],
  );

  const patchWorkflow = useCallback(
    (mutate: (draft: WorkflowConfig) => void) => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.applyPatch(mutate);
        return;
      }
      const next = deepClone(workflowRef.current);
      mutate(next);
      applyWorkflow(next);
    },
    [applyWorkflow],
  );

  const runLayout = useCallback(async () => {
    if (layoutingRef.current) {
      return;
    }
    layoutingRef.current = true;
    setLayouting(true);
    try {
      const laidOut = await autoLayoutWorkflow(
        workflowRef.current,
        formRef.current,
      );
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.applyLayout(laidOut);
      } else {
        applyWorkflow(laidOut);
      }
    } catch (error) {
      console.error('[workflow-layout] 一键整理失败', error);
      message.error('一键整理失败，请重试');
    } finally {
      layoutingRef.current = false;
      setLayouting(false);
    }
  }, [applyWorkflow, message]);

  // 发布问题清单 / 发布确认框里的「一键整理」：切到流程页签后执行整理。
  useEffect(() => {
    const onLayout = () => {
      void runLayout();
    };
    window.addEventListener(WORKFLOW_LAYOUT_EVENT, onLayout);
    return () => {
      window.removeEventListener(WORKFLOW_LAYOUT_EVENT, onLayout);
    };
  }, [runLayout]);

  // 首次进入流程设计器：种子数据或旧迁移里所有节点都没有位置时自动整理一次。
  const initialLayoutRef = useRef(false);
  useEffect(() => {
    if (
      initialLayoutRef.current ||
      !involved ||
      !platformRequest.data ||
      workflow.nodes.length === 0
    ) {
      return;
    }
    initialLayoutRef.current = true;
    if (!allNodesUnpositioned(workflow)) {
      return;
    }
    void autoLayoutWorkflow(workflowRef.current, formRef.current)
      .then((laidOut) => {
        applyWorkflow(laidOut);
      })
      .catch((error) => {
        console.error('[workflow-layout] 首次自动整理失败', error);
      });
  }, [involved, platformRequest.data, workflow, applyWorkflow]);

  const renameNode = useCallback(
    (nodeId: ID, name: string) => {
      const canvas = canvasRef.current;
      if (canvas?.renameNode(nodeId, name)) {
        return;
      }
      patchWorkflow((draft) => {
        const node = draft.nodes.find((item) => item.id === nodeId);
        if (node) {
          node.name = name;
        }
      });
    },
    [patchWorkflow],
  );

  const validation = useMemo(() => {
    const platform = platformRequest.data;
    if (!involved || !platform) {
      return {
        save: [] as ValidationIssue[],
        publish: [] as ValidationIssue[],
      };
    }
    const result = validateWorkflowGraph(workflow, form, {
      optionSources: platform.optionSources,
      users: platform.users,
      depts: platform.depts,
      roles: platform.roles,
      posts: platform.posts,
    });
    return { save: result, publish: result };
  }, [workflow, form, involved, platformRequest.data]);

  const contextWorkflowIssues = useMemo(
    () => issues.filter((issue) => issue.tab === 'workflow'),
    [issues],
  );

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
    const ids = new Set<ID>();
    for (const issue of liveIssues) {
      const location = resolveIssueTarget(issue.target, workflow);
      if (location?.kind === 'node') {
        ids.add(location.id);
      }
    }
    return ids;
  }, [liveIssues, workflow]);

  const edgeErrors = useMemo(() => {
    const ids = new Set<ID>();
    for (const issue of liveIssues) {
      const location = resolveIssueTarget(issue.target, workflow);
      if (location?.kind === 'edge') {
        ids.add(location.id);
      }
    }
    return ids;
  }, [liveIssues, workflow]);

  const locateTarget = useCallback((target: string) => {
    const currentWorkflow = workflowRef.current;
    const location = resolveIssueTarget(target, currentWorkflow);
    if (!location) {
      setSelectedTarget(null);
      return;
    }
    setSelectedTarget(location);
    canvasRef.current?.locate(location);
  }, []);

  // 实时校验问题同样走 antd 原生通知层；保存/发布失败由 PublishIssues 通知统一展示。
  useEffect(() => {
    const key = 'lowcode-workflow-issues';
    if (
      liveIssues.length === 0 ||
      issues.length > 0 ||
      contextWorkflowIssues.length > 0
    ) {
      notification.destroy(key);
      return;
    }
    notification.open({
      key,
      type: 'error',
      title: `流程配置校验未通过（${liveIssues.length} 项）`,
      duration: 0,
      placement: 'top',
      style: { marginTop: 88 },
      description: (
        <div className="lc-wf-issue-list">
          {liveIssues.map((issue) => (
            <div
              key={`${issue.target}|${issue.message}`}
              className="lc-wf-issue-row"
            >
              <span className="lc-wf-issue-text">
                {workflowIssueLocationLabel(issue, workflow)}：{issue.message}
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', flex: 'none' }}
                onClick={() => locateTarget(issue.target)}
              >
                定位
              </Button>
            </div>
          ))}
        </div>
      ),
    });
  }, [
    liveIssues,
    issues.length,
    contextWorkflowIssues.length,
    workflow,
    locateTarget,
    notification,
  ]);

  useEffect(
    () => () => {
      notification.destroy('lowcode-workflow-issues');
    },
    [notification],
  );

  // 问题清单点「定位」：选中目标节点 / 连线或显示流程设置。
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

  // 保存 / 发布校验失败时，自动选中并定位第一条工作流问题。
  useEffect(() => {
    const first = contextWorkflowIssues[0];
    if (first) {
      locateTarget(first.target);
    }
  }, [contextWorkflowIssues, locateTarget]);

  if (!involved) {
    return (
      <Result
        status="info"
        title="当前台账不涉及审批"
        subTitle="如需审批，请在菜单配置中把『是否涉及审批』改为『是』"
        extra={
          <Button
            type="primary"
            onClick={() => {
              gotoTab('menu');
              window.setTimeout(() => {
                focusInvolveApprovalField();
              }, 0);
            }}
          >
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
  const permissionNode = permissionNodeId
    ? workflow.nodes.find((node) => node.id === permissionNodeId)
    : undefined;
  const operationsNode = operationsNodeId
    ? workflow.nodes.find((node) => node.id === operationsNodeId)
    : undefined;
  const defaultsNode = defaultsNodeId
    ? workflow.nodes.find((node) => node.id === defaultsNodeId)
    : undefined;
  const conditionEdge = conditionEdgeId
    ? workflow.edges.find((edge) => edge.id === conditionEdgeId)
    : undefined;

  return (
    <div
      ref={fill.ref}
      className="lc-wf-layout"
      style={{ height: fill.height, ...workflowCssVars(token) }}
    >
      <div className="lc-wf-main">
        <section aria-label="流程画布" className="lc-wf-center">
          <WorkflowCanvas
            workflow={workflow}
            form={form}
            selectedTarget={selectedTarget}
            nodeErrors={nodeErrors}
            edgeErrors={edgeErrors}
            history={history}
            layouting={layouting}
            canvasRef={canvasRef}
            onChange={applyWorkflow}
            onSelectionChange={setSelectedTarget}
            onHistoryChange={setHistory}
            onLayout={() => {
              void runLayout();
            }}
          />
          <section aria-label="流程组件库" className="lc-wf-left">
            <NodeLibrary
              hasStart={workflow.nodes.some((node) => node.kind === 'start')}
              onCreate={(kind, event) => {
                canvasRef.current?.startCreate(kind, event);
              }}
            />
          </section>
        </section>

        <section aria-label="流程节点配置" className="lc-wf-right">
          <NodePropertyPanel
            workflow={workflow}
            form={form}
            platform={platform}
            selectedTarget={selectedTarget}
            patchWorkflow={patchWorkflow}
            renameNode={renameNode}
            onOpenPermissions={(nodeId) => setPermissionNodeId(nodeId)}
            onOpenOperations={(nodeId) => setOperationsNodeId(nodeId)}
            onOpenDefaults={(nodeId) => setDefaultsNodeId(nodeId)}
            onOpenCondition={(edgeId) => {
              setConditionEdgeId(edgeId);
            }}
          />
        </section>
      </div>

      {permissionNode &&
      (permissionNode.kind === 'approval' ||
        permissionNode.kind === 'start') ? (
        <FieldPermissionModal
          open
          form={form}
          nodeName={permissionNode.name}
          permissions={permissionNode.fieldPermissions}
          categoryFieldId={snapshot.list.category?.fieldId ?? null}
          selectCtx={platform}
          onCancel={() => setPermissionNodeId(null)}
          onChange={(permissions) => {
            patchWorkflow((draft) => {
              const target = draft.nodes.find(
                (node) => node.id === permissionNodeId,
              );
              if (
                target &&
                (target.kind === 'approval' || target.kind === 'start')
              ) {
                target.fieldPermissions = permissions;
              }
            });
          }}
          onConfirm={() => {
            patchWorkflow((draft) => {
              const target = draft.nodes.find(
                (node) => node.id === permissionNodeId,
              );
              if (target && target.kind === 'approval') {
                target.fieldPermissionsConfigured = true;
              }
            });
          }}
        />
      ) : null}

      {defaultsNode &&
      (defaultsNode.kind === 'approval' || defaultsNode.kind === 'start') ? (
        <NodeDefaultsModal
          open
          node={defaultsNode}
          form={form}
          platform={platform}
          onCancel={() => setDefaultsNodeId(null)}
          onSave={(assignments) => {
            patchWorkflow((draft) => {
              const target = draft.nodes.find(
                (node) => node.id === defaultsNode.id,
              );
              if (
                target &&
                (target.kind === 'approval' || target.kind === 'start')
              ) {
                target.fieldDefaults = assignments;
              }
            });
            setDefaultsNodeId(null);
          }}
        />
      ) : null}

      {operationsNode && operationsNode.kind === 'approval' ? (
        <NodeOperationsModal
          open
          nodeName={operationsNode.name}
          nodeId={operationsNode.id}
          workflow={workflow}
          operations={operationsNode.operations}
          onCancel={() => setOperationsNodeId(null)}
          onSave={(operations) => {
            patchWorkflow((draft) => {
              const target = draft.nodes.find(
                (node) => node.id === operationsNode.id,
              );
              if (target && target.kind === 'approval') {
                target.operations = operations;
                target.operationsConfigured = true;
              }
            });
            setOperationsNodeId(null);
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
          patchWorkflow((draft) => {
            const target = draft.edges.find((edge) => edge.id === edgeId);
            if (target) {
              target.condition = isDefault ? null : condition;
              target.isDefault = isDefault;
            }
          });
          setConditionEdgeId(null);
        }}
      />
    </div>
  );
}
