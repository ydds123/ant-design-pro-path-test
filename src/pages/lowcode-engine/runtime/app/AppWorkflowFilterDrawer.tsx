import { CloseOutlined } from '@ant-design/icons';
import { Alert, Button, Drawer, Input, Select, theme } from 'antd';
import { useEffect, useState } from 'react';
import type { ResolvedCategory } from '../../engine/rules/category';
import { ledgerService } from '../../engine/service';
import type { FilterValue } from '../../engine/serviceContract';
import type { FormConfig, ID } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import {
  type AppFilterEntry,
  AppLedgerFilterSection,
  validateAppFilters,
} from './AppFilterDrawer';
import {
  type AppWorkflowFilters,
  EMPTY_APP_WORKFLOW_FILTERS,
} from './appWorkflow';
import { getPhoneContainer } from './phoneContainer';
import { ICON_BUTTON_STYLE, TEXT_BUTTON_STYLE } from './touchTargets';

export interface AppWorkflowFilterDrawerLedgerValue {
  category: string;
  filters: Record<string, FilterValue>;
}

export interface AppWorkflowFilterDrawerLedger {
  form: FormConfig;
  entries: AppFilterEntry[];
  resolved: ResolvedCategory | null;
  value: AppWorkflowFilterDrawerLedgerValue;
  onApply(next: AppWorkflowFilterDrawerLedgerValue): void;
}

export interface AppWorkflowFilterDrawerProps {
  open: boolean;
  value: AppWorkflowFilters;
  onApply(next: AppWorkflowFilters): void;
  onClose(): void;
  /** 台账内审批列表：传入后查询候选按该台账过滤 */
  ledgerId?: ID;
  /** 台账内审批列表：同时展示台账筛选项与分类树（复用 AppFilterDrawer 的字段渲染） */
  ledger?: AppWorkflowFilterDrawerLedger;
  /** 台账筛选项里已有 sys:taskNodeName 时隐藏流程筛选的「当前节点」 */
  hideNode?: boolean;
  /** 台账筛选项里已有 sys:status 时隐藏流程筛选的「流程状态」 */
  hideStatus?: boolean;
}

/**
 * APP 任务列表「筛选」抽屉（Q05 第 1 节）：
 * 筛选项同 Web 流程审批查询区：单据名称/编号、发起人、当前节点、流程状态（多选）；
 * 台账内审批列表额外在同一抽屉里展示台账筛选项与分类树；
 * 底部「重置 / 取消 / 确定」，只有点「确定」才应用本次选择。
 */
export default function AppWorkflowFilterDrawer({
  open,
  value,
  onApply,
  onClose,
  ledgerId,
  ledger,
  hideNode = false,
  hideStatus = false,
}: AppWorkflowFilterDrawerProps) {
  const { token } = theme.useToken();
  const filtersReq = useServiceRequest(
    () =>
      open
        ? ledgerId
          ? ledgerService.listWorkflowDocFilters('app', ledgerId)
          : ledgerService.listWorkflowDocFilters('app')
        : Promise.resolve(null),
    [open, ledgerId],
  );
  const [keyword, setKeyword] = useState(value.keyword);
  const [initiatorId, setInitiatorId] = useState<ID | undefined>(
    value.initiatorId,
  );
  const [nodeName, setNodeName] = useState<string | undefined>(value.nodeName);
  const [statusOptionIds, setStatusOptionIds] = useState<ID[]>(
    value.statusOptionIds,
  );
  const [draftCategory, setDraftCategory] = useState(
    ledger?.value.category ?? 'all',
  );
  const [draftLedgerFilters, setDraftLedgerFilters] = useState<
    Record<string, FilterValue>
  >(ledger?.value.filters ?? {});
  const [ledgerErrors, setLedgerErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      return;
    }
    setKeyword(value.keyword);
    setInitiatorId(value.initiatorId);
    setNodeName(value.nodeName);
    setStatusOptionIds([...value.statusOptionIds]);
    setDraftCategory(ledger?.value.category ?? 'all');
    setDraftLedgerFilters({ ...(ledger?.value.filters ?? {}) });
    setLedgerErrors({});
  }, [open]);

  const handleReset = () => {
    setKeyword(EMPTY_APP_WORKFLOW_FILTERS.keyword);
    setInitiatorId(undefined);
    setNodeName(undefined);
    setStatusOptionIds([]);
    setDraftLedgerFilters({});
    setLedgerErrors({});
  };

  const handleApply = () => {
    if (ledger) {
      const nextErrors = validateAppFilters(ledger.entries, draftLedgerFilters);
      setLedgerErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) {
        return;
      }
      ledger.onApply({
        category: draftCategory,
        filters: { ...draftLedgerFilters },
      });
    }
    onApply({
      keyword,
      initiatorId,
      nodeName,
      statusOptionIds: [...statusOptionIds],
    });
  };

  return (
    <Drawer
      open={open}
      placement="bottom"
      size="82%"
      title="筛选"
      onClose={onClose}
      closable={false}
      extra={
        <Button
          type="text"
          aria-label="关闭筛选"
          icon={<CloseOutlined />}
          style={ICON_BUTTON_STYLE}
          onClick={onClose}
        />
      }
      getContainer={getPhoneContainer}
      rootStyle={{ position: 'absolute', inset: 0 }}
      footer={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button style={TEXT_BUTTON_STYLE} onClick={handleReset}>
            重置
          </Button>
          <span style={{ flex: 1 }} />
          <Button style={TEXT_BUTTON_STYLE} onClick={onClose}>
            取消
          </Button>
          <Button
            type="primary"
            style={TEXT_BUTTON_STYLE}
            onClick={handleApply}
          >
            确定
          </Button>
        </div>
      }
    >
      {filtersReq.error ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title="筛选项加载失败，候选可能不完整"
          action={
            <Button size="small" onClick={filtersReq.reload}>
              重新加载
            </Button>
          }
        />
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {ledger ? (
          <AppLedgerFilterSection
            form={ledger.form}
            entries={ledger.entries}
            resolved={ledger.resolved}
            category={draftCategory}
            filters={draftLedgerFilters}
            errors={ledgerErrors}
            onCategoryChange={setDraftCategory}
            onFilterChange={(key, next) => {
              setDraftLedgerFilters((previous) => {
                const copy = { ...previous };
                if (next === undefined) {
                  delete copy[key];
                } else {
                  copy[key] = next;
                }
                return copy;
              });
              setLedgerErrors((previous) => {
                if (!previous[key]) {
                  return previous;
                }
                const copy = { ...previous };
                delete copy[key];
                return copy;
              });
            }}
          />
        ) : null}
        {ledgerId ? null : (
          <div>
            <label
              htmlFor="app-wf-keyword"
              style={{
                display: 'block',
                marginBottom: 4,
                fontSize: 13,
                color: token.colorTextSecondary,
              }}
            >
              单据名称/编号
            </label>
            <Input
              id="app-wf-keyword"
              allowClear
              placeholder="请输入单据名称、编号"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
        )}
        <div>
          <label
            htmlFor="app-wf-initiator"
            style={{
              display: 'block',
              marginBottom: 4,
              fontSize: 13,
              color: token.colorTextSecondary,
            }}
          >
            发起人
          </label>
          <Select<ID>
            id="app-wf-initiator"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            style={{ width: '100%' }}
            placeholder={
              filtersReq.loading ? '正在加载筛选项…' : '请选择发起人'
            }
            loading={filtersReq.loading}
            options={(filtersReq.data?.initiators ?? []).map((item) => ({
              value: item.id,
              label: item.name,
            }))}
            value={initiatorId}
            onChange={(next) => setInitiatorId(next)}
          />
        </div>
        {hideNode ? null : (
          <div>
            <label
              htmlFor="app-wf-node"
              style={{
                display: 'block',
                marginBottom: 4,
                fontSize: 13,
                color: token.colorTextSecondary,
              }}
            >
              当前节点
            </label>
            <Select<string>
              id="app-wf-node"
              allowClear
              style={{ width: '100%' }}
              placeholder={
                filtersReq.loading ? '正在加载筛选项…' : '请选择当前节点'
              }
              loading={filtersReq.loading}
              options={(filtersReq.data?.nodeNames ?? []).map((name) => ({
                value: name,
                label: name,
              }))}
              value={nodeName}
              onChange={(next) => setNodeName(next)}
            />
          </div>
        )}
        {hideStatus ? null : (
          <div>
            <label
              htmlFor="app-wf-status"
              style={{
                display: 'block',
                marginBottom: 4,
                fontSize: 13,
                color: token.colorTextSecondary,
              }}
            >
              流程状态
            </label>
            <Select<ID[]>
              id="app-wf-status"
              mode="multiple"
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              style={{ width: '100%' }}
              placeholder={
                filtersReq.loading ? '正在加载筛选项…' : '请选择流程状态'
              }
              loading={filtersReq.loading}
              options={(filtersReq.data?.statuses ?? []).map((item) => ({
                value: item.optionId,
                label: item.label,
              }))}
              value={statusOptionIds}
              onChange={(next) => setStatusOptionIds(next)}
            />
          </div>
        )}
      </div>
    </Drawer>
  );
}
