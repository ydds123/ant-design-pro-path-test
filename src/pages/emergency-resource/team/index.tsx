import { PageContainer } from '@ant-design/pro-components';
import { Tabs } from 'antd';
import { useState } from 'react';
import BaseTable from './components/BaseTable';
import TrainingTable from './components/TrainingTable';
import ParticipationTable from './components/ParticipationTable';
import type { TeamBase } from './data.d';
import { initialBases } from './constants';

const TeamManagement: React.FC = () => {
  const isAdmin = false;

  const [activeTab, setActiveTab] = useState('base');
  const [teams, setTeams] = useState<TeamBase[]>(initialBases);

  return (
    <PageContainer>
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
        { key: 'base', label: '队伍基础信息', children: <BaseTable isAdmin={isAdmin} teams={teams} onTeamsChange={setTeams} /> },
        { key: 'training', label: '训练记录', children: <TrainingTable isAdmin={isAdmin} teams={teams} /> },
        { key: 'participation', label: '参与救援记录', children: <ParticipationTable isAdmin={isAdmin} teams={teams} /> },
      ]} />
    </PageContainer>
  );
};

export default TeamManagement;
