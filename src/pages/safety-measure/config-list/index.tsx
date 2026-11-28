import {
  DownloadOutlined,
  FileAddOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TeamOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import type { ProColumns } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Empty,
  Input,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import CommonTable from '@/components/CommonTable';
import { signerSummary } from '../measure-edit/fieldRows';
import {
  Frame,
  go,
  loadDemo,
  type Measure,
  readRows,
  readSelection,
  saveDemo,
  setDataset,
  useScene,
  writeSelection,
} from '../shared';
import styles from '../style.module.css';
import { blankFilter, type ListState, queryTickets, states } from './data';
import OrderDialog from './OrderDialog';

type Filter = typeof blankFilter;
const filterKey = 'listFilter';
export default function ConfigList() {
  const [scene, setScene] = useScene(states);
  const [rows, setRows] = useState<Measure[]>(readRows);
  const [filter, setFilter] = useState(() =>
    loadDemo<Filter>(filterKey, blankFilter),
  );
  const [form, setForm] = useState<Filter>(filter);
  const [keys, setKeys] = useState<string[]>(readSelection);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [imported, setImported] = useState(() =>
    Number(new URLSearchParams(window.location.search).get('imported') || 0),
  );
  const ordering = scene === '选择排序票种' || scene === '调整顺序';
  const [orderOpen, setOrderOpen] = useState(ordering);
  useEffect(() => setOrderOpen(ordering), [ordering]);
  const unavailable = scene === '读取失败' || scene === '加载中';

  function select(ids: string[]) {
    setKeys(ids);
    writeSelection(ids);
  }
  useEffect(() => {
    setDataset(
      scene === '跨页勾选'
        ? 'paging'
        : scene === '无编辑权限'
          ? 'permission'
          : 'primary',
    );
    const data = readRows();
    const previous = loadDemo<ListState | ''>('listScene', '');
    const existing = readSelection().filter((id) =>
      data.some((row) => row.id === id && row.editable),
    );
    const selected =
      scene === '跨页勾选' && previous !== scene
        ? data.filter((_, i) => i === 0 || i === 10).map((r) => r.id)
        : existing;
    saveDemo('listScene', scene);
    setRows(data);
    select(selected);
    const remembered =
      scene === '无匹配'
        ? { ...blankFilter, ticket: '高处作业' }
        : loadDemo<Filter>(filterKey, blankFilter);
    setFilter(remembered);
    setForm(remembered);
    setPage(
      scene === '跨页勾选' && previous !== scene ? 2 : loadDemo('listPage', 1),
    );
    setExpanded([]);
  }, [scene]);
  function switchScene(value: ListState) {
    if (value === scene) return;
    const nextFilter =
      value === '无匹配' ? { ...blankFilter, ticket: '高处作业' } : blankFilter;
    if (value === '跨页勾选') saveDemo('listPage', 2);
    else saveDemo('listPage', 1);
    saveDemo(filterKey, nextFilter);
    select([]);
    setImported(0);
    setScene(value);
  }
  const matches =
    scene === '暂无配置'
      ? []
      : rows.filter(
          (r) =>
            (!filter.ticket || r.ticket === filter.ticket) &&
            (!filter.group || r.group.includes(filter.group)),
        );
  const lastPage = Math.max(1, Math.ceil(matches.length / 10));
  const current = Math.min(page, lastPage);
  const visible = matches
    .slice((current - 1) * 10, current * 10)
    .filter((r) => r.editable);
  const all = visible.length > 0 && visible.every((r) => keys.includes(r.id));
  function apply(next: Filter) {
    setFilter(next);
    setForm(next);
    saveDemo(filterKey, next);
    select([]);
    setPage(1);
    saveDemo('listPage', 1);
    if (scene === '无匹配') setScene('配置列表');
  }
  function resetFilters() {
    apply(blankFilter);
  }
  const shown = scene === '无匹配' ? [] : matches;
  const columns: ProColumns<Measure>[] = [
    { title: '票种', dataIndex: 'ticket', width: 96 },
    {
      title: '适用等级',
      dataIndex: 'levels',
      width: 92,
      render: (_, r) => (
        <Space wrap>
          {r.levels.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '分组',
      dataIndex: 'group',
      width: 105,
      render: (_, r) => r.group || '未分组',
    },
    {
      title: '措施内容',
      dataIndex: 'text',
      width: '29%',
      render: (_, r) => (
        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          <Typography.Paragraph
            style={{ margin: 0 }}
            ellipsis={
              expanded.includes(r.id)
                ? false
                : {
                    rows: 2,
                    expandable: true,
                    symbol: '查看全文',
                    onExpand: () => setExpanded([...expanded, r.id]),
                  }
            }
          >
            {r.text}
          </Typography.Paragraph>
        </div>
      ),
    },
    {
      title: '签字人',
      render: (_, r) => signerSummary(r),
    },
    {
      title: '操作',
      width: 117,
      render: (_, r) => (
        <Space>
          <Button
            type="link"
            size="small"
            disabled={!r.editable || unavailable}
            onClick={() => go('measure-edit', { id: r.id, state: '编辑回显' })}
          >
            修改
          </Button>
          <Button
            type="link"
            danger
            size="small"
            disabled={r.deletable === false || unavailable}
            onClick={() => go('delete-confirm', { id: r.id })}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];
  return (
    <Frame page="P01" scene={scene} states={states} onScene={switchScene}>
      <form
        className={styles.filters}
        onSubmit={(e) => {
          e.preventDefault();
          apply(form);
        }}
      >
        <label htmlFor="measure-ticket-filter">
          票种
          <Select
            id="measure-ticket-filter"
            aria-label="票种"
            style={{ width: 220 }}
            allowClear
            value={form.ticket || undefined}
            placeholder="请选择"
            options={queryTickets.map((value) => ({ value, label: value }))}
            onChange={(v) => {
              setForm({ ...form, ticket: v || '' });
              select([]);
            }}
          />
        </label>
        <label htmlFor="measure-group-filter">
          分组
          <Input
            style={{ width: 230 }}
            id="measure-group-filter"
            aria-label="分组"
            value={form.group}
            allowClear
            placeholder="请输入分组"
            onChange={(e) => {
              setForm({ ...form, group: e.target.value });
              select([]);
            }}
          />
        </label>
        <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
          查询
        </Button>
        <Button icon={<ReloadOutlined />} onClick={resetFilters}>
          重置
        </Button>
      </form>
      <div className={styles.listBody}>
        {imported > 0 && (
          <Alert
            type="success"
            showIcon
            title="导入结果"
            description={`已导入 ${imported} 条`}
            closable
            onClose={() => setImported(0)}
          />
        )}
        {scene === '读取失败' && (
          <Alert
            type="error"
            title="读取失败，请重新读取。"
            showIcon
            action={
              <Button size="small" onClick={() => switchScene('配置列表')}>
                重新读取
              </Button>
            }
          />
        )}
        <CommonTable<Measure>
          rowKey="id"
          headerTitle="措施配置"
          search={false}
          options={false}
          scroll={{ x: 900 }}
          toolBarRender={() => [
            <Space key="actions" wrap>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => go('measure-edit', { state: '新建' })}
              >
                新增
              </Button>
              <Button
                icon={<TeamOutlined />}
                disabled={!keys.length || unavailable}
                onClick={() => go('batch-signers', { from: 'list' })}
              >
                批量配置签字人
              </Button>
              <Button
                icon={<FileAddOutlined />}
                onClick={() =>
                  go(
                    'new-measure-template',
                    filter.ticket ? { ticket: filter.ticket } : {},
                  )
                }
              >
                新增措施模板
              </Button>
              <Button disabled={unavailable} onClick={() => setOrderOpen(true)}>
                调整顺序
              </Button>
              <Divider orientation="vertical" />
              <Button
                icon={<DownloadOutlined />}
                onClick={() =>
                  import('../import/files').then((m) => m.downloadTemplate())
                }
              >
                下载模板
              </Button>
              <Button icon={<UploadOutlined />} onClick={() => go('import')}>
                导入
              </Button>
              <Button
                icon={<DownloadOutlined />}
                disabled={!shown.length || unavailable}
                onClick={() =>
                  import('../import/files').then((m) => m.exportMeasures(shown))
                }
              >
                导出
              </Button>
            </Space>,
          ]}
          tableViewRender={(_, dom) => (
            <>
              <div className={styles.selectLine}>
                <Checkbox
                  disabled={unavailable || !visible.length || !shown.length}
                  checked={all && !!shown.length}
                  indeterminate={
                    !all && visible.some((r) => keys.includes(r.id))
                  }
                  onChange={(e) => {
                    const ids = visible.map((r) => r.id);
                    select(
                      e.target.checked
                        ? [...new Set([...keys, ...ids])]
                        : keys.filter((k) => !ids.includes(k)),
                    );
                  }}
                >
                  全选当前页
                </Checkbox>
                <b>已选 {keys.length} 条</b>
                <span>共 {shown.length} 条</span>
              </div>
              {dom}
            </>
          )}
          size="middle"
          columns={columns}
          dataSource={shown}
          tableAlertRender={false}
          loading={scene === '加载中'}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  scene === '无匹配' || filter.group || filter.ticket
                    ? '没有符合条件的措施。'
                    : '尚无措施配置。'
                }
              >
                <span>暂无数据</span>
              </Empty>
            ),
          }}
          rowSelection={{
            selectedRowKeys: keys,
            preserveSelectedRowKeys: true,
            columnWidth: 44,
            hideSelectAll: true,
            getCheckboxProps: (r) => ({
              disabled: !r.editable || unavailable,
              'aria-label': r.text,
            }),
            onChange: (ids) => select(ids.map(String)),
          }}
          pagination={{
            current,
            pageSize: 10,
            total: shown.length,
            showQuickJumper: true,
            showSizeChanger: false,
            hideOnSinglePage: false,
            onChange: (p) => {
              setPage(p);
              saveDemo('listPage', p);
            },
          }}
        />
      </div>
      {orderOpen && (
        <OrderDialog
          rows={rows}
          initialTicket={scene === '调整顺序' ? '动火作业' : ''}
          onClose={() => setOrderOpen(false)}
          onSaved={() => {
            setRows(readRows());
            setOrderOpen(false);
          }}
          key={scene}
        />
      )}
    </Frame>
  );
}
