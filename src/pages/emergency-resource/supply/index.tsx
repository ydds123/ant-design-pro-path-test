import { PageContainer } from '@ant-design/pro-components';
import { Tabs } from 'antd';
import { useState } from 'react';
import BaseTable from './components/BaseTable';
import InspectionTable from './components/InspectionTable';
import AvailabilityTable from './components/AvailabilityTable';
import CompletenessTable from './components/CompletenessTable';
import {
  initialBaseData,
  initialInspectionData,
  initialAvailabilityData,
  initialCompletenessData,
} from './constants';

const SupplyPage: React.FC = () => {
  const isAdmin = false;
  const [activeTab, setActiveTab] = useState('base');

  const [baseList, setBaseList] = useState(initialBaseData);
  const [inspectionList, setInspectionList] = useState(initialInspectionData);
  const [availabilityList, setAvailabilityList] = useState(initialAvailabilityData);
  const [completenessList, setCompletenessList] = useState(initialCompletenessData);

  const baseOptions = baseList.map((item) => ({ value: item.id, label: item.materialName }));

  return (
    <PageContainer>
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'base',
            label: '物资基础信息',
            children: <BaseTable dataList={baseList} setDataList={setBaseList} isAdmin={isAdmin} />,
          },
          {
            key: 'inspection',
            label: '检验检定记录',
            children: (
              <InspectionTable dataList={inspectionList} setDataList={setInspectionList} baseOptions={baseOptions} isAdmin={isAdmin} />
            ),
          },
          {
            key: 'availability',
            label: '可用性评估记录',
            children: (
              <AvailabilityTable dataList={availabilityList} setDataList={setAvailabilityList} baseOptions={baseOptions} isAdmin={isAdmin} />
            ),
          },
          {
            key: 'completeness',
            label: '完备性评估记录',
            children: (
              <CompletenessTable dataList={completenessList} setDataList={setCompletenessList} baseOptions={baseOptions} isAdmin={isAdmin} />
            ),
          },
        ]}
      />
    </PageContainer>
  );
};

export default SupplyPage;
