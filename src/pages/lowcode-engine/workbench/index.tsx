import { LoadingOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import { Alert, App, Button, Modal, Result, Spin } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ledgerService } from '../engine/service';
import type { ServiceError } from '../engine/serviceContract';
import type { ConfigSnapshot, ID, LedgerFunction } from '../engine/types';
import { useServiceRequest } from '../shared/useServiceRequest';
import FormDesignerTab from './form-designer';
import ListConfigTab from './list-config';
import MenuConfigTab from './menu/MenuConfigTab';
import PublishIssues from './publish/PublishIssues';
import PublishModal from './publish/PublishModal';
import {
  useWorkbench,
  WorkbenchProvider,
  type WorkbenchTab,
} from './WorkbenchContext';

const TAB_KEYS: WorkbenchTab[] = ['menu', 'form', 'list'];
const TAB_LIST = [
  { key: 'menu', tab: '菜单配置' },
  { key: 'form', tab: '表单与字段配置' },
  { key: 'list', tab: '页面与列表配置' },
];
const NOT_READY_TEXT =
  '请先在菜单配置中补齐菜单名称、状态和已启用端的图标并保存';

/** history.block 回调收到的导航事务，只需保留 retry。 */
interface NavTransition {
  retry(): void;
}

interface WorkbenchParams {
  mode: 'create' | 'edit';
  webParentId: ID | null;
  ledgerId: ID | null;
  tab: WorkbenchTab;
}

function parseTab(value: string | null): WorkbenchTab {
  return TAB_KEYS.includes(value as WorkbenchTab)
    ? (value as WorkbenchTab)
    : 'menu';
}

function parseParams(search: string): WorkbenchParams {
  const query = new URLSearchParams(search);
  const ledgerId = query.get('ledgerId');
  const mode = query.get('mode') === 'edit' && ledgerId ? 'edit' : 'create';
  return {
    mode,
    webParentId: query.get('webParentId'),
    ledgerId: mode === 'edit' ? ledgerId : null,
    tab: parseTab(query.get('tab')),
  };
}

/** 工作台（PRD 3.2）：加载、页签、保存草稿、离开提示。 */
export default function WorkbenchPage() {
  const location = useLocation();
  const [params] = useState(() => parseParams(location.search));
  const request = useServiceRequest(
    () =>
      params.mode === 'edit'
        ? ledgerService.openWorkbench({
            mode: 'edit',
            ledgerId: params.ledgerId ?? '',
          })
        : ledgerService.openWorkbench({
            mode: 'create',
            webParentId: params.webParentId,
          }),
    [],
  );

  const title = params.mode === 'edit' ? '编辑台账' : '新增台账';

  if (request.error && !request.data) {
    const error = request.error;
    if (error.code === 'FORBIDDEN') {
      return (
        <PageContainer title={title}>
          <Result status="403" title={error.message} />
        </PageContainer>
      );
    }
    if (error.code === 'NOT_FOUND') {
      return (
        <PageContainer title={title}>
          <Result
            status="404"
            title={error.message}
            extra={
              <Button
                type="primary"
                onClick={() => history.push('/lowcode-engine/console')}
              >
                返回控制台
              </Button>
            }
          />
        </PageContainer>
      );
    }
    return (
      <PageContainer title={title}>
        <Result
          status="error"
          title="加载失败，请重新加载"
          extra={
            <Button type="primary" onClick={request.reload}>
              重新加载
            </Button>
          }
        />
      </PageContainer>
    );
  }

  if (!request.data) {
    return (
      <PageContainer title={title}>
        <div style={{ textAlign: 'center', padding: '80px 0' }}>
          <Spin />
          <div style={{ marginTop: 12, color: '#8c8c8c' }}>正在加载…</div>
        </div>
      </PageContainer>
    );
  }

  return <WorkbenchLoaded params={params} data={request.data} />;
}

interface WorkbenchLoadedProps {
  params: WorkbenchParams;
  data: {
    ledger: LedgerFunction | null;
    snapshot: ConfigSnapshot;
    draftRev: number;
  };
}

function WorkbenchLoaded({ params, data }: WorkbenchLoadedProps) {
  const [mode, setMode] = useState<'create' | 'edit'>(params.mode);
  const [ledger, setLedger] = useState<LedgerFunction | null>(data.ledger);
  const [tab, setTab] = useState<WorkbenchTab>(params.tab);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const gotoTab = useCallback((next: WorkbenchTab) => {
    setTab(next);
    const query = new URLSearchParams(window.location.search);
    query.set('tab', next);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${query.toString()}`,
    );
  }, []);

  const handleFirstSave = useCallback((saved: LedgerFunction) => {
    setMode('edit');
    setLedger(saved);
    const query = new URLSearchParams(window.location.search);
    query.delete('webParentId');
    query.set('mode', 'edit');
    query.set('ledgerId', saved.id);
    query.set('tab', tabRef.current);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${query.toString()}`,
    );
  }, []);

  const getCurrentTab = useCallback(() => tabRef.current, []);

  return (
    <WorkbenchProvider
      mode={mode}
      ledger={ledger}
      snapshot={data.snapshot}
      draftRev={data.draftRev}
      gotoTab={gotoTab}
      onFirstSave={handleFirstSave}
      onLedgerChange={setLedger}
      getCurrentTab={getCurrentTab}
    >
      <WorkbenchView
        tab={tab}
        gotoTab={gotoTab}
        onLedgerChange={setLedger}
        inlineCreate={params.mode === 'create' && params.webParentId !== null}
        inlineWebParentId={params.webParentId}
      />
    </WorkbenchProvider>
  );
}

interface WorkbenchViewProps {
  tab: WorkbenchTab;
  gotoTab(tab: WorkbenchTab): void;
  onLedgerChange(ledger: LedgerFunction): void;
  inlineCreate: boolean;
  inlineWebParentId: ID | null;
}

function WorkbenchView({
  tab,
  gotoTab,
  onLedgerChange,
  inlineCreate,
  inlineWebParentId,
}: WorkbenchViewProps) {
  const { message } = App.useApp();
  const { mode, ledger, dirty, tableReady, saveDraft } = useWorkbench();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [publishLedgerId, setPublishLedgerId] = useState<ID | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const pendingRef = useRef<NavTransition | null>(null);
  const blockerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const unblock = history.block((transition) => {
      pendingRef.current = transition;
      setLeaveOpen(true);
    });
    blockerRef.current = unblock;
    return () => {
      blockerRef.current = null;
      unblock();
    };
  }, [dirty]);

  const runSave = async (): Promise<boolean> => {
    if (savingRef.current) {
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveDraft();
      return result !== null;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** 发布前先保存未提交改动；保存成功后才打开确认框（PRD 3.5）。 */
  const handlePublish = async () => {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveDraft();
      if (result) {
        setPublishLedgerId(result.ledger.id);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const finishLeave = () => {
    const transition = pendingRef.current;
    pendingRef.current = null;
    setLeaveOpen(false);
    blockerRef.current?.();
    blockerRef.current = null;
    transition?.retry();
  };

  const handleLeaveSave = async () => {
    const saved = await runSave();
    if (saved) {
      finishLeave();
    } else {
      setLeaveOpen(false);
    }
  };

  const handleRetryCreateTable = async () => {
    if (!ledger) {
      return;
    }
    setRetrying(true);
    try {
      const updated = await ledgerService.retryCreateTable(ledger.id);
      onLedgerChange(updated);
      message.success('台账表已创建');
    } catch (error) {
      message.error((error as ServiceError).message);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <>
      <PageContainer
        title={mode === 'create' ? '新增台账' : '编辑台账'}
        onBack={() => history.push('/lowcode-engine/console')}
        extra={[
          <Button
            key="save-draft"
            disabled={saving}
            icon={saving ? <LoadingOutlined spin /> : undefined}
            onClick={() => {
              void runSave();
            }}
          >
            {saving ? '保存中…' : '保存草稿'}
          </Button>,
          <Button
            key="publish"
            type="primary"
            disabled={saving}
            icon={saving ? <LoadingOutlined spin /> : undefined}
            onClick={() => {
              void handlePublish();
            }}
          >
            {saving ? '保存中…' : '发布'}
          </Button>,
        ]}
        tabList={TAB_LIST}
        tabActiveKey={tab}
        onTabChange={(key) => gotoTab(key as WorkbenchTab)}
      >
        <PublishIssues />
        {ledger?.tableStatus === 'failed' ? (
          <Alert
            type="warning"
            showIcon
            title="草稿已保存，台账表创建失败，请重试建表。"
            action={
              <Button
                size="small"
                disabled={retrying}
                loading={retrying}
                onClick={() => {
                  void handleRetryCreateTable();
                }}
              >
                {retrying ? '处理中…' : '重试建表'}
              </Button>
            }
            style={{ marginBottom: 16 }}
          />
        ) : null}

        <div style={{ display: tab === 'menu' ? undefined : 'none' }}>
          <MenuConfigTab
            inlineCreate={inlineCreate}
            inlineWebParentId={inlineWebParentId}
          />
        </div>
        <div style={{ display: tab === 'form' ? undefined : 'none' }}>
          {tableReady ? (
            <FormDesignerTab />
          ) : (
            <Alert type="info" showIcon title={NOT_READY_TEXT} />
          )}
        </div>
        <div style={{ display: tab === 'list' ? undefined : 'none' }}>
          {tableReady ? (
            <ListConfigTab />
          ) : (
            <Alert type="info" showIcon title={NOT_READY_TEXT} />
          )}
        </div>
      </PageContainer>

      {publishLedgerId ? (
        <PublishModal
          ledgerId={publishLedgerId}
          onClose={() => setPublishLedgerId(null)}
        />
      ) : null}

      <Modal
        open={leaveOpen}
        title="离开工作台"
        closable={false}
        mask={{ closable: false }}
        footer={[
          <Button
            key="continue"
            onClick={() => {
              pendingRef.current = null;
              setLeaveOpen(false);
            }}
          >
            继续编辑
          </Button>,
          <Button
            key="save"
            type="primary"
            disabled={saving}
            icon={saving ? <LoadingOutlined spin /> : undefined}
            onClick={() => {
              void handleLeaveSave();
            }}
          >
            {saving ? '保存中…' : '保存草稿'}
          </Button>,
          <Button key="discard" danger onClick={finishLeave}>
            放弃本次未保存改动
          </Button>,
        ]}
      >
        配置尚未保存，离开前是否保存草稿？
      </Modal>
    </>
  );
}
