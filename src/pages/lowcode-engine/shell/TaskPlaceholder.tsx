import { PageContainer } from '@ant-design/pro-components';
import { useLocation, useParams } from '@umijs/max';
import { Result, Typography } from 'antd';

interface TaskPlaceholderProps {
  task: string;
  title: string;
}

/** 后续任务的页面占位：显示任务号，并列出当前路径参数与查询参数，方便确认跳转带参是否正确。 */
export default function TaskPlaceholder({ task, title }: TaskPlaceholderProps) {
  const params = useParams();
  const location = useLocation();

  const paramText =
    Object.entries(params).length > 0
      ? Object.entries(params)
          .map(([key, value]) => `${key}=${value}`)
          .join('，')
      : '无';
  const queryText = location.search ? location.search.replace(/^\?/, '') : '无';

  return (
    <PageContainer title={title}>
      <Result status="info" title={title} subTitle={`${task} 实现`} />
      <Typography.Paragraph>
        <Typography.Text code>路径参数：{paramText}</Typography.Text>
      </Typography.Paragraph>
      <Typography.Paragraph style={{ marginBottom: 0 }}>
        <Typography.Text code>查询参数：{queryText}</Typography.Text>
      </Typography.Paragraph>
    </PageContainer>
  );
}
