import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import {
  Badge,
  Button,
  Col,
  Input,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  message,
} from 'antd';
import { Anchor } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useLocation } from '@umijs/max';
import { isPrdPreviewLocation } from '@/utils/prdPreview';
import { usePrdAnchor } from '@/hooks/usePrdAnchor';
import type { EventRule } from './data.d';
import {
  initialMockData,
  priorityColorMap,
  priorityMap,
  subscriptionMap,
} from './constants';
import { formatPushTargetSummary } from './helpers';
import EditRuleModal from './components/EditRuleModal';
import AddEventModal from './components/AddEventModal';
import TemplateConfigModal from './components/TemplateConfigModal';

const priorityOptions = Object.entries(priorityMap).map(([k, v]) => ({ value: k, label: v }));
const subscriptionOptions = Object.entries(subscriptionMap).map(([k, v]) => ({ value: k, label: v }));

const AiVideoAlarmRuleList: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);
  const { pathname, search } = useLocation();
  const isPrdPreview = useMemo(() => isPrdPreviewLocation(pathname, search), [pathname, search]);
  const hasInitializedPreview = useRef(false);
  const PRD_ANCHOR_GUTTER = 136;

  const { anchorItems, handleAnchorClick } = usePrdAnchor({ containerId: 'list-area' });

  // ── 数据 ──
  const [data, setData] = useState<EventRule[]>(initialMockData);

  // ── 编辑/查看弹窗 ──
  const [editOpen, setEditOpen] = useState(false);
  const [editReadonly, setEditReadonly] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EventRule | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewRecord, setViewRecord] = useState<EventRule | null>(null);

  // ── 添加弹窗 ──
  const [addOpen, setAddOpen] = useState(false);

  // ── 消息模板配置 ──
  const [templateOpen, setTemplateOpen] = useState(false);

  // ── 筛选 ──
  const [searchParams, setSearchParams] = useSearchParams();

  // ── 预览模式：自动展开所有弹窗 ──
  useEffect(() => {
    if (!isPrdPreview || hasInitializedPreview.current) return;
    hasInitializedPreview.current = true;
    const record = initialMockData[0];
    setViewRecord(record);
    setViewOpen(true);
    setEditingRecord(record);
    setEditReadonly(false);
    setEditOpen(true);
    setAddOpen(true);
    setTemplateOpen(true);
  }, [isPrdPreview]);

  const initFromUrl = (): Record<string, any> => {
    const vals: Record<string, any> = {};
    const p = searchParams.get('priority');
    const s = searchParams.get('subscribed');
    const kw = searchParams.get('keyword');
    if (p) vals.priority = p;
    if (s) vals.subscribed = s;
    if (kw) vals.keyword = kw;
    return vals;
  };

  const [filterValues, setFilterValues] = useState<Record<string, any>>(initFromUrl);
  const [filters, setFilters] = useState<Record<string, any>>(initFromUrl);

  useEffect(() => {
    const urlVals = initFromUrl();
    setFilterValues(urlVals);
    setFilters(urlVals);
  }, []);

  // ── 批量选择 ──
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleQuery = useCallback(() => {
    const clean: Record<string, any> = {};
    const params: Record<string, string> = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        clean[k] = v;
        params[k] = String(v);
      }
    });
    setSearchParams(params, { replace: true });
    setFilters(clean);
  }, [filterValues, setSearchParams]);

  const handleReset = useCallback(() => {
    setFilterValues({});
    setFilters({});
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  // ── 过滤数据 ──
  const filteredData = useMemo(() => {
    const { keyword, priority, subscribed } = filters;
    return data.filter((item) => {
      if (priority && item.priority !== priority) return false;
      if (subscribed === 'true' && !item.isSubscribed) return false;
      if (subscribed === 'false' && item.isSubscribed) return false;
      if (
        keyword &&
        !item.eventTypeName.includes(keyword) &&
        !item.eventTypeCode.includes(keyword) &&
        !item.brandEventCode.includes(keyword)
      )
        return false;
      return true;
    });
  }, [data, filters]);

  // ── 操作 ──
  const handleSwitchChange = useCallback((id: number, checked: boolean) => {
    setData((prev) => prev.map((item) => (item.id === id ? { ...item, isSubscribed: checked } : item)));
    message.success(checked ? '已订阅' : '已取消订阅');
  }, []);

  const handleView = useCallback((record: EventRule) => {
    setEditingRecord(record);
    setEditReadonly(true);
    setEditOpen(true);
  }, []);

  const handleEdit = useCallback((record: EventRule) => {
    setEditingRecord(record);
    setEditReadonly(false);
    setEditOpen(true);
  }, []);

  const handleEditFinish = useCallback((values: EventRule) => {
    setData((prev) => prev.map((item) => (item.id === values.id ? values : item)));
    setEditOpen(false);
    setEditingRecord(null);
    message.success('规则已更新');
  }, []);

  const handleDelete = useCallback((id: number) => {
    setData((prev) => prev.filter((item) => item.id !== id));
    setSelectedRowKeys((prev) => prev.filter((k) => k !== id));
    message.success('已删除');
  }, []);

  const handleAddFinish = useCallback((newRule: EventRule) => {
    setData((prev) => [newRule, ...prev]);
    setAddOpen(false);
    message.success('事件类型已添加');
  }, []);

  const subscribedCount = useMemo(() => data.filter((item) => item.isSubscribed).length, [data]);

  const handleBatchSubscribe = useCallback(() => {
    if (selectedRowKeys.length === 0) return;
    setData((prev) =>
      prev.map((item) =>
        selectedRowKeys.includes(item.id) ? { ...item, isSubscribed: true } : item,
      ),
    );
    message.success(`已订阅 ${selectedRowKeys.length} 个事件`);
    setSelectedRowKeys([]);
  }, [selectedRowKeys]);

  const handleBatchUnsubscribe = useCallback(() => {
    if (selectedRowKeys.length === 0) return;
    setData((prev) =>
      prev.map((item) =>
        selectedRowKeys.includes(item.id) ? { ...item, isSubscribed: false } : item,
      ),
    );
    message.success(`已取消订阅 ${selectedRowKeys.length} 个事件`);
    setSelectedRowKeys([]);
  }, [selectedRowKeys]);

  const handleTemplateFinish = useCallback((newData: EventRule[]) => {
    setData(newData);
    setTemplateOpen(false);
  }, []);

  // ── 列定义 ──
  const columns: ProColumns<EventRule>[] = useMemo(
    () => [
      { title: '事件名称', dataIndex: 'eventTypeName', width: 120 },
      { title: '品牌厂商', dataIndex: 'brand', width: 80 },
      { title: '事件码', dataIndex: 'brandEventCode', width: 90 },
      {
        title: '订阅状态',
        dataIndex: 'isSubscribed',
        width: 70,
        render: (_, record) => (
          <Switch checked={record.isSubscribed} onChange={(checked) => handleSwitchChange(record.id, checked)} />
        ),
      },
      {
        title: '优先级',
        dataIndex: 'priority',
        width: 130,
        render: (_, record) =>
          record.priority ? (
            <Tag color={priorityColorMap[record.priority]}>{record.priority}</Tag>
          ) : (
            <span style={{ color: '#ccc' }}>—</span>
          ),
      },
      {
        title: '处理人',
        dataIndex: 'handlestaff',
        width: 220,
        render: (_, record) => {
          const summary = formatPushTargetSummary(record.handlestaff);
          return summary !== '—' ? (
            <span title={summary}>{summary}</span>
          ) : (
            '—'
          );
        },
      },
      {
        title: '操作',
        width: 180,
        fixed: 'right',
        render: (_, record) => (
          <Space size="small">
            <a onClick={() => handleView(record)}>查看</a>
            <a onClick={() => handleEdit(record)}>编辑</a>
            {record.isPreset ? (
              <Tooltip title="预置事件，不可删除">
                <span style={{ color: '#ccc', cursor: 'not-allowed' }}>删除</span>
              </Tooltip>
            ) : (
              <Popconfirm title="确认删除" description="删除后不可恢复" onConfirm={() => handleDelete(record.id)}>
                <a style={{ color: '#ff4d4f' }}>删除</a>
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ],
    [handleSwitchChange, handleView, handleEdit, handleDelete],
  );

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
  };

  return (
    <PageContainer>
      <div
        data-prd-container="list-area"
        style={{
          position: 'relative',
          paddingRight: isPrdPreview && anchorItems.length > 0 ? PRD_ANCHOR_GUTTER : 0,
        }}
      >
        {isPrdPreview && anchorItems.length > 0 && (
          <div style={{
            position: 'absolute', top: 0, right: 0, zIndex: 10, width: 120,
            background: '#fff', borderRadius: 6, padding: '4px 0',
            boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          }}>
            <Anchor affix={false} items={anchorItems}
              onClick={(e, link) => { e.preventDefault(); handleAnchorClick(link.href.replace(/^#prd-/, '')); }} />
          </div>
        )}
        {/* ── 筛选栏 ── */}
        <div
          data-prd-anchor="filter-bar"
          style={{
          marginBottom: 16,
          padding: 16,
          background: '#fff',
          borderRadius: 6,
        }}
      >
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>优先级</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.priority}
              onChange={(v) => handleFilterChange('priority', v)}
              options={priorityOptions.map((o) => ({
                ...o,
                label: (
                  <Space size={8}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: priorityColorMap[o.value as string] ?? '#ccc',
                      }}
                    />
                    {o.label}
                  </Space>
                ),
              }))}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>订阅状态</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.subscribed}
              onChange={(v) => handleFilterChange('subscribed', v)}
              options={subscriptionOptions}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>事件名称</div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.keyword ?? ''}
              onChange={(e) => handleFilterChange('keyword', e.target.value || undefined)}
            />
          </Col>
          <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
            <Space>
              <Button type="primary" onClick={handleQuery}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </div>

      {/* ── 表格 ── */}
      <CommonTable<EventRule>
        data-prd-anchor="rule-table"
        headerTitle={
          <Space>
            <span>AI视频报警规则列表</span>
            {selectedRowKeys.length > 0 && (
              <Badge count={selectedRowKeys.length} style={{ backgroundColor: '#1677ff' }} />
            )}
          </Space>
        }
        onActionRef={(ref) => {
          actionRef.current = ref.current ?? null;
        }}
        rowKey="id"
        search={false}
        dataSource={filteredData}
        columns={columns}
        rowSelection={rowSelection}
        tableAlertRender={({ selectedRowKeys, onCleanSelected }) => (
          <Space size={24}>
            <span>
              已选 {selectedRowKeys.length} 项
              <a style={{ marginLeft: 8 }} onClick={onCleanSelected}>
                取消选择
              </a>
            </span>
          </Space>
        )}
        tableAlertOptionRender={() => (
          <Space size={16}>
            <a onClick={handleBatchSubscribe}>批量订阅</a>
            <a onClick={handleBatchUnsubscribe}>批量取消订阅</a>
          </Space>
        )}
        toolBarRender={() => [
          // 暂时隐藏添加事件类型功能
          // <Button data-prd-anchor="action-buttons" key="add" onClick={() => setAddOpen(true)}>添加事件类型</Button>,
          <Button key="template" onClick={() => setTemplateOpen(true)}>消息内容配置</Button>,
          <span key="count" style={{ color: 'rgba(0,0,0,0.45)', fontSize: 13 }}>
            已订阅 {subscribedCount}/{data.length} 个事件
          </span>,
        ]}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        scroll={{ x: 850 }}
        locale={{ emptyText: '暂无事件类型，请联系管理员导入' }}
      />

      {/* ── 弹窗 ── */}
      <EditRuleModal
        open={viewOpen}
        editingRecord={viewRecord}
        readonly
        previewMode={isPrdPreview}
        entryTitle="触发入口：点击列表操作列「查看」弹出"
        onFinish={() => {}}
        onCancel={() => { setViewOpen(false); setViewRecord(null); }}
      />
      <EditRuleModal
        open={editOpen}
        editingRecord={editingRecord}
        readonly={editReadonly}
        previewMode={isPrdPreview}
        entryTitle="触发入口：点击列表操作列「编辑」弹出"
        onFinish={handleEditFinish}
        onCancel={() => {
          setEditOpen(false);
          setEditingRecord(null);
        }}
      />
{/* 暂时隐藏添加事件类型功能 */}
      {/* <AddEventModal
        open={addOpen}
        previewMode={isPrdPreview}
        entryTitle="触发入口：点击「添加事件类型」弹出"
        onFinish={handleAddFinish}
        onCancel={() => setAddOpen(false)}
      /> */}
      <TemplateConfigModal
        open={templateOpen}
        data={data}
        previewMode={isPrdPreview}
        entryTitle="触发入口：点击「消息内容配置」弹出"
        onFinish={handleTemplateFinish}
        onCancel={() => setTemplateOpen(false)}
      />
      </div>
    </PageContainer>
  );
};

export default AiVideoAlarmRuleList;
