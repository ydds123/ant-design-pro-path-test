import { PageContainer } from '@ant-design/pro-components';
import { useParams } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Result,
  Space,
  Spin,
  Table,
  type TableColumnsType,
  Tag,
  Tooltip,
} from 'antd';
import { type Key, type ReactNode, useEffect, useMemo, useState } from 'react';
import type { DisplayCtx } from '../engine/rules/fieldDisplay';
import {
  formatFieldValue,
  formatSystemValue,
} from '../engine/rules/fieldDisplay';
import { fieldName, refKey } from '../engine/rules/listColumns';
import { dedupeColumns } from '../engine/rules/uniqueness';
import { ledgerService } from '../engine/service';
import type { DuplicateGroup } from '../engine/serviceContract';
import { ServiceError } from '../engine/serviceContract';
import { useDemoState } from '../engine/store';
import type { ID, LedgerRecord, PublishedVersion } from '../engine/types';
import { DASH } from '../shared/format';
import { useServiceRequest } from '../shared/useServiceRequest';

const TITLE = '处理重复数据';
const FORBIDDEN_MESSAGE = '当前无权清理所选记录，请刷新并核对授权';
const OUT_OF_SCOPE_MESSAGE =
  '存在您权限范围外的重复记录，请联系拥有全部数据权限的台账配置人员处理。';
const EMPTY_MESSAGE = '当前没有可处理的重复记录';
const LOAD_FAILED = '重复清单加载失败，请重新查询';
const STILL_DUPLICATED = '仍有重复记录，请继续清理或稍后处理';
const CLEANED = '重复记录已清理完毕';

/** 文本超过 20 字显示前 20 字加「…」，悬浮显示全文（与 Web 正式列表一致）。 */
function LongText({ text }: { text: string }) {
  const chars = Array.from(text);
  if (chars.length <= 20) {
    return <>{text === DASH ? DASH : text}</>;
  }
  return (
    <Tooltip title={text}>
      {/* 与 Web 正式列表一致：截断文本用可聚焦的纯文本按钮，键盘可读全文。 */}
      <button
        type="button"
        style={{
          border: 'none',
          background: 'none',
          padding: 0,
          font: 'inherit',
          color: 'inherit',
          cursor: 'help',
        }}
      >
        {`${chars.slice(0, 20).join('')}…`}
      </button>
    </Tooltip>
  );
}

/** 处理重复数据的状态与动作：页面与浮窗共用（PRD 5.3，原型 rId208）。 */
function useDedupeState(ledgerId: string, fieldId: string) {
  const { message, modal } = App.useApp();
  // 演示身份切换后，清理权限与重复清单都要按新身份重新读取。
  const currentUserId = useDemoState((state) => state.demo.currentUserId);

  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<ID[]>([]);
  const [deleting, setDeleting] = useState(false);

  const userReq = useServiceRequest(
    () => ledgerService.getCurrentUser(),
    [currentUserId],
  );
  const historyReq = useServiceRequest(
    () => ledgerService.listPublishHistory(ledgerId),
    [ledgerId, currentUserId],
  );
  const usersReq = useServiceRequest(() => ledgerService.listUsers(), []);
  const deptsReq = useServiceRequest(() => ledgerService.listDepts(), []);

  const canDedupe =
    userReq.data?.roles.some((role) => role.consolePerms.dedupe) ?? false;

  const groupsReq = useServiceRequest(
    () =>
      canDedupe
        ? ledgerService.listDuplicateGroups(ledgerId, fieldId, keyword)
        : Promise.resolve<DuplicateGroup[]>([]),
    [canDedupe, ledgerId, fieldId, keyword],
  );

  const latestVersion = useMemo(() => {
    let latest: PublishedVersion | undefined;
    for (const version of historyReq.data ?? []) {
      if (!latest || version.version > latest.version) {
        latest = version;
      }
    }
    return latest;
  }, [historyReq.data]);

  const snapshot = latestVersion?.snapshot;
  const ledgerName = snapshot?.menu.name ?? DASH;
  const dedupeFieldName = snapshot?.form.fields[fieldId]?.name ?? DASH;
  const groups = useMemo(
    () => (groupsReq.data ?? []).filter((group) => group.records.length >= 2),
    [groupsReq.data],
  );
  const totalDuplicateRecords = groups.reduce(
    (sum, group) => sum + group.records.length,
    0,
  );
  const hasOutOfScope = (groupsReq.data ?? []).some(
    (group) => group.hasOutOfScope,
  );

  // 重新检查后，勾选只保留仍在清单里的记录。
  useEffect(() => {
    if (!groupsReq.data) {
      return;
    }
    const alive = new Set(
      groupsReq.data.flatMap((group) =>
        group.records.map((record) => record.id),
      ),
    );
    setSelected((previous) => previous.filter((id) => alive.has(id)));
  }, [groupsReq.data]);

  const displayCtx: DisplayCtx = useMemo(
    () => ({
      users: usersReq.data ?? [],
      depts: deptsReq.data ?? [],
      currentVersion: latestVersion?.version ?? 0,
    }),
    [usersReq.data, deptsReq.data, latestVersion],
  );

  const columns: TableColumnsType<LedgerRecord> = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return dedupeColumns(snapshot, fieldId).map((column) => {
      const key = refKey(column.ref);
      const title = fieldName(column.ref, snapshot.form);
      if (column.ref.kind === 'system') {
        const systemKey = column.ref.key;
        return {
          key,
          title,
          width: column.width,
          render: (_value: unknown, record: LedgerRecord) => {
            const text = formatSystemValue(systemKey, record, displayCtx);
            if (systemKey === 'version') {
              if (
                record.sys.version === null ||
                record.sys.version === undefined
              ) {
                return text;
              }
              return (
                <Tag
                  color={
                    record.sys.version === displayCtx.currentVersion
                      ? 'blue'
                      : undefined
                  }
                >
                  {text}
                </Tag>
              );
            }
            return <LongText text={text} />;
          },
        };
      }
      const field = snapshot.form.fields[column.ref.fieldId];
      return {
        key,
        title,
        width: column.width,
        render: (_value: unknown, record: LedgerRecord): ReactNode => {
          if (!field) {
            return DASH;
          }
          return (
            <LongText
              text={formatFieldValue(
                field,
                record.values[field.id],
                displayCtx,
              )}
            />
          );
        },
      };
    });
  }, [snapshot, fieldId, displayCtx]);

  const applyKeyword = () => {
    const next = keywordInput.trim();
    // 关键词没变时也要重新检查（PRD 5.3：检查或检索即刷新）。
    if (next === keyword) {
      groupsReq.reload();
      return;
    }
    setKeyword(next);
  };

  const resetKeyword = () => {
    setKeywordInput('');
    if (keyword === '') {
      groupsReq.reload();
      return;
    }
    setKeyword('');
  };

  const toggleGroup = (group: DuplicateGroup, keys: Key[]) => {
    const ids = keys.map((key) => String(key));
    const groupIds = new Set(group.records.map((record) => record.id));
    setSelected((previous) => [
      ...previous.filter((id) => !groupIds.has(id)),
      ...ids,
    ]);
  };

  const handlePurge = () => {
    modal.confirm({
      title: '永久删除',
      content: `确定永久删除已选的 ${selected.length} 条重复主记录？明细将一并删除，不可恢复。`,
      okText: '永久删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        setDeleting(true);
        try {
          await ledgerService.purgeDuplicateRecords(ledgerId, selected);
          setSelected([]);
          const next = await ledgerService.listDuplicateGroups(
            ledgerId,
            fieldId,
            keyword,
          );
          groupsReq.reload();
          if (next.some((group) => group.records.length >= 2)) {
            message.warning(STILL_DUPLICATED);
          } else {
            message.success(CLEANED);
          }
        } catch (failure) {
          if (failure instanceof ServiceError && failure.code !== 'FAILED') {
            message.error(failure.message);
          } else {
            const reason =
              failure instanceof Error && failure.message
                ? failure.message
                : '未知原因';
            message.error(`删除失败：${reason}。请核对后重试`);
          }
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  return {
    canDedupe,
    columns,
    dedupeFieldName,
    deleting,
    displayCtx,
    groups,
    groupsReq,
    handlePurge,
    hasOutOfScope,
    historyReq,
    keyword,
    keywordInput,
    ledgerName,
    resetKeyword,
    selected,
    setKeywordInput,
    toggleGroup,
    totalDuplicateRecords,
    userReq,
    applyKeyword,
  };
}

type DedupeState = ReturnType<typeof useDedupeState>;

function DedupeBody({ state }: { state: DedupeState }) {
  const {
    applyKeyword,
    canDedupe,
    columns,
    deleting,
    groups,
    groupsReq,
    hasOutOfScope,
    historyReq,
    keywordInput,
    resetKeyword,
    selected,
    setKeywordInput,
    toggleGroup,
    totalDuplicateRecords,
    userReq,
  } = state;

  if (userReq.error) {
    return (
      <Result
        status="error"
        title={userReq.error.message}
        extra={<Button onClick={() => userReq.reload()}>重新加载</Button>}
      />
    );
  }
  if (userReq.loading) {
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <Spin />
      </div>
    );
  }
  if (!canDedupe) {
    return <Result status="403" title={FORBIDDEN_MESSAGE} />;
  }
  if (historyReq.loading) {
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <Spin />
      </div>
    );
  }
  if (historyReq.error) {
    return (
      <Result
        status="error"
        title={historyReq.error.message}
        extra={<Button onClick={() => historyReq.reload()}>重新加载</Button>}
      />
    );
  }

  const totalWidth = columns.reduce(
    (sum, column) =>
      sum + (typeof column.width === 'number' ? column.width : 160),
    0,
  );

  return (
    <>
      <Card size="small" style={{ marginBottom: 12 }}>
        <form
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
          onSubmit={(event) => {
            event.preventDefault();
            applyKeyword();
          }}
        >
          <Input
            style={{ width: 280 }}
            aria-label="重复值关键词"
            placeholder="请输入关键词"
            value={keywordInput}
            disabled={deleting}
            onChange={(event) => setKeywordInput(event.target.value)}
          />
          <Button
            type="primary"
            htmlType="submit"
            loading={groupsReq.loading}
            disabled={deleting}
          >
            检查
          </Button>
          <Button htmlType="button" onClick={resetKeyword} disabled={deleting}>
            重置
          </Button>
        </form>
      </Card>

      {groupsReq.error ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title={LOAD_FAILED}
          description={groupsReq.error.message}
          action={
            <Button size="small" onClick={() => groupsReq.reload()}>
              重新查询
            </Button>
          }
        />
      ) : null}

      {hasOutOfScope ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title={OUT_OF_SCOPE_MESSAGE}
        />
      ) : null}

      {!groupsReq.loading && !groupsReq.error && groups.length > 0 ? (
        <div
          style={{
            marginBottom: 12,
            color: 'rgba(0,0,0,0.65)',
            fontSize: 13,
          }}
        >
          检测到{' '}
          <span style={{ color: '#1677ff', fontWeight: 600 }}>
            {groups.length}
          </span>{' '}
          组重复数据，涉及{' '}
          <span style={{ color: '#1677ff', fontWeight: 600 }}>
            {totalDuplicateRecords}
          </span>{' '}
          条记录。
        </div>
      ) : null}

      <Spin spinning={groupsReq.loading}>
        {/* 三态互斥：失败时只留失败态，不再显示空态（R2-C D-01）。 */}
        {groupsReq.error ? null : groups.length === 0 ? (
          <Card size="small">
            <Empty description={EMPTY_MESSAGE} />
          </Card>
        ) : (
          groups.map((group) => (
            <Card
              key={`${group.value}-${group.records[0]?.id ?? ''}`}
              size="small"
              style={{ marginBottom: 12 }}
              title={`重复值：${group.value}　共 ${group.records.length} 条`}
            >
              <Table<LedgerRecord>
                rowKey="id"
                size="small"
                columns={columns}
                dataSource={group.records}
                pagination={false}
                scroll={{ x: Math.max(totalWidth, 640) }}
                rowSelection={{
                  selectedRowKeys: group.records
                    .filter((record) => selected.includes(record.id))
                    .map((record) => record.id),
                  onChange: (keys) => toggleGroup(group, keys),
                  getCheckboxProps: () => ({ disabled: deleting }),
                }}
              />
            </Card>
          ))
        )}
      </Spin>
    </>
  );
}

/** 处理重复数据浮窗（PRD 5.3 原型 rId208）：从字段属性面板打开。 */
export function DedupeModal({
  ledgerId,
  fieldId,
  onCancel,
}: {
  ledgerId: ID;
  fieldId: ID;
  onCancel: () => void;
}) {
  const state = useDedupeState(ledgerId, fieldId);
  return (
    <Modal
      open
      centered
      width={1300}
      title={TITLE}
      destroyOnHidden
      onCancel={() => {
        if (!state.deleting) {
          onCancel();
        }
      }}
      styles={{ body: { maxHeight: '68vh', overflowY: 'auto', paddingTop: 8 } }}
      footer={
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ color: '#595959' }}>
            {`已选 ${state.selected.length} 条`}
          </span>
          <Space>
            <Button disabled={state.deleting} onClick={onCancel}>
              取消
            </Button>
            <Button
              danger
              type="primary"
              disabled={state.selected.length === 0 || state.deleting}
              onClick={state.handlePurge}
            >
              {state.deleting ? '处理中…' : '永久删除'}
            </Button>
          </Space>
        </div>
      }
    >
      <div style={{ marginBottom: 8, color: '#595959', fontSize: 13 }}>
        {`${state.ledgerName} · ${state.dedupeFieldName}`}
      </div>
      <DedupeBody state={state} />
    </Modal>
  );
}

/** 重复清理页（PRD 5.3，原型 rId208）：保留直达路由，字段属性面板默认用浮窗打开。 */
export default function DedupePage() {
  const { ledgerId = '', fieldId = '' } = useParams<{
    ledgerId: string;
    fieldId: string;
  }>();
  const state = useDedupeState(ledgerId, fieldId);
  const ready =
    !state.userReq.loading &&
    !state.userReq.error &&
    state.canDedupe &&
    !state.historyReq.loading &&
    !state.historyReq.error;

  return (
    <PageContainer
      title={TITLE}
      subTitle={`${state.ledgerName} · ${state.dedupeFieldName}`}
    >
      <DedupeBody state={state} />
      {ready ? (
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 2,
            marginTop: 8,
            padding: '12px 0',
            background: '#fff',
            borderTop: '1px solid #f0f0f0',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <span>{`已选 ${state.selected.length} 条`}</span>
          <Button
            danger
            type="primary"
            disabled={state.selected.length === 0 || state.deleting}
            onClick={state.handlePurge}
          >
            {state.deleting ? '处理中…' : '永久删除'}
          </Button>
        </div>
      ) : null}
    </PageContainer>
  );
}
