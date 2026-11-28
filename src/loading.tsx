import { Card, Col, Row, Skeleton } from 'antd';

const chartCol = { xs: 24, sm: 24, md: 12, xl: 8 } as const;
const chartSkeletons = [
  'alarm-type',
  'alarm-trend',
  'area-population',
  'hotspot',
  'gather-trend',
  'gather-area',
  'closed-loop',
  'response-efficiency',
];

const DashboardLoading: React.FC = () => (
  <div
    style={{ padding: '24px 40px' }}
    role="status"
    aria-label="人员定位数据看板加载中"
  >
    <div style={{ height: 64 }}>
      <Skeleton
        active
        title={{ width: 240 }}
        paragraph={{ rows: 1, width: 420 }}
      />
    </div>

    <Card variant="borderless" style={{ height: 80, marginBottom: 16 }}>
      <Skeleton active title={false} paragraph={{ rows: 1, width: '100%' }} />
    </Card>

    <Row gutter={[16, 16]}>
      {[14, 10].map((span) => (
        <Col xs={24} xl={span} key={span}>
          <Card variant="borderless" style={{ height: 156 }}>
            <Skeleton active title={{ width: '32%' }} paragraph={{ rows: 2 }} />
          </Card>
        </Col>
      ))}

      {chartSkeletons.map((name) => (
        <Col {...chartCol} key={name}>
          <Card variant="borderless" style={{ height: 326 }}>
            <Skeleton active title={{ width: '38%' }} paragraph={{ rows: 6 }} />
          </Card>
        </Col>
      ))}
    </Row>
  </div>
);

/** 数据看板共用同一套首屏骨架：人员定位看板与特殊作业看板（前者文件的副本） */
const DASHBOARD_PATHS = [
  '/personnel-positioning-dashboard',
  '/special-work-dashboard',
];

const Loading: React.FC = () =>
  typeof window !== 'undefined' &&
  DASHBOARD_PATHS.includes(window.location.pathname) ? (
    <DashboardLoading />
  ) : (
    <Skeleton style={{ padding: '24px 40px', height: '60vh' }} active />
  );

export default Loading;
