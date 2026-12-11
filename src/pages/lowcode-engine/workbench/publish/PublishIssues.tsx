import { Alert, Button } from 'antd';
import { useEffect, useState } from 'react';
import { issueLabel } from '../../engine/rules/publishValidation';
import { useWorkbench } from '../WorkbenchContext';

/**
 * 发布校验问题清单（PRD 3.5）：
 * 在工作台页签下方显示，逐条列出「{配置项}：{原因}」，点击跳到对应页签。
 * 再次保存成功或发布成功后由 WorkbenchContext 清空；也可手动关闭。
 */
export default function PublishIssues() {
  const { issues, snapshot, gotoTab } = useWorkbench();
  const [closed, setClosed] = useState(false);

  // 出现新一批问题（保存、发布时重新收集）后重新展开。
  useEffect(() => {
    setClosed(false);
  }, [issues]);

  if (closed || issues.length === 0) {
    return null;
  }

  return (
    <Alert
      type="error"
      showIcon
      closable={{ onClose: () => setClosed(true) }}
      title="发布校验未通过，请修正后重新发布"
      description={
        <div>
          {issues.map((issue) => (
            <div
              key={`${issue.tab ?? 'none'}-${issue.target}-${issue.message}`}
            >
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto' }}
                onClick={() => gotoTab(issue.tab ?? 'menu')}
              >
                {issueLabel(issue, snapshot)}：{issue.message}
              </Button>
            </div>
          ))}
        </div>
      }
      style={{ marginBottom: 16 }}
    />
  );
}
