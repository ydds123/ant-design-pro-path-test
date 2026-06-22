import {
  FooterToolbar,
  PageContainer,
} from '@ant-design/pro-components';
import type { ProColumns } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { useLocation } from '@umijs/max';
import { Button, Col, Empty, Input, Row, Select, Space, Switch, Tag, Tooltip, message } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { isPrdPreviewLocation } from '@/utils/prdPreview';
import {
  initialRiskItems,
  moduleOptions,
  riskLevelOptions,
  targetTypeOptions,
  type RiskResponseItem,
} from './data';
import {
  applyBatchEnabled,
  applyBatchRiskLevel,
  filterItems,
  type FiltersState,
  type ResponseFilter,
  updateSingleItem,
} from './helpers';
import './style.less';

type PageFilters = Omit<FiltersState, 'statusRings'>;

const defaultFilters: PageFilters = {
  keyword: '',
  modules: [],
  targetTypes: [],
  responseFilter: 'all',
};

const riskLevelSelectOptions = riskLevelOptions.map((item) => ({
  label: item.label,
  value: item.value,
  color: item.color,
}));

const toFiltersState = (filters: PageFilters): FiltersState => ({
  ...filters,
  statusRings: [],
});

const RiskResponseConfigPage = () => {
  const { pathname, search } = useLocation();
  const [messageApi, contextHolder] = message.useMessage();
  const [items, setItems] = useState<RiskResponseItem[]>(initialRiskItems);
  const [filters, setFilters] = useState<PageFilters>(defaultFilters);
  const [dirty, setDirty] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  // ── 筛选栏 ──
  const [filterValues, setFilterValues] = useState<PageFilters>(defaultFilters);
  const isPrdPreview = useMemo(() => isPrdPreviewLocation(pathname, search), [pathname, search]);

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleQuery = useCallback(() => {
    const clean: Record<string, any> = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) {
        if (Array.isArray(v) && v.length === 0) return;
        if (v === 'all') return;
        clean[k] = v;
      }
    });
    setFilters({ ...defaultFilters, ...clean });
  }, [filterValues]);

  const handleReset = useCallback(() => {
    setFilterValues(defaultFilters);
    setFilters(defaultFilters);
  }, []);

  const dataSource = useMemo(
    () => filterItems(items, toFiltersState(filters)),
    [items, filters],
  );

  const columns: ProColumns<RiskResponseItem>[] = [
    {
      title: '模块',
      dataIndex: 'module',
      width: 140,
      render: (_, record) => <Tag>{record.module}</Tag>,
    },
    {
      title: '数据项',
      dataIndex: 'itemName',
      ellipsis: true,
      render: (_, record) => (
        <Tooltip title={record.fullItemName}>
          <span>{record.itemName}</span>
        </Tooltip>
      ),
    },
    {
      title: '面向对象',
      dataIndex: 'targetType',
      width: 160,
      render: (_, record) => (
        <Space wrap>
          {record.targetType.map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '是否响应',
      dataIndex: 'enabled',
      width: 120,
      render: (_, record) => (
        <span onClick={(event) => event.stopPropagation()}>
          <Switch
            checked={record.enabled}
            onChange={(checked) => {
              setItems((prev) => updateSingleItem(prev, record.id, { enabled: checked }));
              setDirty(true);
            }}
          />
        </span>
      ),
    },
    {
      title: '风险等级',
      dataIndex: 'riskLevel',
      width: 180,
      render: (_, record) => (
        <span onClick={(event) => event.stopPropagation()}>
          <Select
            placeholder="选择风险等级"
            value={record.riskLevel}
            disabled={!record.enabled}
            className="risk-level-select"
            options={riskLevelSelectOptions}
            optionRender={(option: { data: { color: string; label: string } }) => (
              <Space size={8}>
                <span
                  className="risk-level-option-dot"
                  style={{ backgroundColor: option.data.color }}
                />
                <span>{option.data.label}</span>
              </Space>
            )}
            onChange={(value: RiskResponseItem['riskLevel']) => {
              setItems((prev) => updateSingleItem(prev, record.id, { riskLevel: value }));
              setDirty(true);
            }}
          />
        </span>
      ),
    },
  ];

  const handleSave = async () => {
    messageApi.warning({
      content: '当前为演示页面，未接入后端保存接口',
      key: 'save',
      duration: 3,
    });
    setDirty(false);
  };

  const pageContent = (
    <>
      {contextHolder}

      {/* ── 筛选栏 ── */}
      <div
        style={{
          marginBottom: 16,
          padding: 16,
          background: '#fff',
          borderRadius: 6,
        }}
      >
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>数据项</div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.keyword}
              onChange={(e) => handleFilterChange('keyword', e.target.value || '')}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>模块</div>
            <Select
              placeholder="全部"
              allowClear
              mode="multiple"
              maxTagCount={1}
              style={{ width: '100%' }}
              value={filterValues.modules}
              onChange={(v) => handleFilterChange('modules', v)}
              options={moduleOptions.map((value) => ({ value, label: value }))}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>面向对象</div>
            <Select
              placeholder="全部"
              allowClear
              mode="multiple"
              maxTagCount={1}
              style={{ width: '100%' }}
              value={filterValues.targetTypes}
              onChange={(v) => handleFilterChange('targetTypes', v)}
              options={targetTypeOptions.map((value) => ({ value, label: value }))}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>是否响应</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.responseFilter}
              onChange={(v) => handleFilterChange('responseFilter', v)}
              options={[
                { value: 'all', label: '全部' },
                { value: 'enabled', label: '已开启响应' },
                { value: 'disabled', label: '未开启响应' },
              ]}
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

      <div className="risk-response-config-table-wrapper">
        <CommonTable<RiskResponseItem>
          rowKey="id"
          headerTitle="规则列表"
          search={false}
          options={false}
          pagination={false}
          toolBarRender={() => {
            const actions = [];
            if (dirty) {
              actions.push(
                <span key="dirty" className="risk-response-config-dirty-text">
                  当前有未保存变更
                </span>,
              );
            }
            actions.push(
              <Button key="save" type="primary" onClick={handleSave}>
                保存配置
              </Button>,
            );
            return actions;
          }}
          tableAlertRender={false}
          tableAlertOptionRender={false}
          columns={columns}
          dataSource={dataSource}
          scroll={{ x: 900, y: 'calc(100vh - 430px)' }}
          locale={{
            emptyText: <Empty description="暂无匹配的配置项，试试调整筛选条件" />,
          }}
          onRow={(record) => ({
            onClick: () => {
              setSelectedRowKeys((prev) => {
                if (prev.includes(record.id)) {
                  return prev.filter((key) => key !== record.id);
                }
                return [...prev, record.id];
              });
            },
          })}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
          }}
        />
      </div>

      {selectedRowKeys.length > 0 && (
        <FooterToolbar
          extra={
            <div>
              已选择 <a style={{ fontWeight: 600 }}>{selectedRowKeys.length}</a> 项
            </div>
          }
        >
          <Button
            onClick={() => {
              setItems((prev) => applyBatchEnabled(prev, selectedRowKeys as string[], true));
              setDirty(true);
            }}
          >
            批量开启响应
          </Button>
          <Button
            onClick={() => {
              setItems((prev) => applyBatchEnabled(prev, selectedRowKeys as string[], false));
              setDirty(true);
            }}
          >
            批量关闭响应
          </Button>
          <Select
            placeholder="批量设置风险等级"
            className="batch-risk-select"
            options={riskLevelSelectOptions}
            optionRender={(option: { data: { color: string; label: string } }) => (
              <Space size={8}>
                <span
                  className="risk-level-option-dot"
                  style={{ backgroundColor: option.data.color }}
                />
                <span>{option.data.label}</span>
              </Space>
            )}
            onChange={(value: RiskResponseItem['riskLevel']) => {
              setItems((prev) =>
                applyBatchRiskLevel(prev, selectedRowKeys as string[], value as NonNullable<RiskResponseItem['riskLevel']>),
              );
              setDirty(true);
            }}
          />
          <Button onClick={() => setSelectedRowKeys([])}>清空选择</Button>
        </FooterToolbar>
      )}
    </>
  );

  if (isPrdPreview) {
    return (
      <div
        className="risk-response-config-page"
        style={{ minHeight: '100vh', padding: 12, background: '#f5f7fa' }}
      >
        {pageContent}
      </div>
    );
  }

  return (
    <PageContainer
      className="risk-response-config-page"
      header={{
        title: '风险响应配置',
        subTitle:
          '当区域或人员触发对应模块数据项时，系统可按配置决定是否响应，并标记风险等级。',
      }}
    >
      {pageContent}
    </PageContainer>
  );
};

export default RiskResponseConfigPage;
