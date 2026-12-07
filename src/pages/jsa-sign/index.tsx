import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import { Tabs } from 'antd';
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
    <PageContainer title="JSA逐项签字">
      <Tabs
        activeKey={activeKey}
        onChange={handleTabChange}
        destroyOnHidden={false}
        items={[
          {
            key: 'web',
            label: 'Web端配置',
            children: <WebConfig />,
          },
          {
            key: 'app',
            label: 'APP端签字',
            children: (
              <div className="jsa-app-compare">
                <div className="jsa-app-col">
                  <div className="jsa-app-col-label">旧版 · 步骤执行人签字</div>
                  <AppSign variant="old" />
                </div>
                <div className="jsa-app-col">
                  <div className="jsa-app-col-label">
                    新版 · 风险控制措施逐项确认
                  </div>
                  <AppSign variant="new" />
                </div>
              </div>
            ),
          },
        ]}
      />
    </PageContainer>
  );
}
