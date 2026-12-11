import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { Button, Card, Result, Space } from 'antd';
import { useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta, ServiceError } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import FormRenderer from '../../shared/FormRenderer';
import { useServiceRequest } from '../../shared/useServiceRequest';
import RecordFormDrawer from './RecordFormDrawer';

interface RecordDetailProps {
  code: string;
  recordId: string;
  meta: RuntimeMeta;
}

function RecordDetail({ code, recordId, meta }: RecordDetailProps) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const recordReq = useServiceRequest(
    () => ledgerService.getRecord(meta.ledger.id, recordId),
    [meta.ledger.id, recordId, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);
  const snapshot = meta.version.snapshot;
  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta.ledger.currentVersion,
    }),
    [usersReq.data, deptsReq.data, meta.ledger.currentVersion],
  );

  const back = () => navigate(`/lowcode-engine/ledger/${code}`);

  if (recordReq.error) {
    return (
      <PageContainer title={`${snapshot.menu.name}详情`} onBack={back}>
        <Result
          status="error"
          title="记录加载失败，请重新加载"
          subTitle={recordReq.error.message}
          extra={
            <Space>
              <Button type="primary" onClick={recordReq.reload}>
                重新加载
              </Button>
              <Button onClick={back}>返回</Button>
            </Space>
          }
        />
      </PageContainer>
    );
  }
  if (!recordReq.data) {
    return (
      <PageContainer
        title={`${snapshot.menu.name}详情`}
        loading
        onBack={back}
      />
    );
  }
  const record = recordReq.data;

  return (
    <PageContainer
      title={`${snapshot.menu.name}详情`}
      onBack={back}
      extra={
        meta.allowedOps.includes('edit') ? (
          <Button type="primary" onClick={() => setDrawerOpen(true)}>
            编辑
          </Button>
        ) : null
      }
    >
      <Card size="small">
        <FormRenderer
          form={snapshot.form}
          mode="view"
          values={record.values}
          record={record}
          optionSources={sourcesReq.data ?? []}
          ctx={displayCtx}
        />
      </Card>
      <RecordFormDrawer
        open={drawerOpen}
        mode="edit"
        ledgerCode={code}
        record={record}
        meta={meta}
        optionSources={sourcesReq.data ?? []}
        displayCtx={displayCtx}
        onCancel={() => setDrawerOpen(false)}
        onSaved={() => {
          setDrawerOpen(false);
          recordReq.reload();
        }}
        onRefresh={() => recordReq.reload()}
      />
    </PageContainer>
  );
}

export default function RecordPage() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const navigate = useNavigate();
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'web'),
    [code, currentUserId],
  );

  if (metaReq.error) {
    const error = metaReq.error as ServiceError;
    return (
      <PageContainer title="记录详情">
        <Result
          status="error"
          title={error.message}
          extra={
            <Button onClick={() => navigate('/lowcode-engine/console')}>
              返回
            </Button>
          }
        />
      </PageContainer>
    );
  }
  if (!metaReq.data) {
    return <PageContainer title="记录详情" loading />;
  }
  return <RecordDetail code={code} recordId={recordId} meta={metaReq.data} />;
}
