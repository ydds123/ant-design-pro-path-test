import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { App, Button, Result, Space, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { ledgerService } from '../../engine/service';
import { useDemoState } from '../../engine/store';
import type { LedgerRecord } from '../../engine/types';
import { APP_PHONE_CONTENT_ID } from '../../shared/detail/DetailTableDrawer';
import FormRenderer from '../../shared/FormRenderer';
import { useServiceRequest } from '../../shared/useServiceRequest';
import AppRecordForm from './AppRecordForm';
import PhoneFrame from './PhoneFrame';
import { TEXT_BUTTON_STYLE } from './touchTargets';

/** 详情（PRD 4.2「查看与编辑」）：按正式表单分组只读展示，分组可折叠且默认展开。 */
export default function AppRecordDetail() {
  const { code = '', recordId = '' } = useParams<{
    code: string;
    recordId: string;
  }>();
  const navigate = useNavigate();
  const { message } = App.useApp();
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

  // A-10：记录已被删除时不再给必然失败的「重新加载」，提示后回到列表（PRD 2.5「记录已删除」）。
  useEffect(() => {
    if (recordReq.error?.code !== 'NOT_FOUND') {
      return;
    }
    message.error('记录已删除');
    navigate(`/lowcode-engine/app/ledger/${code}`, { replace: true });
  }, [recordReq.error, message, navigate, code]);

  if (metaReq.error) {
    return (
      <PageContainer title="APP 模拟器">
        <PhoneFrame title="记录详情" onBack={back}>
          <Result
            status="warning"
            title={metaReq.error.message}
            extra={
              <Button style={TEXT_BUTTON_STYLE} onClick={back}>
                返回
              </Button>
            }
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

  if (recordReq.error?.code === 'NOT_FOUND') {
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
            记录已删除，正在返回台账列表…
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
                <Button
                  type="primary"
                  style={TEXT_BUTTON_STYLE}
                  onClick={recordReq.reload}
                >
                  重新加载
                </Button>
                <Button style={TEXT_BUTTON_STYLE} onClick={back}>
                  返回
                </Button>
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
            <Tooltip title="编辑记录">
              <Button
                type="primary"
                style={TEXT_BUTTON_STYLE}
                onClick={() => setEditing(true)}
              >
                编辑
              </Button>
            </Tooltip>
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
