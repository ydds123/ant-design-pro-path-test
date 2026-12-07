import {
  ReloadOutlined,
  SearchOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import type { TableColumnsType } from 'antd';
import {
  Button,
  Card,
  DatePicker,
  Empty,
  Flex,
  Input,
  Modal,
  message,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { Key } from 'react';
import { useMemo, useState } from 'react';
import {
  buildReportRecords,
  type DataReportRecord,
  getInterfaceDataFields,
  REPORT_INTERFACES,
  type ReportStage,
  type RequestType,
} from './data';
import './index.less';

type StageTab = 'all' | ReportStage;

type DetailDataScope = 'failed' | 'all';

const { RangePicker } = DatePicker;

function createDefaultTimeRange(): [Dayjs, Dayjs] {
  const end = dayjs().endOf('day');
  return [end.subtract(6, 'day').startOf('day'), end];
}

const STAGE_ORDER: ReportStage[] = [
  'not_submitted',
  'request_failed',
  'processing',
  'unknown',
  'success',
  'failed',
];

const STAGE_META: Record<ReportStage, { label: string; color: string }> = {
  not_submitted: {
    label: '未提交',
    color: 'default',
  },
  request_failed: {
    label: '请求未受理',
    color: 'volcano',
  },
  processing: {
    label: '处理中',
    color: 'processing',
  },
  unknown: {
    label: '结果待确认',
    color: 'warning',
  },
  success: {
    label: '成功',
    color: 'success',
  },
  failed: {
    label: '记录失败',
    color: 'error',
  },
};

const columnsWidth = {
  interfaceName: 150,
  recordId: 200,
  stage: 90,
  batchId: 150,
  batchResult: 100,
  batchCount: 85,
  submittedAt: 145,
  lastQueriedAt: 145,
  action: 65,
};

function formatNow() {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds(),
  )}`;
}

function isQueryable(record: DataReportRecord) {
  return record.stage === 'processing' || record.stage === 'unknown';
}

function getBatchResult(record: DataReportRecord) {
  if (!record.batchId) {
    return { label: '无批次', color: 'default' };
  }
  if (record.stage === 'unknown' || record.queryStatus === 'failed') {
    return { label: '结果未确认', color: 'warning' };
  }
  if (record.batchStatus === 1) {
    return { label: '处理中', color: 'processing' };
  }
  if (record.batchStatus === 2) {
    return { label: '成功', color: 'success' };
  }
  if (record.batchStatus === 3) {
    return {
      label: record.batchErrorCount >= record.batchTotal ? '失败' : '部分失败',
      color: record.stage === 'success' ? 'warning' : 'error',
    };
  }
  return { label: '未知', color: 'default' };
}

function StageTag({ stage }: { stage: ReportStage }) {
  return (
    <Tag color={STAGE_META[stage].color} style={{ marginInlineEnd: 0 }}>
      {STAGE_META[stage].label}
    </Tag>
  );
}

function BatchResultTag({ record }: { record: DataReportRecord }) {
  const result = getBatchResult(record);
  if (!record.batchId) {
    return <Typography.Text type="secondary">—</Typography.Text>;
  }
  return (
    <Tag color={result.color} style={{ marginInlineEnd: 0 }}>
      {result.label}
    </Tag>
  );
}

export default function DataReportRecordPage() {
  const { token } = theme.useToken();
  const [records, setRecords] = useState<DataReportRecord[]>(() =>
    buildReportRecords(),
  );
  const [activeTab, setActiveTab] = useState<StageTab>('all');
  const [activeInterface, setActiveInterface] = useState<RequestType | 'all'>(
    'all',
  );
  const [appliedInterface, setAppliedInterface] = useState<RequestType | 'all'>(
    'all',
  );
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [timeRange, setTimeRange] = useState<[Dayjs, Dayjs] | null>(
    createDefaultTimeRange,
  );
  const [appliedTimeRange, setAppliedTimeRange] = useState<
    [Dayjs, Dayjs] | null
  >(createDefaultTimeRange);
  const [dataScope, setDataScope] = useState<DetailDataScope>('failed');
  const [businessQuery, setBusinessQuery] = useState('');
  const [activeBusinessKey, setActiveBusinessKey] = useState<string | null>(
    null,
  );
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [messageApi, messageContextHolder] = message.useMessage();

  const detailRecord = useMemo(
    () => records.find((record) => record.key === detailKey) ?? null,
    [detailKey, records],
  );

  const detailBatchRecords = useMemo(() => {
    if (!detailRecord) {
      return [];
    }
    if (!detailRecord.batchId) {
      return [detailRecord];
    }
    const batchRecords = records.filter(
      (record) => record.batchId === detailRecord.batchId,
    );
    return batchRecords.length > 0 ? batchRecords : [detailRecord];
  }, [detailRecord, records]);

  const detailFields = useMemo(
    () => (detailRecord ? getInterfaceDataFields(detailRecord) : []),
    [detailRecord],
  );

  const detailBatchRows = useMemo(
    () =>
      detailBatchRecords.map((record) => ({
        recordId: record.reportId,
        stage: record.stage,
        failReason: record.failReason,
        values: Object.fromEntries(
          getInterfaceDataFields(record).map((field) => [
            field.key,
            field.displayValue,
          ]),
        ),
      })),
    [detailBatchRecords],
  );

  const failedBatchRows = useMemo(
    () =>
      detailBatchRows.filter(
        (row) => row.stage === 'failed' || row.stage === 'request_failed',
      ),
    [detailBatchRows],
  );

  const effectiveDataScope: DetailDataScope =
    dataScope === 'failed' && failedBatchRows.length === 0 ? 'all' : dataScope;

  const visibleBatchRows =
    effectiveDataScope === 'failed' ? failedBatchRows : detailBatchRows;

  const filteredBatchRows = useMemo(() => {
    const term = businessQuery.trim().toLowerCase();
    if (!term) {
      return visibleBatchRows;
    }
    return visibleBatchRows.filter(
      (row) =>
        row.recordId.toLowerCase().includes(term) ||
        (row.failReason ?? '').toLowerCase().includes(term),
    );
  }, [businessQuery, visibleBatchRows]);

  const activeBusinessRow =
    filteredBatchRows.find((row) => row.recordId === activeBusinessKey) ??
    filteredBatchRows[0] ??
    null;

  const handleBusinessListKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (filteredBatchRows.length === 0) {
      return;
    }

    const currentIndex = Math.max(
      0,
      filteredBatchRows.findIndex(
        (row) => row.recordId === activeBusinessRow?.recordId,
      ),
    );
    let nextIndex = currentIndex;

    if (event.key === 'ArrowDown') {
      nextIndex = Math.min(filteredBatchRows.length - 1, currentIndex + 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(0, currentIndex - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = filteredBatchRows.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const list = event.currentTarget;
    const nextRow = filteredBatchRows[nextIndex];
    setActiveBusinessKey(nextRow.recordId);

    requestAnimationFrame(() => {
      const items =
        list.querySelectorAll<HTMLButtonElement>('.drr-business-item');
      items[nextIndex]?.focus();
    });
  };

  const scopedRecords = useMemo(
    () =>
      appliedInterface === 'all'
        ? records
        : records.filter((record) => record.requestType === appliedInterface),
    [appliedInterface, records],
  );

  const timeScopedRecords = useMemo(() => {
    if (!appliedTimeRange) {
      return scopedRecords;
    }
    const [start, end] = appliedTimeRange;
    return scopedRecords.filter((record) => {
      if (!record.submittedAt) {
        return true;
      }
      const submittedAt = dayjs(record.submittedAt);
      return (
        !submittedAt.isBefore(start.startOf('day')) &&
        !submittedAt.isAfter(end.endOf('day'))
      );
    });
  }, [scopedRecords, appliedTimeRange]);

  const counts = useMemo<Record<StageTab, number>>(() => {
    const result: Record<StageTab, number> = {
      all: timeScopedRecords.length,
      not_submitted: 0,
      request_failed: 0,
      processing: 0,
      unknown: 0,
      success: 0,
      failed: 0,
    };
    timeScopedRecords.forEach((record) => {
      result[record.stage] += 1;
    });
    return result;
  }, [timeScopedRecords]);

  const filteredRecords = useMemo(() => {
    const term = appliedKeyword.trim().toLowerCase();

    return timeScopedRecords.filter((record) => {
      if (activeTab !== 'all' && record.stage !== activeTab) {
        return false;
      }
      if (!term) {
        return true;
      }

      return [
        record.reportId,
        record.interfaceName,
        record.interfaceCode,
        record.interfacePath,
        String(record.requestType),
        record.batchId,
        ...Object.values(record.payloadFields),
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [activeTab, appliedKeyword, timeScopedRecords]);

  const selectedRecords = useMemo(
    () => records.filter((record) => selectedRowKeys.includes(record.key)),
    [records, selectedRowKeys],
  );

  const tabItems = useMemo(
    () => [
      {
        key: 'all',
        label: (
          <span>
            全部
            <span
              style={{ color: token.colorTextTertiary, marginInlineStart: 6 }}
            >
              {counts.all}
            </span>
          </span>
        ),
      },
      ...STAGE_ORDER.map((stage) => ({
        key: stage,
        label: (
          <span>
            {STAGE_META[stage].label}
            <span
              style={{ color: token.colorTextTertiary, marginInlineStart: 6 }}
            >
              {counts[stage]}
            </span>
          </span>
        ),
      })),
    ],
    [counts, token.colorTextTertiary],
  );

  const columns = useMemo<TableColumnsType<DataReportRecord>>(() => {
    const interfaceColumn: TableColumnsType<DataReportRecord>[number] = {
      title: '上报接口',
      dataIndex: 'interfaceName',
      width: columnsWidth.interfaceName,
      render: (_, record) => (
        <Typography.Text>{record.interfaceName}</Typography.Text>
      ),
    };

    const batchIdColumn: TableColumnsType<DataReportRecord>[number] = {
      title: '批次号',
      dataIndex: 'batchId',
      width: columnsWidth.batchId,
      render: (value?: string) =>
        value ? (
          <Typography.Text className="drr-batch-id" copyable={{ text: value }}>
            {value}
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    };

    const recordIdColumn: TableColumnsType<DataReportRecord>[number] = {
      title: '记录 ID',
      dataIndex: 'reportId',
      width: columnsWidth.recordId,
      fixed: 'left',
      render: (value: string) => (
        <Typography.Text className="drr-batch-id" copyable={{ text: value }}>
          {value}
        </Typography.Text>
      ),
    };

    const dataColumns: TableColumnsType<DataReportRecord> = [
      {
        title: '上报状态',
        dataIndex: 'stage',
        width: columnsWidth.stage,
        render: (stage: ReportStage) => <StageTag stage={stage} />,
      },
      {
        title: '批次结果',
        key: 'batchResult',
        width: columnsWidth.batchResult,
        responsive: ['xxl'],
        render: (_, record) => <BatchResultTag record={record} />,
      },
      {
        title: '失败数/总数',
        key: 'batchCount',
        width: columnsWidth.batchCount,
        responsive: ['xxl'],
        render: (_, record) =>
          record.batchId
            ? `${record.batchErrorCount}/${record.batchTotal}`
            : '—',
      },
      {
        title: '提交时间',
        dataIndex: 'submittedAt',
        width: columnsWidth.submittedAt,
        render: (value?: string) =>
          value ?? <Typography.Text type="secondary">—</Typography.Text>,
      },
      {
        title: '最近查询',
        dataIndex: 'lastQueriedAt',
        width: columnsWidth.lastQueriedAt,
        responsive: ['xxl'],
        render: (value?: string) =>
          value ?? <Typography.Text type="secondary">—</Typography.Text>,
      },
      {
        title: '操作',
        key: 'action',
        width: columnsWidth.action,
        fixed: 'right',
        align: 'center',
        render: (_, record) => (
          <Button
            size="small"
            type="link"
            onClick={() => openDetail(record.key)}
          >
            查看
          </Button>
        ),
      },
    ];

    return appliedInterface === 'all'
      ? [recordIdColumn, interfaceColumn, batchIdColumn, ...dataColumns]
      : [recordIdColumn, batchIdColumn, ...dataColumns];
  }, [appliedInterface]);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab as StageTab);
    setCurrent(1);
    setSelectedRowKeys([]);
  };

  const handleInterfaceChange = (requestType: RequestType | 'all') => {
    setActiveInterface(requestType);
  };

  const handleTimeRangeChange = (
    dates: [Dayjs | null, Dayjs | null] | null,
  ) => {
    if (!dates?.[0] || !dates?.[1]) {
      setTimeRange(null);
    } else {
      setTimeRange([dates[0], dates[1]]);
    }
  };

  const handleSearchChange = (value: string) => {
    setKeyword(value);
  };

  const handleQuery = () => {
    setAppliedInterface(activeInterface);
    setAppliedKeyword(keyword);
    setAppliedTimeRange(timeRange);
    setActiveTab('all');
    setCurrent(1);
    setSelectedRowKeys([]);
  };

  const handleReset = () => {
    setActiveInterface('all');
    setKeyword('');
    setTimeRange(createDefaultTimeRange());
    setAppliedInterface('all');
    setAppliedKeyword('');
    setAppliedTimeRange(createDefaultTimeRange());
    setActiveTab('all');
    setCurrent(1);
    setSelectedRowKeys([]);
  };

  const openDetail = (recordKey: string) => {
    setDataScope('failed');
    setBusinessQuery('');
    setActiveBusinessKey(null);
    setDetailKey(recordKey);
  };

  const closeDetail = () => {
    setDetailKey(null);
    setBusinessQuery('');
    setActiveBusinessKey(null);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRecords(buildReportRecords());
      setSelectedRowKeys([]);
      setCurrent(1);
      setDetailKey(null);
      setRefreshing(false);
      messageApi.success('上报记录已重新加载');
    }, 350);
  };

  const handleSync = () => {
    const targets = (
      selectedRowKeys.length > 0 ? selectedRecords : filteredRecords
    ).filter(isQueryable);

    if (targets.length === 0) {
      messageApi.warning(
        selectedRowKeys.length > 0
          ? '所选记录中没有处理中或结果待确认的记录'
          : '当前筛选结果中没有需要同步的记录',
      );
      return;
    }

    const batchIds = new Set(
      targets
        .map((record) => record.batchId)
        .filter((batchId): batchId is string => Boolean(batchId)),
    );

    setSyncing(true);
    window.setTimeout(() => {
      const now = formatNow();
      setRecords((previous) =>
        previous.map((record) =>
          record.batchId && batchIds.has(record.batchId)
            ? {
                ...record,
                stage: 'success' as const,
                batchStatus: 2 as const,
                queryStatus: 'success' as const,
                batchErrorCount: 0,
                batchErrorIds: [],
                failReason: undefined,
                lastQueriedAt: now,
              }
            : record,
        ),
      );
      setSyncing(false);
      messageApi.success(`已同步 ${batchIds.size} 个批次，处理完成且成功`);
    }, 750);
  };

  const handleQueryDetail = () => {
    if (!detailRecord?.batchId) {
      return;
    }
    const batchId = detailRecord.batchId;
    setDetailBusy(true);
    window.setTimeout(() => {
      const now = formatNow();
      setRecords((previous) =>
        previous.map((record) =>
          record.batchId === batchId
            ? {
                ...record,
                stage: 'success' as const,
                batchStatus: 2 as const,
                queryStatus: 'success' as const,
                batchErrorCount: 0,
                batchErrorIds: [],
                failReason: undefined,
                lastQueriedAt: now,
              }
            : record,
        ),
      );
      setDetailBusy(false);
      messageApi.success('批次结果已刷新：处理完成且成功');
    }, 750);
  };

  return (
    <PageContainer title={false}>
      {messageContextHolder}

      <Card className="drr-card" variant="borderless">
        <div className="drr-filters">
          <div className="drr-filter-field">
            <span className="drr-filter-label">上报接口</span>
            <Select
              onChange={handleInterfaceChange}
              options={[
                { label: '全部上报接口', value: 'all' },
                ...REPORT_INTERFACES.map((item) => ({
                  label: item.name,
                  value: item.requestType,
                })),
              ]}
              style={{ width: 200 }}
              value={activeInterface}
            />
          </div>

          <div className="drr-filter-field">
            <span className="drr-filter-label">关键字</span>
            <Input
              allowClear
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="记录 ID、接口、批次号"
              prefix={<SearchOutlined />}
              style={{ width: 280 }}
              value={keyword}
            />
          </div>

          <div className="drr-filter-field">
            <span className="drr-filter-label">提交时间</span>
            <RangePicker
              allowClear
              format="YYYY-MM-DD"
              onChange={handleTimeRangeChange}
              style={{ width: 250 }}
              value={timeRange}
            />
          </div>

          <Space className="drr-filter-actions" size={8}>
            <Button
              icon={<SearchOutlined />}
              onClick={handleQuery}
              type="primary"
            >
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </Space>
        </div>

        <Tabs
          activeKey={activeTab}
          items={tabItems}
          onChange={handleTabChange}
          tabBarGutter={20}
        />

        <Flex
          align="center"
          className="drr-toolbar"
          gap={12}
          justify="space-between"
          wrap
        >
          <Space size={12} wrap>
            {activeTab === 'all' ||
            activeTab === 'processing' ||
            activeTab === 'unknown' ? (
              <Button
                icon={<SyncOutlined />}
                loading={syncing}
                onClick={handleSync}
              >
                同步处理结果
              </Button>
            ) : null}
            {selectedRowKeys.length > 0 ? (
              <Typography.Text type="secondary">
                已选 {selectedRowKeys.length} 条
              </Typography.Text>
            ) : null}
          </Space>

          <Button
            aria-label="刷新"
            icon={<ReloadOutlined />}
            loading={refreshing}
            onClick={handleRefresh}
          />
        </Flex>

        <Table<DataReportRecord>
          columns={columns}
          dataSource={filteredRecords}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="暂无符合条件的上报记录"
              />
            ),
          }}
          onChange={(pagination) => {
            setCurrent(pagination.current ?? 1);
            setPageSize(pagination.pageSize ?? 10);
          }}
          pagination={{
            current,
            pageSize,
            total: filteredRecords.length,
            position: ['bottomRight'],
            showQuickJumper: true,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (total, range) =>
              `第 ${range[0]}-${range[1]} 条 / 共 ${total} 条`,
          }}
          rowKey="key"
          rowSelection={{
            columnWidth: 48,
            fixed: true,
            preserveSelectedRowKeys: true,
            selectedRowKeys,
            onChange: (keys) => setSelectedRowKeys(keys),
          }}
          scroll={{
            x: 'max-content',
            y: 'max(280px, calc(100vh - 430px))',
          }}
          sticky
          tableLayout="fixed"
        />
      </Card>

      <Modal
        centered
        destroyOnHidden
        footer={
          detailRecord ? (
            <Flex justify="space-between">
              <Button onClick={closeDetail}>关闭</Button>
              <Space>
                {isQueryable(detailRecord) ? (
                  <Button
                    icon={<SyncOutlined />}
                    loading={detailBusy}
                    onClick={handleQueryDetail}
                  >
                    刷新结果
                  </Button>
                ) : null}
              </Space>
            </Flex>
          ) : null
        }
        onCancel={closeDetail}
        open={Boolean(detailRecord)}
        styles={{
          body: {
            maxHeight: 'calc(100vh - 240px)',
            overflowY: 'auto',
            paddingInlineEnd: 8,
          },
        }}
        title="上报详情"
        width={1000}
      >
        {detailRecord ? (
          <Tabs
            items={[
              {
                key: 'overview',
                label: '上报详情',
                children: (
                  <dl className="drr-field-grid drr-overview-grid">
                    <div className="drr-field-item">
                      <dt>上报接口</dt>
                      <dd>{detailRecord.interfaceName}</dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>批次状态</dt>
                      <dd>
                        {detailRecord.batchStatus
                          ? getBatchResult(detailRecord).label
                          : '—'}
                      </dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>接口路径</dt>
                      <dd>
                        <Typography.Text
                          className="drr-batch-id"
                          copyable={{ text: detailRecord.interfacePath }}
                        >
                          {detailRecord.interfacePath}
                        </Typography.Text>
                      </dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>当前记录 ID</dt>
                      <dd>
                        <Typography.Text
                          className="drr-batch-id"
                          copyable={{ text: detailRecord.reportId }}
                        >
                          {detailRecord.reportId}
                        </Typography.Text>
                      </dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>企业编码</dt>
                      <dd>{detailRecord.companyCode}</dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>提交时间</dt>
                      <dd>{detailRecord.submittedAt ?? '—'}</dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>最近查询</dt>
                      <dd>{detailRecord.lastQueriedAt ?? '—'}</dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>总条数</dt>
                      <dd>
                        {detailRecord.batchId ? detailRecord.batchTotal : '—'}
                      </dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>批次号</dt>
                      <dd>
                        {detailRecord.batchId ? (
                          <Typography.Text
                            className="drr-batch-id"
                            copyable={{ text: detailRecord.batchId }}
                          >
                            {detailRecord.batchId}
                          </Typography.Text>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div className="drr-field-item">
                      <dt>错误条数</dt>
                      <dd>
                        {detailRecord.batchId
                          ? detailRecord.batchErrorCount
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                ),
              },
              {
                key: 'fields',
                label: '业务数据',
                children: (
                  <Flex vertical gap={12}>
                    <div className="drr-business-toolbar">
                      <Segmented
                        options={[
                          {
                            label: `失败数据 ${failedBatchRows.length}`,
                            value: 'failed',
                          },
                          {
                            label: `全部数据 ${detailBatchRows.length}`,
                            value: 'all',
                          },
                        ]}
                        value={effectiveDataScope}
                        onChange={(value) => {
                          setDataScope(value as DetailDataScope);
                          setBusinessQuery('');
                          setActiveBusinessKey(null);
                        }}
                      />
                      <Input
                        allowClear
                        autoComplete="off"
                        className="drr-business-search"
                        name="business-record-filter"
                        onChange={(event) =>
                          setBusinessQuery(event.target.value)
                        }
                        placeholder="筛选记录 ID、失败原因"
                        prefix={<SearchOutlined />}
                        value={businessQuery}
                      />
                    </div>{' '}
                    {visibleBatchRows.length === 0 ? (
                      <Empty
                        description={
                          effectiveDataScope === 'failed'
                            ? '该批次没有失败数据'
                            : '该批次没有业务数据'
                        }
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    ) : filteredBatchRows.length === 0 ? (
                      <Empty
                        description="没有匹配的记录"
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    ) : (
                      <div className="drr-business">
                        <div
                          className="drr-business-list"
                          onKeyDown={handleBusinessListKeyDown}
                        >
                          {filteredBatchRows.map((row) => {
                            const index = visibleBatchRows.findIndex(
                              (item) => item.recordId === row.recordId,
                            );
                            const active =
                              row.recordId === activeBusinessRow?.recordId;
                            return (
                              <button
                                aria-current={active ? 'true' : undefined}
                                aria-pressed={active}
                                className={`drr-business-item${active ? ' is-active' : ''}`}
                                key={row.recordId}
                                onClick={() =>
                                  setActiveBusinessKey(row.recordId)
                                }
                                tabIndex={active ? 0 : -1}
                                type="button"
                              >
                                <span className="drr-business-item-top">
                                  <span className="drr-business-index">
                                    <span>记录 {index + 1}</span>
                                    <span className="drr-business-index-suffix">
                                      {row.recordId.slice(-4)}
                                    </span>
                                  </span>
                                  <StageTag stage={row.stage} />
                                </span>
                                {row.failReason ? (
                                  <span
                                    className="drr-business-reason"
                                    title={row.failReason}
                                  >
                                    {row.failReason}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                        <div className="drr-business-fields">
                          <div className="drr-business-record-head">
                            <div className="drr-business-record-meta">
                              <span className="drr-business-record-label">
                                记录 ID
                              </span>
                              <Typography.Text
                                className="drr-batch-id"
                                copyable={{
                                  text: activeBusinessRow?.recordId ?? '',
                                }}
                              >
                                {activeBusinessRow?.recordId}
                              </Typography.Text>
                            </div>
                            {activeBusinessRow ? (
                              <div className="drr-business-record-state">
                                <StageTag stage={activeBusinessRow.stage} />
                                {activeBusinessRow.failReason ? (
                                  <span className="drr-business-record-reason">
                                    {activeBusinessRow.failReason}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          <dl className="drr-field-grid">
                            {detailFields.map((field) => (
                              <div className="drr-field-item" key={field.key}>
                                <dt>{field.label}</dt>
                                <dd>
                                  {activeBusinessRow?.values[field.key] || '—'}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      </div>
                    )}
                  </Flex>
                ),
              },
            ]}
          />
        ) : null}
      </Modal>
    </PageContainer>
  );
}
