import { SearchOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import { Checkbox, Input, Modal, Space, Table, Tag } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type {
  BatchCandidate,
  BatchCandidateGroup,
  BatchCandidateState,
} from '../../engine/rules/batch';
import { batchConfigCandidates } from '../../engine/rules/batch';
import type { FormConfig, ID, ListConfig, Terminal } from '../../engine/types';

/** 置灰原因文案（PRD 3.4 原文；「未建列」自拟）。 */
const STATE_REASON: Record<
  Exclude<BatchCandidateState, 'available'>,
  string
> = {
  system: '系统写值',
  disabled: '已停用',
  unique: '唯一字段不支持批量',
  noColumn: '未建列',
  unsupported: '不支持批量',
};

interface BatchRow {
  key: string;
  name: ReactNode;
  web?: ReactNode;
  app?: ReactNode;
  children?: BatchRow[];
}

interface BatchFieldsModalProps {
  open: boolean;
  form: FormConfig;
  list: ListConfig;
  supportApp: boolean;
  onOk(whitelist: Record<Terminal, ID[]>): void;
  onCancel(): void;
}

function orderedIds(groups: BatchCandidateGroup[], selected: Set<ID>): ID[] {
  const ids: ID[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.ref.kind !== 'field') {
        continue;
      }
      if (selected.has(item.ref.fieldId) && !ids.includes(item.ref.fieldId)) {
        ids.push(item.ref.fieldId);
      }
    }
  }
  // 保留候选里已不存在的旧勾选，行为与发布时清理一致。
  for (const fieldId of selected) {
    if (!ids.includes(fieldId)) {
      ids.push(fieldId);
    }
  }
  return ids;
}

/**
 * 「表单批量操作」的字段配置弹窗（PRD 3.4、原型 rId142）：
 * 只有字段行有两个勾选框，置灰行显示原因；确定只改本地副本。
 */
export default function BatchFieldsModal({
  open,
  form,
  list,
  supportApp,
  onOk,
  onCancel,
}: BatchFieldsModalProps) {
  const [web, setWeb] = useState<Set<ID>>(new Set());
  const [app, setApp] = useState<Set<ID>>(new Set());
  const [search, setSearch] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());

  const candidates = useMemo(() => batchConfigCandidates(form), [form]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setWeb(new Set(list.batchWhitelist.web));
    setApp(new Set(list.batchWhitelist.app));
    setSearch('');
    setCollapsedKeys(new Set());
  }, [open]);

  const keyword = search.trim().toLowerCase();
  const visibleGroups = candidates
    .map((group) => ({
      ...group,
      items: keyword
        ? group.items.filter((item) =>
            item.name.toLowerCase().includes(keyword),
          )
        : group.items,
    }))
    .filter((group) => group.items.length > 0);

  const toggle = (terminal: Terminal, fieldId: ID, next: boolean) => {
    const setter = terminal === 'web' ? setWeb : setApp;
    setter((previous) => {
      const copy = new Set(previous);
      if (next) {
        copy.add(fieldId);
      } else {
        copy.delete(fieldId);
      }
      return copy;
    });
  };

  const renderCheckbox = (candidate: BatchCandidate, terminal: Terminal) => {
    if (candidate.ref.kind !== 'field') {
      return null;
    }
    const fieldId = candidate.ref.fieldId;
    const selected = (terminal === 'web' ? web : app).has(fieldId);
    const disabled =
      candidate.state !== 'available' || (terminal === 'app' && !supportApp);
    return (
      <Checkbox
        aria-label={`${candidate.name} ${terminal === 'web' ? 'Web' : 'APP'} 端批量操作`}
        checked={selected}
        disabled={disabled}
        onChange={(event) => toggle(terminal, fieldId, event.target.checked)}
      />
    );
  };

  const renderName = (candidate: BatchCandidate): ReactNode => {
    const reason =
      candidate.state === 'available'
        ? undefined
        : STATE_REASON[candidate.state];
    return (
      <Space size={4} wrap>
        <span>{candidate.name}</span>
        {reason ? <Tag>{reason}</Tag> : null}
      </Space>
    );
  };

  const fieldRows = (items: BatchCandidate[]): BatchRow[] =>
    items.map((candidate) => ({
      key:
        candidate.ref.kind === 'system'
          ? `sys:${candidate.ref.key}`
          : `f:${candidate.ref.fieldId}`,
      name: renderName(candidate),
      web: renderCheckbox(candidate, 'web'),
      app: renderCheckbox(candidate, 'app'),
    }));

  const systemGroup = visibleGroups.find(
    (group) => group.group === '系统默认字段',
  );
  const formGroups = visibleGroups.filter(
    (group) => group.group !== '系统默认字段',
  );

  const dataSource: BatchRow[] = [];
  if (systemGroup) {
    dataSource.push({
      key: 'group:system',
      name: <span style={{ fontWeight: 600 }}>系统默认字段</span>,
      children: fieldRows(systemGroup.items),
    });
  }
  if (formGroups.length > 0) {
    dataSource.push({
      key: 'group:form',
      name: <span style={{ fontWeight: 600 }}>表单字段</span>,
      children: formGroups.map((group) => ({
        key: `group:${group.group}`,
        name: <span style={{ fontWeight: 600 }}>{group.group}</span>,
        children: fieldRows(group.items),
      })),
    });
  }

  const expandableKeys: string[] = [];
  const collectKeys = (rows: BatchRow[]) => {
    for (const row of rows) {
      if (row.children && row.children.length > 0) {
        expandableKeys.push(row.key);
      }
      if (row.children) {
        collectKeys(row.children);
      }
    }
  };
  collectKeys(dataSource);
  const expandedRowKeys = keyword
    ? expandableKeys
    : expandableKeys.filter((key) => !collapsedKeys.has(key));

  const columns: TableColumnsType<BatchRow> = [
    { key: 'name', title: '字段名称', dataIndex: 'name' },
    {
      key: 'web',
      title: 'Web 端批量操作',
      dataIndex: 'web',
      width: 140,
      align: 'center',
    },
    {
      key: 'app',
      title: 'APP 端批量操作',
      dataIndex: 'app',
      width: 140,
      align: 'center',
    },
  ];

  const handleOk = () => {
    onOk({
      web: orderedIds(candidates, web),
      app: orderedIds(candidates, app),
    });
  };

  return (
    <Modal
      open={open}
      width={720}
      title="批量操作配置"
      okText="确定"
      cancelText="取消"
      onOk={handleOk}
      onCancel={onCancel}
      destroyOnHidden
    >
      <Input
        allowClear
        aria-label="搜索字段名称"
        prefix={<SearchOutlined />}
        placeholder="请输入字段名称"
        style={{ marginBottom: 12 }}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <Table<BatchRow>
        rowKey="key"
        size="small"
        pagination={false}
        columns={columns}
        dataSource={dataSource}
        scroll={{ y: 380 }}
        expandable={{
          expandedRowKeys,
          indentSize: 16,
          onExpand: (expanded, row) => {
            setCollapsedKeys((previous) => {
              const next = new Set(previous);
              if (expanded) {
                next.delete(row.key);
              } else {
                next.add(row.key);
              }
              return next;
            });
          },
        }}
        locale={{ emptyText: '暂无可选项' }}
      />
    </Modal>
  );
}
