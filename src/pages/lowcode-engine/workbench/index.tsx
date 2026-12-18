import { ArrowLeftOutlined, LoadingOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Modal,
  Result,
  Skeleton,
  Space,
  Tabs,
  Tooltip,
  Typography,
} from 'antd';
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
import WorkflowTab from './workflow';

const TAB_KEYS: WorkbenchTab[] = ['menu', 'form', 'list', 'workflow'];
const TAB_LIST = [
  { key: 'menu', tab: '菜单配置' },
  { key: 'form', tab: '表单与字段配置' },
  { key: 'list', tab: '页面与列表配置' },
  { key: 'workflow', tab: '流程与审批配置' },
];
const NOT_READY_TEXT =
  '请先在菜单配置中补齐菜单名称、状态和已启用端的图标并保存';

/** 刷新兜底：页面隐藏前同步备份未保存快照，下次进入时恢复。 */
const UNSAVED_BACKUP_KEY = 'lowcode-demo:unsaved-backup:v1';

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
          <Result
            status="403"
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
          subTitle={error.message}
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
    // 加载态与加载完成后的头部结构一致，避免出现后页面高度跳动。
    return (
      <PageContainer
        title={title}
        tabList={TAB_LIST}
        tabActiveKey={params.tab}
        extra={
          <Space size={16}>
            <Button key="save-draft" disabled>
              保存草稿
            </Button>
            <Button key="publish" type="primary" disabled>
              发布
            </Button>
          </Space>
        }
      >
        <Skeleton active paragraph={{ rows: 6 }} />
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
  const {
    mode,
    ledger,
    dirty,
    tableReady,
    saveDraft,
    snapshot,
    lastSavedAt,
    saving: savingDraft,
    updateSnapshot,
  } = useWorkbench();
  const [submitting, setSubmitting] = useState<'save' | 'publish' | null>(null);
  const submittingRef = useRef(false);
  const saving = submitting !== null;
  const [publishLedgerId, setPublishLedgerId] = useState<ID | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveError, setLeaveError] = useState<string>();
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

  // 刷新 / 关标签页时提示未保存（history.block 只覆盖 SPA 内跳转）。
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [dirty]);

  // 编辑中自动保存：停止改动 0.8s 后静默保存一次，尽量缩小未保存窗口。
  useEffect(() => {
    if (
      mode !== 'edit' ||
      !ledger ||
      !tableReady ||
      !dirty ||
      publishLedgerId !== null
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (!submittingRef.current) {
        void saveDraft({ silent: true });
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [snapshot, mode, ledger, tableReady, dirty, publishLedgerId, saveDraft]);

  // 刷新兜底：页面隐藏/关闭前同步备份未保存的快照（自动保存窗口内的修改也不丢）。
  useEffect(() => {
    if (!ledger) {
      return;
    }
    const persistBackup = () => {
      if (!dirty) {
        return;
      }
      try {
        localStorage.setItem(
          UNSAVED_BACKUP_KEY,
          JSON.stringify({ ledgerId: ledger.id, at: Date.now(), snapshot }),
        );
      } catch {
        // 备份失败不阻塞离开。
      }
    };
    window.addEventListener('pagehide', persistBackup);
    window.addEventListener('beforeunload', persistBackup);
    return () => {
      window.removeEventListener('pagehide', persistBackup);
      window.removeEventListener('beforeunload', persistBackup);
    };
  }, [ledger, dirty, snapshot]);

  // 进入工作台时恢复上次刷新前的未保存快照（比当前草稿新才恢复）。
  const restoredRef = useRef(false);
  useEffect(() => {
    if (!ledger || restoredRef.current) {
      return;
    }
    restoredRef.current = true;
    try {
      const raw = localStorage.getItem(UNSAVED_BACKUP_KEY);
      if (!raw) {
        return;
      }
      localStorage.removeItem(UNSAVED_BACKUP_KEY);
      const backup = JSON.parse(raw) as {
        ledgerId?: string;
        at?: number;
        snapshot?: ConfigSnapshot;
      };
      if (
        !backup.snapshot ||
        backup.ledgerId !== ledger.id ||
        typeof backup.at !== 'number'
      ) {
        return;
      }
      const savedAt = ledger.draftSavedAt
        ? Date.parse(ledger.draftSavedAt.replace(' ', 'T'))
        : 0;
      if (!(backup.at > savedAt)) {
        return;
      }
      updateSnapshot((draft) => {
        draft.menu = backup.snapshot?.menu ?? draft.menu;
        draft.form = backup.snapshot?.form ?? draft.form;
        draft.list = backup.snapshot?.list ?? draft.list;
        draft.workflow = backup.snapshot?.workflow ?? draft.workflow;
      });
      message.info('已恢复上次刷新前未保存的修改');
    } catch {
      // 备份损坏时忽略，按正常草稿进入。
    }
  }, [ledger, message, updateSnapshot]);

  const runSave = async (): Promise<boolean> => {
    if (submittingRef.current) {
      return false;
    }
    submittingRef.current = true;
    setSubmitting('save');
    try {
      const result = await saveDraft();
      return result !== null;
    } finally {
      submittingRef.current = false;
      setSubmitting(null);
    }
  };

  /** 发布前先保存未提交改动；保存成功后才打开确认框（PRD 3.5）。 */
  const handlePublish = async () => {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setSubmitting('publish');
    try {
      const result = await saveDraft();
      if (result) {
        setPublishLedgerId(result.ledger.id);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(null);
    }
  };

  const finishLeave = () => {
    const transition = pendingRef.current;
    pendingRef.current = null;
    setLeaveOpen(false);
    setLeaveError(undefined);
    blockerRef.current?.();
    blockerRef.current = null;
    transition?.retry();
  };

  const handleLeaveSave = async () => {
    setLeaveError(undefined);
    const saved = await runSave();
    if (saved) {
      finishLeave();
    } else {
      // 失败时保留弹窗，让用户看到原因并重试，不能静默吞掉待跳转。
      setLeaveError(
        '保存失败，配置仍留在当前页。请修正后重试保存，或选择继续编辑、放弃本次未保存改动。',
      );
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

  const menuName = snapshot.menu.name.trim();
  const pageTitle = menuName || (mode === 'create' ? '新增台账' : '编辑台账');

  const topBar = (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        height: 56,
        padding: '0 24px',
        background: '#fff',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          minWidth: 0,
        }}
      >
        <Tooltip title="返回控制台">
          <Button
            type="text"
            size="small"
            aria-label="返回控制台"
            icon={<ArrowLeftOutlined />}
            onClick={() => history.push('/lowcode-engine/console')}
          />
        </Tooltip>
        <span
          style={{
            fontSize: 16,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
          title={pageTitle}
        >
          {pageTitle}
        </span>
      </div>
      <Tabs
        size="small"
        className="lc-workbench-tabs"
        activeKey={tab}
        onChange={(key) => gotoTab(key as WorkbenchTab)}
        items={TAB_LIST.map((item) => ({ key: item.key, label: item.tab }))}
        style={{ flex: 'none', height: '100%', marginBottom: 0 }}
        tabBarStyle={{ marginBottom: 0 }}
      />
      <div
        style={{
          flex: 1,
          display: 'flex',
          justifyContent: 'flex-end',
          minWidth: 0,
        }}
      >
        <Space size={12} style={{ flex: 'none' }}>
          <span
            role="status"
            aria-live="polite"
            style={{
              display: 'inline-flex',
              justifyContent: 'flex-end',
              minWidth: 104,
            }}
          >
            {savingDraft && !saving ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  color: 'rgba(0,0,0,0.65)',
                  whiteSpace: 'nowrap',
                }}
              >
                <LoadingOutlined spin />
                保存中…
              </span>
            ) : lastSavedAt ? (
              <Tooltip title={`最近保存：${lastSavedAt}`}>
                <Typography.Text
                  style={{
                    fontSize: 12,
                    color: 'rgba(0,0,0,0.65)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  最近保存{' '}
                  {lastSavedAt.length >= 19
                    ? lastSavedAt.slice(11, 19)
                    : lastSavedAt}
                </Typography.Text>
              </Tooltip>
            ) : null}
          </span>
          <Button
            key="save-draft"
            disabled={saving}
            icon={submitting === 'save' ? <LoadingOutlined spin /> : undefined}
            onClick={() => {
              void runSave();
            }}
          >
            {submitting === 'save' ? '保存中…' : '保存草稿'}
          </Button>
          <Button
            key="publish"
            type="primary"
            disabled={saving}
            icon={
              submitting === 'publish' ? <LoadingOutlined spin /> : undefined
            }
            onClick={() => {
              void handlePublish();
            }}
          >
            {submitting === 'publish' ? '发布中…' : '发布'}
          </Button>
        </Space>
      </div>
    </div>
  );

  return (
    <>
      <PageContainer
        pageHeaderRender={() => topBar}
        childrenContentStyle={{ padding: '16px 24px' }}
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
            <Alert
              type="info"
              showIcon
              title={NOT_READY_TEXT}
              action={
                // F-22：阻塞提示直接给出跳转，用户不必自己找页签。
                <Button
                  size="small"
                  onClick={() => {
                    gotoTab('menu');
                  }}
                >
                  去菜单配置
                </Button>
              }
            />
          )}
        </div>
        <div style={{ display: tab === 'list' ? undefined : 'none' }}>
          {tableReady ? (
            <ListConfigTab />
          ) : (
            <Alert
              type="info"
              showIcon
              title={NOT_READY_TEXT}
              action={
                <Button
                  size="small"
                  onClick={() => {
                    gotoTab('menu');
                  }}
                >
                  去菜单配置
                </Button>
              }
            />
          )}
        </div>
        {tab === 'workflow' ? (
          <div>
            {tableReady ? (
              <WorkflowTab />
            ) : (
              <Alert
                type="info"
                showIcon
                title={NOT_READY_TEXT}
                action={
                  <Button
                    size="small"
                    onClick={() => {
                      gotoTab('menu');
                    }}
                  >
                    去菜单配置
                  </Button>
                }
              />
            )}
          </div>
        ) : null}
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
        keyboard={false}
        mask={{ closable: false }}
        footer={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button
              key="discard"
              danger
              style={{ marginRight: 'auto' }}
              disabled={saving}
              onClick={finishLeave}
            >
              放弃本次未保存改动
            </Button>
            <Button
              key="continue"
              autoFocus
              disabled={saving}
              onClick={() => {
                pendingRef.current = null;
                setLeaveOpen(false);
                setLeaveError(undefined);
              }}
            >
              继续编辑
            </Button>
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
            </Button>
          </div>
        }
      >
        <div>配置尚未保存，离开前是否保存草稿？</div>
        {leaveError ? (
          <div style={{ color: '#ff4d4f', marginTop: 8 }} role="alert">
            {leaveError}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
