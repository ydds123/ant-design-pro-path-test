import { SearchOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import { Checkbox, Input, Modal, Space, Table, Tag, theme } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { ColumnCandidate } from '../../engine/rules/listColumns';
import { filterCandidates, refKey } from '../../engine/rules/listColumns';
import type { FieldRef, FormConfig } from '../../engine/types';

interface CandidateGroup {
  key: string;
  name: string;
  fields: ColumnCandidate[];
}

interface CandidateRow {
  key: string;
  name: ReactNode;
  typeLabel: string;
  children?: CandidateRow[];
}

interface FilterCandidatesModalProps {
  open: boolean;
  form: FormConfig;
  selected: FieldRef[];
  onOk(selected: FieldRef[]): void;
  onCancel(): void;
}

/** 新增筛选项弹窗（契约 v2.5）：候选为所有可筛选类型的字段与系统字段，不要求是列。 */
export default function FilterCandidatesModal({
  open,
  form,
  selected,
  onOk,
  onCancel,
}: FilterCandidatesModalProps) {
  const { token } = theme.useToken();
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());

  const candidates = useMemo(() => filterCandidates(form), [form]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setSelectedKeys(new Set());
    setSearch('');
    setCollapsedKeys(new Set());
  }, [open]);

  const existingKeys = useMemo(
    () => new Set(selected.map((ref) => refKey(ref))),
    [selected],
  );

  const groups = useMemo(() => {
    const result: CandidateGroup[] = [];
    for (const candidate of candidates) {
      const key =
        candidate.group.kind === 'system'
          ? 'group:system'
          : `group:${candidate.group.groupId}`;
      const name =
        candidate.group.kind === 'system'
          ? '系统默认字段'
          : candidate.group.groupName;
      let group = result.find((item) => item.key === key);
      if (!group) {
        group = { key, name, fields: [] };
        result.push(group);
      }
      group.fields.push(candidate);
    }
    return result;
  }, [candidates]);

  const keyword = search.trim().toLowerCase();
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      fields: keyword
        ? group.fields.filter((candidate) =>
            candidate.name.toLowerCase().includes(keyword),
          )
        : group.fields,
    }))
    .filter((group) => group.fields.length > 0);

  const toggle = (candidate: ColumnCandidate, next: boolean) => {
    const key = refKey(candidate.ref);
    if (!next) {
      setSelectedKeys((previous) => {
        const copy = new Set(previous);
        copy.delete(key);
        return copy;
      });
      return;
    }
    setSelectedKeys((previous) => new Set(previous).add(key));
  };

  const renderName = (candidate: ColumnCandidate): ReactNode => {
    const key = refKey(candidate.ref);
    const added = existingKeys.has(key);
    const checked = added || selectedKeys.has(key);
    const disabled = candidate.state === 'disabled';
    return (
      <Space size={4} wrap>
        <Checkbox
          checked={checked}
          disabled={disabled || added}
          onChange={(event) => toggle(candidate, event.target.checked)}
        >
          {candidate.name}
        </Checkbox>
        {added ? <Tag key="added">已添加</Tag> : null}
        {disabled ? <Tag key="disabled">已停用</Tag> : null}
      </Space>
    );
  };

  const systemGroup = visibleGroups.find(
    (group) => group.key === 'group:system',
  );
  const formGroups = visibleGroups.filter(
    (group) => group.key !== 'group:system',
  );

  const fieldRows = (list: ColumnCandidate[]): CandidateRow[] =>
    list.map((candidate) => ({
      key: refKey(candidate.ref),
      name: renderName(candidate),
      typeLabel: candidate.typeLabel,
    }));

  const dataSource: CandidateRow[] = [];
  const systemFields = systemGroup?.fields ?? [];
  if (systemFields.length > 0) {
    dataSource.push({
      key: 'group:system',
      name: <span style={{ fontWeight: 600 }}>系统默认字段</span>,
      typeLabel: '',
      children: fieldRows(systemFields),
    });
  }
  if (formGroups.length > 0) {
    dataSource.push({
      key: 'group:form',
      name: <span style={{ fontWeight: 600 }}>表单字段</span>,
      typeLabel: '',
      children: formGroups.map((group) => ({
        key: group.key,
        name: <span style={{ fontWeight: 600 }}>{group.name}</span>,
        typeLabel: '',
        children: fieldRows(group.fields),
      })),
    });
  }

  const expandableKeys: string[] = [];
  const collectKeys = (rows: CandidateRow[]) => {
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

  const columns: TableColumnsType<CandidateRow> = [
    { key: 'name', title: '字段名称', dataIndex: 'name' },
    { key: 'type', title: '类型', dataIndex: 'typeLabel', width: 140 },
  ];

  const handleOk = () => {
    const ordered = candidates
      .filter((candidate) => selectedKeys.has(refKey(candidate.ref)))
      .map((candidate) => candidate.ref);
    onOk(ordered);
  };

  return (
    <Modal
      open={open}
      width={720}
      title="新增筛选项"
      okText="确定"
      cancelText="取消"
      onOk={handleOk}
      onCancel={onCancel}
      destroyOnHidden
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          marginBottom: 12,
        }}
      >
        <Input
          allowClear
          aria-label="搜索字段名称"
          prefix={<SearchOutlined />}
          placeholder="请输入字段名称"
          style={{ flex: 1 }}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <span
          role="status"
          aria-live="polite"
          style={{
            color: token.colorTextSecondary,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          已选 {selectedKeys.size}
        </span>
      </div>
      <Table<CandidateRow>
        rowKey="key"
        size="small"
        pagination={false}
        columns={columns}
        dataSource={dataSource}
        scroll={{ y: 360 }}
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
