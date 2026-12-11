import { Alert, Button, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { issueLabel } from '../../engine/rules/publishValidation';
import { useWorkbench } from '../WorkbenchContext';

/**
 * 校验问题清单（PRD 3.5）：
 * 在工作台页签下方显示，逐条列出「{配置项}：{原因}」，点击跳到对应页签。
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

  return (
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
                style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}
              >
                <Typography.Link
                  style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}
                  onClick={() => gotoTab(issue.tab ?? 'menu')}
                >
                  {issueLabel(issue, snapshot)}：{issue.message}
                </Typography.Link>
              </div>
            ))}
          </div>
        )
      }
      style={{ marginBottom: 16 }}
    />
  );
}
