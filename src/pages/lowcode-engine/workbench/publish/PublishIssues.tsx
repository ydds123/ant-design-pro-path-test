import { Alert, Button } from 'antd';
import { useEffect, useState } from 'react';
import { issueLabel } from '../../engine/rules/publishValidation';
import type { ValidationIssue } from '../../engine/serviceContract';
import type { ConfigSnapshot } from '../../engine/types';
import { focusInvolveApprovalField } from '../menu/involveApprovalAnchor';
import { useWorkbench } from '../WorkbenchContext';
import { WORKFLOW_LOCATE_EVENT } from '../workflow/ops';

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
 * 校验问题清单（PRD 3.5）：
 * 在工作台页签下方显示，逐条列出「{配置项}：{原因}」，每条带「定位」：
 * 切到问题所在页签，表单问题直接选中并滚动到对应字段（F-17）。
 * 再次保存成功或发布成功后由 WorkbenchContext 清空。
 * 清单可收起但不会消失，收起后保留「N 项校验问题」入口，避免没有对应控件的
 * 问题（如「表格」级）关闭后再也找不到。
 */
export default function PublishIssues() {
  const { issues, snapshot, gotoTab, issueSource } = useWorkbench();
  const [collapsed, setCollapsed] = useState(false);

  // 出现新一批问题（保存、发布时重新收集）后重新展开。
  useEffect(() => {
    setCollapsed(false);
  }, [issues]);

  if (issues.length === 0) {
    return null;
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

  return (
    <div
      style={{
        position: 'fixed',
        top: 96,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1100,
        width: 560,
        maxWidth: 'calc(100vw - 48px)',
        filter: 'drop-shadow(0 8px 24px rgba(0,0,0,0.16))',
      }}
    >
      <Alert
        type="error"
        showIcon
        title={`${title}（共 ${issues.length} 项）`}
        action={
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            onClick={() => setCollapsed((previous) => !previous)}
          >
            {collapsed ? '展开' : '收起'}
          </Button>
        }
        description={
          collapsed ? null : (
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
            </div>
          )
        }
        style={{ marginBottom: 0 }}
      />
    </div>
  );
}
