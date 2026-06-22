import { PageContainer } from '@ant-design/pro-components';
import { Tabs } from 'antd';
import { useState } from 'react';
import BaseTable from './components/BaseTable';
import TaskTable from './components/TaskTable';
import ParticipationTable from './components/ParticipationTable';

const EmergencyExpertPage: React.FC = () => {
  const isAdmin = false;
  const [activeTab, setActiveTab] = useState('base');

  return (
    <PageContainer>
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
        { key: 'base', label: '专家基础信息', children: <BaseTable isAdmin={isAdmin} /> },
        { key: 'task', label: '任务执行记录', children: <TaskTable isAdmin={isAdmin} /> },
        { key: 'participation', label: '参与救援调查记录', children: <ParticipationTable isAdmin={isAdmin} /> },
      ]} />
    </PageContainer>
  );
};

export default EmergencyExpertPage;
