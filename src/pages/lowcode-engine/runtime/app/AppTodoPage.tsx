import { PageContainer } from '@ant-design/pro-components';
import { useNavigate } from '@umijs/max';
import { Empty } from 'antd';
import PhoneFrame from './PhoneFrame';

const EMPTY_TEXT = '暂无待办';

/**
 * APP 我的待办：v2.0 改为「任务列表」五个页签（契约 listWorkflowDocs），
 * 由 Q05 接入新数据源；Q01 先保留入口占位并隐藏待办数据读取。
 */
export default function AppTodoPage() {
  const navigate = useNavigate();
  return (
    <PageContainer title="APP 模拟器">
      {/* TODO(Q05)：接入 listWorkflowDocs({ tab: 'todo', terminal: 'app' }) */}
      <PhoneFrame
        title="我的待办"
        onBack={() => navigate('/lowcode-engine/app')}
      >
        <div style={{ padding: 12 }}>
          <Empty
            description={EMPTY_TEXT}
            style={{ padding: '40px 0' }}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        </div>
      </PhoneFrame>
    </PageContainer>
  );
}
