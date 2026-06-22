import { PageContainer } from '@ant-design/pro-components';
import CenterInfoTable from './components/CenterInfoTable';

const EmergencyResourceCenter: React.FC = () => {
  const isAdmin = false;

  return (
    <PageContainer>
      <CenterInfoTable isAdmin={isAdmin} />
    </PageContainer>
  );
};

export default EmergencyResourceCenter;
