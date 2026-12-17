import { ExclamationCircleOutlined } from '@ant-design/icons';
import { App, Button, theme } from 'antd';
import { useEffect, useState } from 'react';
import { issueLabel } from '../../engine/rules/publishValidation';
import {
  layoutHintMessage,
  lintWorkflowLayout,
} from '../../engine/rules/workflowLayoutLint';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { ConfigSnapshot } from '../../engine/types';
import { focusInvolveApprovalField } from '../menu/involveApprovalAnchor';
import { useWorkbench } from '../WorkbenchContext';
import { WORKFLOW_LAYOUT_EVENT, WORKFLOW_LOCATE_EVENT } from '../workflow/ops';

const NOTIFY_KEY = 'lowcode-publish-issues';

/** 定位后滚动到可视区域，避免字段在画布视口外时用户看不到变化（F-17）。 */
function revealTarget(issue: ValidationIssue, snapshot: ConfigSnapshot): void {
  if (issue.tab !== 'form') {
    // 其他页签的设置就在该页签上：切过去并把页面滚到顶部。
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const { target } = issue;
  const field = snapshot.form.fields[target];
  const group = snapshot.form.canvas.find(
    (node) => node.kind === 'group' && node.id === target,
  );
  let label: string | null = null;
  if (field) {
    label = `选中字段：${field.name}`;
  } else if (group && group.kind === 'group') {
    label = `分组：${group.name}`;
  }
  if (!label) {
    return;
  }
  // 画布卡片用 aria-label 标识选中按钮，这里按名称找到它并模拟点击（选中字段）。
  const found = Array.from(
    document.querySelectorAll<HTMLElement>('[aria-label]'),
  ).find((element) => element.getAttribute('aria-label') === label);
  if (!found) {
    return;
  }
  found.click();
  found.scrollIntoView({ block: 'center' });
}

/**
 * 校验问题通知（PRD 3.5，2026-12-17 用户要求改用 antd 原生提示层）：
 * 通过 antd notification 浮层逐条列出「{配置项}：{原因}」，每条带「定位」：
 * 切到问题所在页签，表单问题直接选中并滚动到对应字段（F-17）。
 * 再次保存成功或发布成功后由 WorkbenchContext 清空。
 */
export default function PublishIssues() {
  const { issues, snapshot, gotoTab, issueSource } = useWorkbench();
  const { notification } = App.useApp();
  const { token } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  const layoutLint = lintWorkflowLayout(snapshot.workflow);
  const layoutHint = layoutLint.hasProblem
    ? layoutHintMessage(layoutLint)
    : null;

  // 出现新一批问题（保存、发布时重新收集）后重新展开。
  useEffect(() => {
    setCollapsed(false);
  }, [issues]);

  useEffect(() => {
    if (issues.length === 0) {
      notification.destroy(NOTIFY_KEY);
      return;
    }
    const title =
      issueSource === 'draft'
        ? '草稿保存校验未通过，请修正后重新保存'
        : '发布校验未通过，请修正后重新发布';
    const handleLocate = (issue: ValidationIssue) => {
      gotoTab(issue.tab ?? 'menu');
      // 等页签切换渲染完成后再选中并滚动。
      window.setTimeout(() => {
        if (issue.tab === 'workflow') {
          window.dispatchEvent(
            new CustomEvent<string>(WORKFLOW_LOCATE_EVENT, {
              detail: issue.target,
            }),
          );
          return;
        }
        if (issue.tab === 'menu' && issue.target === 'involveApproval') {
          focusInvolveApprovalField();
          return;
        }
        revealTarget(issue, snapshot);
      }, 0);
    };

    notification.open({
      key: NOTIFY_KEY,
      type: 'error',
      title: `${title}（共 ${issues.length} 项）`,
      duration: 0,
      placement: 'top',
      style: { marginTop: 88 },
      description: collapsed ? null : (
        <div style={{ maxHeight: 200, overflow: 'auto' }}>
          {issues.map((issue) => (
            <div
              key={`${issue.tab ?? 'none'}-${issue.target}-${issue.message}`}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                whiteSpace: 'normal',
                wordBreak: 'break-word',
              }}
            >
              <span style={{ flex: 1 }}>
                {issueLabel(issue, snapshot)}：{issue.message}
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', flex: 'none' }}
                onClick={() => handleLocate(issue)}
              >
                定位
              </Button>
            </div>
          ))}
          {layoutHint ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                whiteSpace: 'normal',
                wordBreak: 'break-word',
              }}
            >
              <ExclamationCircleOutlined
                style={{
                  color: token.colorWarning,
                  marginTop: 4,
                  flex: 'none',
                }}
              />
              <span style={{ flex: 1, color: token.colorWarningText }}>
                {layoutHint}
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', flex: 'none' }}
                onClick={() => {
                  gotoTab('workflow');
                  notification.destroy(NOTIFY_KEY);
                  window.setTimeout(() => {
                    window.dispatchEvent(
                      new CustomEvent<string>(WORKFLOW_LAYOUT_EVENT),
                    );
                  }, 50);
                }}
              >
                一键整理
              </Button>
            </div>
          ) : null}
        </div>
      ),
      actions: (
        <Button
          type="link"
          size="small"
          style={{ padding: 0 }}
          onClick={() => setCollapsed((previous) => !previous)}
        >
          {collapsed ? '展开' : '收起'}
        </Button>
      ),
    });
  }, [issues, snapshot, issueSource, gotoTab, collapsed, notification]);

  useEffect(
    () => () => {
      notification.destroy(NOTIFY_KEY);
    },
    [notification],
  );

  return null;
}
