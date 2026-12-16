import { Alert, App, Button, Modal, Space, TreeSelect } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../engine/service';
import type {
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import type {
  ID,
  LedgerRecord,
  Terminal,
  WorkflowConfig,
} from '../../engine/types';
import { buildUserTree } from '../filters/FilterControl';
import { useServiceRequest } from '../useServiceRequest';
import { CONTAINED_MODAL_STYLES, scrollContainerToTop } from './modalContainer';
import { type InitiatorSelectNode, initiatorSelectNodes } from './submit';

export interface SubmitDialogProps {
  open: boolean;
  ledgerId: ID;
  recordId: ID | null;
  /** 当前正式版快照的流程配置 */
  workflow: WorkflowConfig;
  terminal?: Terminal;
  recordLabel?: string;
  onCancel: () => void;
  onSubmitted: (record: LedgerRecord) => void;
  /** CONFLICT / FORBIDDEN / NOT_FOUND 时刷新外层数据与操作入口 */
  onRefresh?: () => void;
  /** 表单字段校验失败时交给外层定位到字段 */
  onFieldIssues?: (issues: ValidationIssue[]) => void;
  /** 弹窗渲染容器；APP 端传入手机外框容器，Web 端不传 */
  getContainer?: () => HTMLElement;
}

interface TreeOption {
  value: string;
  title: string;
  disabled?: boolean;
  children?: TreeOption[];
}

function toIds(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => toIds(item));
  }
  if (value && typeof value === 'object') {
    const inner = (value as Record<string, unknown>).value;
    return typeof inner === 'string' ? [inner] : [];
  }
  return [];
}

function nodeRuleLabel(node: InitiatorSelectNode): string {
  return `${node.nodeName}办理人`;
}

/**
 * 提交审批确认弹窗（Web 与 APP 共用）：
 * 有「发起人自选」节点时逐节点选人，候选为启用用户、按部门树。
 */
export default function SubmitDialog({
  open,
  ledgerId,
  recordId,
  workflow,
  terminal = 'web',
  recordLabel,
  onCancel,
  onSubmitted,
  onRefresh,
  onFieldIssues,
  getContainer,
}: SubmitDialogProps) {
  const { message } = App.useApp();
  const initiatorNodes = useMemo(
    () => initiatorSelectNodes(workflow),
    [workflow],
  );
  const needPicking = open && initiatorNodes.length > 0;
  const usersReq = useServiceRequest(
    () => (needPicking ? ledgerService.listUsers() : Promise.resolve([])),
    [needPicking],
  );
  const deptsReq = useServiceRequest(
    () => (needPicking ? ledgerService.listDepts() : Promise.resolve([])),
    [needPicking],
  );
  const [selections, setSelections] = useState<Record<ID, ID[]>>({});
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setSelections({});
    setErrors({});
    setIssues([]);
    setSubmitting(false);
    if (getContainer) {
      scrollContainerToTop(getContainer);
    }
  }, [open, recordId, getContainer]);

  const userTree: TreeOption[] = useMemo(
    () =>
      buildUserTree(
        deptsReq.data ?? [],
        (usersReq.data ?? []).filter((user) => user.enabled),
      ),
    [deptsReq.data, usersReq.data],
  );
  const candidateFailed = Boolean(usersReq.error || deptsReq.error);

  const reloadCandidates = () => {
    if (usersReq.error) {
      usersReq.reload();
    }
    if (deptsReq.error) {
      deptsReq.reload();
    }
  };

  const setNodeSelection = (nodeId: ID, userIds: ID[]) => {
    setSelections((previous) => ({ ...previous, [nodeId]: userIds }));
    setErrors((previous) => {
      if (!previous[nodeId]) {
        return previous;
      }
      const next = { ...previous };
      delete next[nodeId];
      return next;
    });
  };

  const validatePicking = (): boolean => {
    const next: Record<ID, string> = {};
    for (const node of initiatorNodes) {
      if ((selections[node.nodeId]?.length ?? 0) === 0) {
        next[node.nodeId] = `请选择${node.nodeName}的办理人`;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (submitting || !recordId) {
      return;
    }
    if (!validatePicking()) {
      return;
    }
    const selectedAssignees: Record<ID, ID[]> = {};
    for (const node of initiatorNodes) {
      const picked = selections[node.nodeId] ?? [];
      if (picked.length > 0) {
        selectedAssignees[node.nodeId] = picked;
      }
    }
    setSubmitting(true);
    try {
      const record = await ledgerService.submitRecord({
        ledgerId,
        recordId,
        terminal,
        selectedAssignees,
      });
      message.success('已提交审批');
      onSubmitted(record);
    } catch (failure) {
      const error = failure as ServiceError;
      if (
        error.code === 'CONFLICT' ||
        error.code === 'FORBIDDEN' ||
        error.code === 'NOT_FOUND'
      ) {
        message.error(error.message);
        onRefresh?.();
        setSubmitting(false);
        onCancel();
        return;
      }
      if (error.code === 'VALIDATION') {
        const allIssues = error.issues ?? [];
        const formIssues = allIssues.filter(
          (issue) => issue.tab === 'form' && Boolean(issue.target),
        );
        const otherIssues = allIssues.filter(
          (issue) => issue.tab !== 'form' || !issue.target,
        );
        if (formIssues.length > 0) {
          onFieldIssues?.(formIssues);
        }
        if (otherIssues.length > 0 || !onFieldIssues) {
          message.error(error.message);
          setIssues(
            allIssues.length > 0
              ? allIssues
              : [{ target: '', message: error.message }],
          );
        }
        setSubmitting(false);
        return;
      }
      message.error(error.message);
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
  };

  const close = () => {
    if (submitting) {
      return;
    }
    onCancel();
  };

  return (
    <Modal
      open={open}
      title="提交审批"
      onCancel={close}
      getContainer={getContainer}
      style={getContainer ? { maxWidth: '100%' } : undefined}
      styles={getContainer ? CONTAINED_MODAL_STYLES : undefined}
      mask={{ closable: false }}
      closable={!submitting}
      keyboard={!submitting}
      width={560}
      footer={
        <Space style={{ float: 'right' }}>
          <Button onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button
            type="primary"
            loading={submitting}
            onClick={() => void handleSubmit()}
          >
            {submitting ? '处理中…' : '确认提交'}
          </Button>
        </Space>
      }
    >
      <div style={{ lineHeight: '22px' }}>
        {recordLabel
          ? `确认提交「${recordLabel}」进入审批流程？`
          : '确认提交该记录进入审批流程？'}
      </div>
      {issues.length > 0 ? (
        <Alert
          type="error"
          showIcon
          style={{ marginTop: 12 }}
          title="提交未通过校验"
          description={
            <ul style={{ margin: 0, paddingInlineStart: 20 }}>
              {issues.map((issue) => (
                <li key={`${issue.tab ?? ''}:${issue.target}:${issue.message}`}>
                  {issue.message}
                </li>
              ))}
            </ul>
          }
        />
      ) : null}
      {initiatorNodes.length > 0 ? (
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 8, color: 'rgba(0,0,0,0.65)' }}>
            以下节点由发起人选择办理人：
          </div>
          {candidateFailed ? (
            <Alert
              type="warning"
              showIcon
              title="人员或部门数据加载失败"
              action={
                <Button size="small" onClick={reloadCandidates}>
                  重新加载
                </Button>
              }
            />
          ) : null}
          {initiatorNodes.map((node) => {
            const controlId = `submit-assignee-${node.nodeId}`;
            const label = nodeRuleLabel(node);
            const error = errors[node.nodeId];
            const picked = selections[node.nodeId] ?? [];
            return (
              <div key={node.nodeId} style={{ marginBottom: 12 }}>
                <label
                  htmlFor={controlId}
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'rgba(0,0,0,0.85)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{ color: '#ff4d4f', marginInlineEnd: 4 }}
                  >
                    *
                  </span>
                  {label}
                  {node.multiple ? '（可多选）' : ''}
                </label>
                {node.multiple ? (
                  <TreeSelect
                    id={controlId}
                    multiple
                    treeCheckable
                    treeCheckStrictly
                    showSearch={{ treeNodeFilterProp: 'title' }}
                    treeDefaultExpandAll
                    style={{ width: '100%' }}
                    placeholder={
                      usersReq.loading || deptsReq.loading
                        ? '正在加载人员…'
                        : `请选择${label}`
                    }
                    treeData={userTree}
                    value={picked}
                    status={error ? 'error' : undefined}
                    notFoundContent="未找到匹配选项"
                    onChange={(next) =>
                      setNodeSelection(node.nodeId, toIds(next))
                    }
                  />
                ) : (
                  <TreeSelect
                    id={controlId}
                    showSearch={{ treeNodeFilterProp: 'title' }}
                    treeDefaultExpandAll
                    allowClear
                    style={{ width: '100%' }}
                    placeholder={
                      usersReq.loading || deptsReq.loading
                        ? '正在加载人员…'
                        : `请选择${label}`
                    }
                    treeData={userTree}
                    value={picked[0]}
                    status={error ? 'error' : undefined}
                    notFoundContent="未找到匹配选项"
                    onChange={(next) =>
                      setNodeSelection(
                        node.nodeId,
                        typeof next === 'string' ? [next] : [],
                      )
                    }
                  />
                )}
                {error ? (
                  <div
                    role="alert"
                    style={{ color: '#cf1322', fontSize: 12, marginTop: 4 }}
                  >
                    {error}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </Modal>
  );
}
