import { PageContainer } from '@ant-design/pro-components';
import { useNavigate, useParams } from '@umijs/max';
import { Alert, Button, Result, Space } from 'antd';
import { useMemo, useState } from 'react';
import type { DisplayCtx } from '../../engine/rules/fieldDisplay';
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta, ServiceError } from '../../engine/serviceContract';
import { useDemoState } from '../../engine/store';
import { useBackButtonLabel } from '../../shared/a11y';
import { useServiceRequest } from '../../shared/useServiceRequest';
import RecordFormModal from './RecordFormModal';

interface RecordDetailProps {
  code: string;
  recordId: string;
  meta: RuntimeMeta;
  onMetaReload?: () => void;
}

/**
 * 独立详情路由（UX7）：路由保留用于从集中页、APP 等外部入口跳转，
 * 内容区用与列表相同的查看浮窗（RecordFormModal）展示，样式与交互同浮窗一致；
 * 纯台账不显示状态栏与流程入口，台账+审批流保留流程信息与「进度」。
 */
function RecordDetail({
  code,
  recordId,
  meta,
  onMetaReload,
}: RecordDetailProps) {
  const navigate = useNavigate();
  const [refreshTick, setRefreshTick] = useState(0);
  const currentUserId = useDemoState((state) => state.demo.currentUserId);
  const recordReq = useServiceRequest(
    () => ledgerService.getRecord(meta.ledger.id, recordId),
    [meta.ledger.id, recordId, currentUserId, refreshTick],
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
      optionSources: sourcesReq.data,
      statusSourceId: snapshot.workflow.statusSourceId,
    }),
    [
      usersReq.data,
      deptsReq.data,
      meta.ledger.currentVersion,
      snapshot.workflow.statusSourceId,
      sourcesReq.data,
    ],
  );

  const back = () => navigate(`/lowcode-engine/ledger/${code}`);
  useBackButtonLabel('返回台账列表');

  if (recordReq.error) {
    // 已删除记录给「返回列表」；其他失败才重试（PRD 4.1「维护时记录已被删除」、R-13）。
    const notFound = recordReq.error.code === 'NOT_FOUND';
    return (
      <PageContainer title={`${snapshot.menu.name}详情`} onBack={back}>
        <Result
          status={notFound ? 'info' : 'error'}
          title={notFound ? '记录已删除' : '记录加载失败，请重新加载'}
          subTitle={
            notFound
              ? '该记录已删除，已退出业务查询。'
              : recordReq.error.message
          }
          extra={
            notFound ? (
              <Button type="primary" onClick={back}>
                返回列表
              </Button>
            ) : (
              <Space>
                <Button onClick={back}>返回</Button>
                <Button type="primary" onClick={recordReq.reload}>
                  重新加载
                </Button>
              </Space>
            )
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
  const optionFailed = Boolean(
    sourcesReq.error || usersReq.error || deptsReq.error,
  );
  const viewNotice = optionFailed ? (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 12 }}
      title="选项来源或人员、部门数据加载失败，部分字段显示可能不完整"
      action={
        <Button
          size="small"
          onClick={() => {
            if (sourcesReq.error) {
              sourcesReq.reload();
            }
            if (usersReq.error) {
              usersReq.reload();
            }
            if (deptsReq.error) {
              deptsReq.reload();
            }
          }}
        >
          重新加载
        </Button>
      }
    />
  ) : undefined;
  const refresh = () => {
    setRefreshTick((value) => value + 1);
    onMetaReload?.();
  };
  return (
    <PageContainer title={false} onBack={back}>
      <RecordFormModal
        open
        mode="view"
        ledgerCode={code}
        record={record}
        meta={meta}
        optionSources={sourcesReq.data ?? []}
        displayCtx={displayCtx}
        viewNotice={viewNotice}
        onCancel={back}
        onSaved={() => setRefreshTick((value) => value + 1)}
        onMetaUpdated={() => onMetaReload?.()}
        onRefresh={refresh}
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
  // PageContainer 自带的返回按钮 aria-label 是英文 "back"，这里改成中文（R2-C 重点 3）。
  useBackButtonLabel();

  if (metaReq.error) {
    const error = metaReq.error as ServiceError;
    return (
      <PageContainer title="记录详情">
        <Result
          status="error"
          title={error.message}
          subTitle="请重新加载；若仍失败，请联系台账配置人员核对入口与授权。"
          extra={
            <Space>
              <Button onClick={() => navigate('/lowcode-engine/console')}>
                返回
              </Button>
              <Button type="primary" onClick={metaReq.reload}>
                重新加载
              </Button>
            </Space>
          }
        />
      </PageContainer>
    );
  }
  if (!metaReq.data) {
    return <PageContainer title="记录详情" loading />;
  }
  return (
    <RecordDetail
      code={code}
      recordId={recordId}
      meta={metaReq.data}
      onMetaReload={metaReq.reload}
    />
  );
}
