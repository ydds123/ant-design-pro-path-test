import { PlusOutlined } from '@ant-design/icons';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProDescriptions } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { Button, Col, Modal, Popconfirm, Row, Select, Space, Tag } from 'antd';
import dayjs from 'dayjs';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { buildInitialDutyLogs, initialHandovers, personnelOptions } from '../shared/data';
import {
  abnormalIssuesResultMap,
  abnormalIssuesResultBadgeStatusMap,
  dutyStatusBadgeStatusMap,
  dutyStatusMap,
  dutyStatusOptions,
  roleTypeMap,
  workerTypeMap,
} from '../shared/enums';
import { formatDateTime } from '../shared/formatters';
import type { DutyLogRecord, HandoverLogRecord, LeaveRecord, WatchLogRecord } from '../shared/types';
import { computeDutyStatus } from '../shared/utils';
import CreateEditModal from './components/CreateEditModal';
import HandoverModal from './components/HandoverModal';
import LeaveModal from './components/LeaveModal';

const workerTypeOptions = [
  { value: '0', label: '值班领导' },
  { value: '1', label: '值班员' },
];

const DutyLogPage: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);

  // --- Data state ---
  const [allLogs, setAllLogs] = useState<DutyLogRecord[]>(() => buildInitialDutyLogs());
  const [handovers, setHandovers] = useState<HandoverLogRecord[]>(initialHandovers);

  // --- Filter state ---
  const [filterValues, setFilterValues] = useState<Record<string, any>>({});
  const [filters, setFilters] = useState<Record<string, any>>({});

  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleQuery = useCallback(() => {
    const clean: Record<string, any> = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== undefined && v !== '') clean[k] = v;
    });
    setFilters(clean);
  }, [filterValues]);

  const handleReset = useCallback(() => {
    setFilterValues({});
    setFilters({});
  }, []);

  // --- Modal open state ---
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<WatchLogRecord | undefined>();
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverSource, setHandoverSource] = useState<WatchLogRecord | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveSource, setLeaveSource] = useState<WatchLogRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailRecord, setDetailRecord] = useState<WatchLogRecord | undefined>();
  const [leaveDetailOpen, setLeaveDetailOpen] = useState(false);
  const [leaveDetailRecord, setLeaveDetailRecord] = useState<DutyLogRecord | null>(null);
  const [handoverDetailOpen, setHandoverDetailOpen] = useState(false);
  const [handoverDetailRecord, setHandoverDetailRecord] = useState<DutyLogRecord | null>(null);

  const refreshStatuses = useCallback(
    (logs: DutyLogRecord[]) =>
      logs.map((log) => ({ ...log, status: computeDutyStatus(log, log.leaveRecord, log.handoverRecord) })),
    [],
  );

  const filteredData = useMemo(() => {
    const { status, parkWorkerId, workerType } = filters;
    return allLogs.filter((item) => {
      if (status && item.status !== status) return false;
      if (parkWorkerId && item.parkWorkerId !== parkWorkerId) return false;
      if (workerType && item.workerType !== workerType) return false;
      return true;
    });
  }, [allLogs, filters]);

  const handleCreate = (record: WatchLogRecord) => {
    setAllLogs((prev) => refreshStatuses([{ ...record, status: 'pending' }, ...prev]));
  };

  const handleEdit = (record: WatchLogRecord) => {
    setAllLogs((prev) =>
      refreshStatuses(prev.map((item) => (item.id === record.id ? { ...item, ...record } : item))),
    );
  };

  const handleDelete = (record: DutyLogRecord) => {
    setAllLogs((prev) => refreshStatuses(prev.filter((item) => item.id !== record.id)));
  };

  const handleHandover = (record: HandoverLogRecord) => {
    setHandovers((prev) => [record, ...prev]);
    setAllLogs((prev) =>
      refreshStatuses(
        prev.map((item) =>
          item.id === record.sourceWatchLogId ? { ...item, handoverRecord: record } : item,
        ),
      ),
    );
  };

  const handleLeave = (record: LeaveRecord) => {
    setAllLogs((prev) =>
      refreshStatuses(
        prev.map((item) =>
          item.parkWorkerId === record.parkWorkerId && !item.leaveRecord && !item.handoverRecord
            ? { ...item, leaveRecord: record }
            : item,
        ),
      ),
    );
  };

  const handleCancelLeave = (record: DutyLogRecord) => {
    setAllLogs((prev) =>
      refreshStatuses(prev.map((item) => (item.id === record.id ? { ...item, leaveRecord: undefined } : item))),
    );
    setLeaveDetailOpen(false);
    setLeaveDetailRecord(null);
  };

  const columns: ProColumns<DutyLogRecord>[] = [
    {
      title: '值班状态',
      dataIndex: 'status',
      width: 100,
      render: (_, record) => (
        <Tag color={dutyStatusBadgeStatusMap[record.status]}>{dutyStatusMap[record.status]}</Tag>
      ),
    },
    {
      title: '值班人员',
      dataIndex: 'parkWorkerId',
      width: 100,
      render: (_, record) => (
        <a onClick={() => { setDetailRecord(record); setDetailOpen(true); }}>
          {record.parkWorkerName}
        </a>
      ),
    },
    {
      title: '人员类型',
      dataIndex: 'workerType',
      width: 100,
      renderText: (value) => workerTypeMap[value as '0' | '1'],
    },
    {
      title: '上岗时间',
      dataIndex: 'parkWorkerWorkTime',
      width: 160,
      render: (_, record) => formatDateTime(record.parkWorkerWorkTime),
    },
    {
      title: '离岗时间',
      dataIndex: 'parkWorkerLeaveTime',
      width: 160,
      search: false,
      renderText: (value) => formatDateTime(value),
    },
    {
      title: '异常问题处置情况',
      dataIndex: 'abnormalIssuesResult',
      width: 140,
      search: false,
      render: (_, record) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', display: 'inline-block', background: abnormalIssuesResultBadgeStatusMap[record.abnormalIssuesResult] === 'success' ? '#52c41a' : abnormalIssuesResultBadgeStatusMap[record.abnormalIssuesResult] === 'error' ? '#ff4d4f' : '#faad14' }} />
          {abnormalIssuesResultMap[record.abnormalIssuesResult]}
        </span>
      ),
    },
    {
      title: '最后修改时间',
      dataIndex: 'updatedAt',
      width: 160,
      search: false,
    },
    {
      title: '操作',
      width: 280,
      fixed: 'right',
      render: (_, record) => {
        const actions: React.ReactNode[] = [];

        if (record.roleType === 'watchLog') {
          const watchRecord = record as WatchLogRecord;
          actions.push(
            <a key="edit" onClick={() => { setEditingRecord(watchRecord); setCreateOpen(true); }}>编辑</a>,
            <Popconfirm key="delete" title="确认删除？" onConfirm={() => handleDelete(record)}>
              <a style={{ color: '#ff4d4f' }}>删除</a>
            </Popconfirm>,
          );
          if (watchRecord.status === 'pending' || watchRecord.status === 'on-duty') {
            actions.push(
              <a key="handover" onClick={() => { setHandoverSource(watchRecord); setHandoverOpen(true); }}>交班</a>,
              <a key="leave" onClick={() => { setLeaveSource(watchRecord); setLeaveOpen(true); }}>离岗</a>,
            );
          }
        } else if (record.roleType === 'leaveLog') {
          actions.push(
            <a key="leave-detail" onClick={() => { setLeaveDetailRecord(record); setLeaveDetailOpen(true); }}>离岗详情</a>,
            <Popconfirm key="cancel-leave" title="确认销假？" onConfirm={() => handleCancelLeave(record)}>
              <a style={{ color: '#52c41a' }}>销假</a>
            </Popconfirm>,
          );
        } else if (record.roleType === 'handoverLog') {
          actions.push(
            <a key="handover-log" onClick={() => { setHandoverDetailRecord(record); setHandoverDetailOpen(true); }}>交班日志</a>,
          );
        }

        return actions.length > 0 ? <Space size="small">{actions}</Space> : null;
      },
    },
  ];

  return (
    <PageContainer>
      {/* ── 筛选栏 ── */}
      <div style={{ marginBottom: 16, padding: 16, background: '#fff', borderRadius: 6 }}>
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>值班状态</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.status}
              onChange={(v) => handleFilterChange('status', v)}
              options={dutyStatusOptions}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>值班人员</div>
            <Select
              placeholder="全部"
              allowClear
              showSearch
              style={{ width: '100%' }}
              value={filterValues.parkWorkerId}
              onChange={(v) => handleFilterChange('parkWorkerId', v)}
              options={personnelOptions.map((item) => ({ label: item.label, value: item.value }))}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>人员类型</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.workerType}
              onChange={(v) => handleFilterChange('workerType', v)}
              options={workerTypeOptions}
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

      <CommonTable<DutyLogRecord>
        headerTitle="值班日志列表"
        onActionRef={(ref) => { actionRef.current = ref.current ?? null; }}
        rowKey="id"
        search={false}
        toolBarRender={() => [
          <Button key="create" type="primary" onClick={() => { setEditingRecord(undefined); setCreateOpen(true); }}>新增值班</Button>,
        ]}
        dataSource={filteredData}
        columns={columns}
        pagination={{ pageSize: 10, showSizeChanger: false }}
        scroll={{ x: 1200 }}
        locale={{ emptyText: '暂无值班记录，点击「新增值班」登记第一条记录' }}
      />

      {/* ... 所有 Modal 保持不变 ... */}
      <CreateEditModal
        open={createOpen}
        editingRecord={editingRecord}
        onCancel={() => { setCreateOpen(false); setEditingRecord(undefined); }}
        onSubmit={editingRecord ? handleEdit : handleCreate}
      />
      <CreateEditModal open={detailOpen} editingRecord={detailRecord} readonly onCancel={() => { setDetailOpen(false); setDetailRecord(undefined); }} onSubmit={() => {}} />
      <HandoverModal open={handoverOpen} sourceRecord={handoverSource} onCancel={() => { setHandoverOpen(false); setHandoverSource(null); }} onSubmit={handleHandover} />
      <LeaveModal open={leaveOpen} sourceRecord={leaveSource} onCancel={() => { setLeaveOpen(false); setLeaveSource(null); }} onSubmit={handleLeave} />

      {/* Detail Modals */}
      <Modal open={leaveDetailOpen} title="离岗详情" onCancel={() => { setLeaveDetailOpen(false); setLeaveDetailRecord(null); }} footer={null}>
        {leaveDetailRecord?.leaveRecord && (
          <ProDescriptions column={1}>
            <ProDescriptions.Item label="离岗时间">{formatDateTime(leaveDetailRecord.leaveRecord.leaveTime)}</ProDescriptions.Item>
            <ProDescriptions.Item label="预计返岗时间">{formatDateTime(leaveDetailRecord.leaveRecord.planBackTime)}</ProDescriptions.Item>
            <ProDescriptions.Item label="离岗原因">{leaveDetailRecord.leaveRecord.cause}</ProDescriptions.Item>
          </ProDescriptions>
        )}
      </Modal>
      <Modal open={handoverDetailOpen} title="交班日志" onCancel={() => { setHandoverDetailOpen(false); setHandoverDetailRecord(null); }} footer={null}>
        {handoverDetailRecord?.handoverRecord && (
          <ProDescriptions column={1}>
            <ProDescriptions.Item label="值班人员">{handoverDetailRecord.parkWorkerName}</ProDescriptions.Item>
            <ProDescriptions.Item label="交班时间">{formatDateTime(handoverDetailRecord.handoverRecord.reportTime)}</ProDescriptions.Item>
            <ProDescriptions.Item label="交班备注">{handoverDetailRecord.handoverRecord.notes || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="接班人">{handoverDetailRecord.handoverRecord.successorName || '-'}</ProDescriptions.Item>
          </ProDescriptions>
        )}
      </Modal>
    </PageContainer>
  );
};

export default DutyLogPage;
