import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import { Space, Tabs, Tag } from 'antd';
import { useEffect, useState } from 'react';
import AppSign from './AppSign';
import './index.less';
import WebConfig from './WebConfig';

type TabKey = 'web' | 'app';

const parseTab = (search: string): TabKey =>
  new URLSearchParams(search).get('tab') === 'app' ? 'app' : 'web';

export default function JsaSignPage() {
  const { search } = useLocation();
  const [activeKey, setActiveKey] = useState<TabKey>(() => parseTab(search));

  useEffect(() => {
    setActiveKey(parseTab(search));
  }, [search]);

  const handleTabChange = (key: string) => {
    const next: TabKey = key === 'app' ? 'app' : 'web';
    setActiveKey(next);
    history.replace({
      pathname: '/jsa-sign',
      search: next === 'app' ? '?tab=app' : '',
    });
  };

  return (
    <PageContainer
      title="JSA逐项签字"
      subTitle="112迭代 · Web端JSA配置 + APP端逐项签字"
      tags={
        <Space size={6}>
          <Tag color="blue">原型</Tag>
          <Tag>交互复刻</Tag>
        </Space>
      }
    >
      <Tabs
        activeKey={activeKey}
        onChange={handleTabChange}
        destroyOnHidden={false}
        items={[
          {
            key: 'web',
            label: 'Web端 · JSA配置',
            children: <WebConfig />,
          },
          {
            key: 'app',
            label: 'APP端 · 逐项签字',
            children: <AppSign />,
          },
        ]}
      />
    </PageContainer>
  );
}
