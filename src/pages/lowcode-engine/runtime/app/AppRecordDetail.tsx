import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { Button, Result, Space } from 'antd';
import { useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import type { LedgerRecord } from '../../engine/types';
import { APP_PHONE_CONTENT_ID } from '../../shared/detail/DetailTableDrawer';
import FormRenderer from '../../shared/FormRenderer';
import { useServiceRequest } from '../../shared/useServiceRequest';
import AppRecordForm from './AppRecordForm';
import PhoneFrame from './PhoneFrame';

/** 详情（PRD 4.2「查看与编辑」）：按正式表单分组只读展示，分组可折叠且默认展开。 */
export default function AppRecordDetail() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const metaReq = useServiceRequest(
    () => ledgerService.getRuntimeMeta(code, 'app'),
    [code, currentUserId],
  );
  const meta = metaReq.data;
  const recordReq = useServiceRequest<LedgerRecord | null>(
    () =>
      meta
        ? ledgerService.getRecord(meta.ledger.id, recordId)
        : Promise.resolve(null),
    [meta?.ledger.id, recordId, currentUserId],
  );
  const sourcesReq = useServiceRequest(
    () => ledgerService.listOptionSources(),
    [],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: meta?.ledger.currentVersion ?? 0,
    }),
    [usersReq.data, deptsReq.data, meta?.ledger.currentVersion],
  );

  const back = () => navigate(`/lowcode-engine/app/ledger/${code}`);
  const title = meta?.version.snapshot.menu.name ?? '记录详情';

  if (metaReq.error) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title="记录详情" onBack={back}>
          <Result
            status="warning"
            title={metaReq.error.message}
            extra={<Button onClick={back}>返回</Button>}
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (!meta || recordReq.loading || sourcesReq.loading) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={back}>
          <div
            style={{
              padding: '64px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            正在加载…
          </div>
        </PhoneFrame>
      </PageContainer>
    );
  }

  if (recordReq.error || !recordReq.data) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title={title} onBack={back}>
          <Result
            status="error"
            title="记录加载失败，请重新加载"
            extra={
              <Space>
                <Button type="primary" onClick={recordReq.reload}>
                  重新加载
                </Button>
                <Button onClick={back}>返回</Button>
              </Space>
            }
          />
        </PhoneFrame>
      </PageContainer>
    );
  }

  const record = recordReq.data;
  const canEdit = meta.allowedOps.includes('edit');

  const handleSaved = () => {
    setEditing(false);
    recordReq.reload();
  };

  return (
    <PageContainer title="APP 模拟器">
      <PhoneFrame
        title={title}
        onBack={back}
        extra={
          canEdit ? (
            <Button
              size="small"
              type="primary"
              onClick={() => setEditing(true)}
            >
              编辑
            </Button>
          ) : null
        }
        overlay={
          editing ? (
            <AppRecordForm
              mode="edit"
              ledgerCode={code}
              record={record}
              meta={meta}
              optionSources={sourcesReq.data ?? []}
              displayCtx={displayCtx}
              onClose={() => setEditing(false)}
              onSaved={handleSaved}
              onRefresh={() => {
                metaReq.reload();
                recordReq.reload();
              }}
            />
          ) : null
        }
      >
        <div
          id={APP_PHONE_CONTENT_ID}
          style={{ position: 'relative', height: '100%' }}
        >
          <div style={{ padding: 12 }}>
            <FormRenderer
              form={meta.version.snapshot.form}
              mode="view"
              values={record.values}
              record={record}
              optionSources={sourcesReq.data ?? []}
              ctx={displayCtx}
              layout="app"
              terminal="app"
            />
          </div>
        </div>
      </PhoneFrame>
    </PageContainer>
  );
}
