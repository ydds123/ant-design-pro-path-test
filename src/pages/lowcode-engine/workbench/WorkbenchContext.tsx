import { App } from 'antd';
import React, {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { deepClone } from '../engine/clone';
import { ledgerService } from '../engine/service';
import type {
  SaveDraftResult,
  ServiceError,
  ValidationIssue,
} from '../engine/serviceContract';
import { nowStr } from '../engine/time';
import type {
  ConfigSnapshot,
  DateTimeStr,
  LedgerFunction,
} from '../engine/types';
import ConflictModal from './ConflictModal';
import { normalizeSnapshot } from './normalizeSnapshot';

export type WorkbenchMode = 'create' | 'edit';
/** 最近一批校验问题的来源：保存草稿还是发布，决定问题清单标题文案。 */
export type IssueSource = 'draft' | 'publish';
export type WorkbenchTab = 'menu' | 'form' | 'list' | 'workflow';

export interface WorkbenchContextValue {
  mode: WorkbenchMode;
  /** 新增模式首次保存成功前为 null */
  ledger: LedgerFunction | null;
  /** 正在编辑的整份配置（三个页签共用，未保存的改动都在这里） */
  snapshot: ConfigSnapshot;
  /** 最近一次成功保存或载入的配置，用于判断 dirty */
  savedSnapshot: ConfigSnapshot;
  /** 当前基于的草稿版本号，保存时作为 baseDraftRev */
  draftRev: number;
  /** snapshot 与 savedSnapshot 的 JSON 序列化不同即为 true */
  dirty: boolean;
  /** 最近一次成功保存草稿的时间；从未保存过为 null */
  lastSavedAt: DateTimeStr | null;
  /** 保存草稿进行中（含自动保存），用于显示加载态 */
  saving: boolean;
  /** ledger 不为 null 且 tableStatus === 'ready' */
  tableReady: boolean;
  /** 不可变地修改 snapshot：内部深拷贝后交给 mutator，再整体替换 */
  updateSnapshot(mutator: (draft: ConfigSnapshot) => void): void;
  /**
   * 保存草稿（2.3「抽屉或弹窗确定」「工作台保存草稿」共用）。
   * 成功返回结果并刷新 ledger / savedSnapshot / draftRev；失败按第 5 节处理并返回 null。
   * 页签内的局部「确定」也调用它（T04、T07 使用）。
   */
  saveDraft(options?: { silent?: boolean }): Promise<SaveDraftResult | null>;
  /**
   * 局部「确定」用：把 mutator 应用到当前草稿的副本上并保存。
   * 成功：snapshot 与 savedSnapshot 都更新为服务端返回的草稿，返回结果。
   * 失败：snapshot 保持不变（继续使用上次的配置），按 saveDraft 的同样规则处理
   *      VALIDATION / CONFLICT / TIMEOUT；FAILED 时若提供 failureMessage 则用它生成提示文案。返回 null。
   */
  saveWith(
    mutator: (draft: ConfigSnapshot) => void,
    options?: { failureMessage?: (reason: string) => string },
  ): Promise<SaveDraftResult | null>;
  /** 最近一次保存校验返回的问题，供各页签在对应字段处标红 */
  issues: ValidationIssue[];
  /** 最近一批问题是保存草稿还是发布产生的 */
  issueSource: IssueSource;
  /** 切换到指定页签（校验失败定位时用） */
  gotoTab(tab: WorkbenchTab): void;
  /** 发布校验失败时使用：设置 issues（各页签据此标红），并切到第一条问题所在页签 */
  reportIssues(issues: ValidationIssue[]): void;
  /** 保存或发布遇到草稿版本冲突：打开自定义冲突确认框 */
  reportConflict(message: string): void;
  /** 重新载入最新草稿或正式配置（保存冲突的「载入最新草稿」复用同一实现） */
  reloadLatest(): Promise<void>;
}

const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export function useWorkbench(): WorkbenchContextValue {
  const value = useContext(WorkbenchContext);
  if (!value) {
    throw new Error('useWorkbench 必须在 WorkbenchProvider 内使用');
  }
  return value;
}

export interface WorkbenchProviderProps {
  mode: WorkbenchMode;
  ledger: LedgerFunction | null;
  snapshot: ConfigSnapshot;
  draftRev: number;
  gotoTab(tab: WorkbenchTab): void;
  /** 新增模式首次保存成功：把页面切到编辑模式并更新地址栏 */
  onFirstSave(ledger: LedgerFunction): void;
  /** 编辑模式下台账被更新（保存成功、载入最新草稿） */
  onLedgerChange(ledger: LedgerFunction): void;
  /** 当前页签，供首次保存后把地址栏改成 ?mode=edit&ledgerId=…&tab=… */
  getCurrentTab(): WorkbenchTab;
  children: ReactNode;
}

/**
 * 三个页签共享的草稿状态。查看接口见 WorkbenchContextValue；
 * 状态与保存动作都收在这里，切换页签不会丢失输入。
 */
export function WorkbenchProvider(props: WorkbenchProviderProps) {
  const { message } = App.useApp();
  const [snapshot, setSnapshot] = useState<ConfigSnapshot>(() =>
    normalizeSnapshot(props.snapshot),
  );
  const [savedSnapshot, setSavedSnapshot] = useState<ConfigSnapshot>(() =>
    normalizeSnapshot(props.snapshot),
  );
  const [draftRev, setDraftRev] = useState(props.draftRev);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [issueSource, setIssueSource] = useState<IssueSource>('draft');
  const [lastSavedAt, setLastSavedAt] = useState<DateTimeStr | null>(
    props.ledger?.draftSavedAt ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<{ message: string } | null>(null);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const ledgerRef = useRef<LedgerFunction | null>(props.ledger);
  ledgerRef.current = props.ledger;
  const draftRevRef = useRef(draftRev);
  draftRevRef.current = draftRev;
  const savingRef = useRef(false);
  const saveTokenRef = useRef(0);
  /** 每次本地编辑递增，用于判断保存返回时是否已有更新的编辑（自动保存竞态修复）。 */
  const editSeqRef = useRef(0);

  const latest = useRef({
    gotoTab: props.gotoTab,
    onFirstSave: props.onFirstSave,
    onLedgerChange: props.onLedgerChange,
    getCurrentTab: props.getCurrentTab,
  });
  latest.current = {
    gotoTab: props.gotoTab,
    onFirstSave: props.onFirstSave,
    onLedgerChange: props.onLedgerChange,
    getCurrentTab: props.getCurrentTab,
  };

  const updateSnapshot = useCallback(
    (mutator: (draft: ConfigSnapshot) => void) => {
      editSeqRef.current += 1;
      setSnapshot((previous) => {
        const draft = deepClone(previous);
        mutator(draft);
        return draft;
      });
    },
    [],
  );

  const applySavedResult = useCallback(
    (
      result: SaveDraftResult,
      silent = false,
      options?: {
        /** 发起这次保存时的本地编辑序号；与当前不同说明返回早于当前编辑 */
        editSeqAtRequest?: number;
        /** 发起保存时提交的快照，服务端未返回草稿时兜底 */
        target?: ConfigSnapshot;
      },
    ): SaveDraftResult => {
      const saved = normalizeSnapshot(
        result.ledger.draft ?? options?.target ?? snapshotRef.current,
      );
      const stale =
        options?.editSeqAtRequest !== undefined &&
        options.editSeqAtRequest !== editSeqRef.current;
      // 返回早于当前编辑时不回写表单，只更新已保存基线，让 dirty 保持为真并继续自动保存。
      if (!stale) {
        setSnapshot(saved);
      }
      setSavedSnapshot(deepClone(saved));
      setDraftRev(result.ledger.draftRev);
      setIssues([]);
      setLastSavedAt(result.ledger.draftSavedAt ?? nowStr());
      if (!silent) {
        if (result.tableCreated === 'failed') {
          message.warning('草稿已保存，台账表创建失败，请重试建表。');
        } else {
          message.success('草稿已保存');
        }
      }
      const wasCreate = ledgerRef.current === null;
      ledgerRef.current = result.ledger;
      draftRevRef.current = result.ledger.draftRev;
      if (wasCreate) {
        latest.current.onFirstSave(result.ledger);
      } else {
        latest.current.onLedgerChange(result.ledger);
      }
      return result;
    },
    [message],
  );

  const loadLatest = useCallback(async () => {
    const ledger = ledgerRef.current;
    if (!ledger) {
      return;
    }
    try {
      const data = await ledgerService.openWorkbench({
        mode: 'edit',
        ledgerId: ledger.id,
      });
      const nextSnapshot = normalizeSnapshot(data.snapshot);
      setSnapshot(nextSnapshot);
      setSavedSnapshot(deepClone(nextSnapshot));
      setDraftRev(data.draftRev);
      setIssues([]);
      if (data.ledger) {
        ledgerRef.current = data.ledger;
        setLastSavedAt(data.ledger.draftSavedAt ?? null);
        latest.current.onLedgerChange(data.ledger);
      }
    } catch (error) {
      message.error((error as ServiceError).message);
    }
  }, [message]);

  const verifyTimeoutSave = useCallback(
    async (
      ledgerId: string,
      baseDraftRev: number,
      editSeqAtRequest: number,
      target: ConfigSnapshot,
    ): Promise<SaveDraftResult | null> => {
      try {
        const data = await ledgerService.openWorkbench({
          mode: 'edit',
          ledgerId,
        });
        if (data.draftRev === baseDraftRev + 1 && data.ledger) {
          const previous = ledgerRef.current;
          const tableCreated: SaveDraftResult['tableCreated'] =
            data.ledger.tableStatus === 'ready' &&
            previous?.tableStatus !== 'ready'
              ? 'created'
              : data.ledger.tableStatus === 'failed'
                ? 'failed'
                : 'none';
          return applySavedResult(
            {
              ledger: data.ledger,
              tableCreated,
              warnings: [],
            },
            false,
            { editSeqAtRequest, target },
          );
        }
      } catch {
        // 结果仍不明：按下面统一提示重新保存
      }
      message.warning('保存结果未明，请重新保存');
      return null;
    },
    [applySavedResult, message],
  );

  const handleSaveError = useCallback(
    async (
      error: ServiceError,
      ledgerId: string | null,
      baseDraftRev: number,
      editSeqAtRequest: number,
      target: ConfigSnapshot,
      failureMessage?: (reason: string) => string,
    ): Promise<SaveDraftResult | null> => {
      switch (error.code) {
        case 'VALIDATION': {
          setIssueSource('draft');
          setIssues(error.issues);
          const first = error.issues[0];
          if (first?.tab) {
            latest.current.gotoTab(first.tab);
          }
          return null;
        }
        case 'CONFLICT': {
          setConflict({ message: error.message });
          return null;
        }
        case 'FAILED': {
          message.error(
            failureMessage
              ? failureMessage(error.message)
              : `草稿保存失败：${error.message}。请修正后重新保存`,
          );
          return null;
        }
        case 'TIMEOUT': {
          if (ledgerId) {
            return verifyTimeoutSave(
              ledgerId,
              baseDraftRev,
              editSeqAtRequest,
              target,
            );
          }
          message.warning(
            '保存结果未明，请回到控制台确认是否已生成草稿后再操作',
          );
          return null;
        }
        default: {
          message.error(error.message);
          return null;
        }
      }
    },
    [message, verifyTimeoutSave],
  );

  /** saveDraft 与 saveWith 共用的保存流程：同一套防重复提交与错误处理。 */
  const runSave = useCallback(
    async (
      target: ConfigSnapshot,
      options?: {
        failureMessage?: (reason: string) => string;
        silent?: boolean;
      },
    ): Promise<SaveDraftResult | null> => {
      if (savingRef.current) {
        return null;
      }
      savingRef.current = true;
      const token = ++saveTokenRef.current;
      const startedAt = Date.now();
      const editSeqAtRequest = editSeqRef.current;
      setSaving(true);
      const ledgerId = ledgerRef.current?.id ?? null;
      const baseDraftRev = draftRevRef.current;
      try {
        try {
          const result = await ledgerService.saveDraft({
            ledgerId,
            snapshot: target,
            baseDraftRev,
          });
          // 只应用最后一次请求的返回；且返回早于当前编辑时不回写表单。
          if (token !== saveTokenRef.current) {
            return null;
          }
          return applySavedResult(result, options?.silent, {
            editSeqAtRequest,
            target,
          });
        } catch (error) {
          return await handleSaveError(
            error as ServiceError,
            ledgerId,
            baseDraftRev,
            editSeqAtRequest,
            target,
            options?.failureMessage,
          );
        }
      } finally {
        savingRef.current = false;
        // 保存很快时也让加载态至少显示 600ms，避免闪一下就消失。
        const remain = Math.max(0, 600 - (Date.now() - startedAt));
        if (remain > 0) {
          window.setTimeout(() => {
            if (saveTokenRef.current === token) {
              setSaving(false);
            }
          }, remain);
        } else {
          setSaving(false);
        }
      }
    },
    [applySavedResult, handleSaveError],
  );

  const saveDraft = useCallback(
    (options?: { silent?: boolean }) => runSave(snapshotRef.current, options),
    [runSave],
  );

  const saveWith = useCallback(
    (
      mutator: (draft: ConfigSnapshot) => void,
      options?: { failureMessage?: (reason: string) => string },
    ) => {
      const draft = deepClone(snapshotRef.current);
      mutator(draft);
      return runSave(draft, options);
    },
    [runSave],
  );

  const dirty = useMemo(
    () => JSON.stringify(snapshot) !== JSON.stringify(savedSnapshot),
    [snapshot, savedSnapshot],
  );

  const reportIssues = useCallback((next: ValidationIssue[]) => {
    setIssueSource('publish');
    setIssues(next);
    const first = next.find((issue) => issue.tab);
    if (first?.tab) {
      latest.current.gotoTab(first.tab);
    }
  }, []);

  const reportConflict = useCallback((message: string) => {
    setConflict({ message });
  }, []);

  const value: WorkbenchContextValue = {
    mode: props.mode,
    ledger: props.ledger,
    snapshot,
    savedSnapshot,
    draftRev,
    dirty,
    lastSavedAt,
    saving,
    tableReady: props.ledger !== null && props.ledger.tableStatus === 'ready',
    updateSnapshot,
    saveDraft,
    saveWith,
    issues,
    issueSource,
    gotoTab: props.gotoTab,
    reportIssues,
    reportConflict,
    reloadLatest: loadLatest,
  };

  return (
    <WorkbenchContext.Provider value={value}>
      {props.children}
      <ConflictModal
        open={conflict !== null}
        message={conflict?.message ?? ''}
        onContinue={() => setConflict(null)}
        onLoadLatest={async () => {
          setConflict(null);
          await loadLatest();
        }}
      />
    </WorkbenchContext.Provider>
  );
}
