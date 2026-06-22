import type { ProColumns } from '@ant-design/pro-components';
import { PageContainer, FooterToolbar } from '@ant-design/pro-components';
import { CommonTable, FilterBar } from '@/components';
import {
  Button, Col, DatePicker, Input, Modal, Row, Select, Space, Tag, Tabs, Tooltip, message,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from '@umijs/max';
import dayjs from 'dayjs';
import type { AlarmRecord } from './data.d';
import './index.less';
import {
  priorityList, confirmStatusMap, handleStatusMap, cancelStatusMap, tabMap,
} from './constants';
import { mockAlarmRecords } from './mock';
import AlarmTree from './components/AlarmTree';
import AlarmDetailModal from './components/AlarmDetailModal';
import HandleModal from './components/HandleModal';

const priorityOptions = priorityList.map((p) => ({ label: p.alarmPriorityDesc, value: p.alarmPriority }));
const confirmOptions = Object.entries(confirmStatusMap).map(([k, v]) => ({ label: v, value: k }));
const handleOptions = Object.entries(handleStatusMap).map(([k, v]) => ({ label: v, value: k }));
const cancelOptions = Object.entries(cancelStatusMap).map(([k, v]) => ({ label: v, value: k }));

export default function AlarmCenter() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState<AlarmRecord[]>(mockAlarmRecords);
  const [treeBusinessTemplate, setTreeBusinessTemplate] = useState<string | undefined>();
  const [treeAlarmType, setTreeAlarmType] = useState<string | undefined>();

  const [filterValues, setFilterValues] = useState<Record<string, any>>(() => {
    const vals: Record<string, any> = {};
    ['alarmTargetObj', 'responseDept', 'alarmPriority', 'confirmStatus', 'handleStatus', 'cancelStatus', 'businessTemplate', 'alarmType'].forEach((k) => {
      const v = searchParams.get(k);
      if (v) vals[k] = v;
    });
    return vals;
  });
  const [filters, setFilters] = useState<Record<string, any>>({});

  const [activeTab, setActiveTab] = useState<string>(searchParams.get('tab') ?? 'MY_PENDING');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailRecord, setDetailRecord] = useState<AlarmRecord | null>(null);

  const [handleOpen, setHandleOpen] = useState(false);
  const [handleTitle, setHandleTitle] = useState<'处理' | '忽略'>('处理');
  const [handleRecordIds, setHandleRecordIds] = useState<number[]>([]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t) setActiveTab(t);
    const b = searchParams.get('businessTemplate');
    const a = searchParams.get('alarmType');
    if (b) setTreeBusinessTemplate(b);
    if (a) setTreeAlarmType(a);
  }, []);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      if (activeTab === 'MY_PENDING' && item.confirmStatus !== '1') return false;
      if (activeTab === 'MY_COPY' && !item.ccUsers?.length) return false;
      if (activeTab === 'MY_COMPLETED' && !(item.confirmStatus === '2' && (item.handleStatus === '2' || item.handleStatus === '3'))) return false;
      const f = filters;
      if (f.businessTemplate && item.businessTemplate !== f.businessTemplate) return false;
      if (f.alarmType && item.alarmType !== f.alarmType) return false;
      if (f.alarmTargetObj && !item.alarmTargetObj.includes(f.alarmTargetObj)) return false;
      if (f.responseDept && item.responseDeptName !== f.responseDept) return false;
      if (f.alarmPriority && item.alarmPriority !== f.alarmPriority) return false;
      if (f.confirmStatus && item.confirmStatus !== f.confirmStatus) return false;
      if (f.handleStatus && item.handleStatus !== f.handleStatus) return false;
      if (f.cancelStatus && item.cancelStatus !== f.cancelStatus) return false;
      return true;
    });
  }, [data, activeTab, filters]);

  const handleTreeSelect = useCallback((businessTemplate: string, alarmType: string) => {
    setTreeBusinessTemplate(businessTemplate);
    setTreeAlarmType(alarmType);
    const newFV = { ...filterValues, businessTemplate, alarmType };
    setFilterValues(newFV);
    const clean: Record<string, any> = {};
    Object.entries(newFV).forEach(([k, v]) => {
      if (v !== undefined && v !== '') clean[k] = v;
    });
    setFilters(clean);
  }, [filterValues]);

  const handleSearch = useCallback(() => {
    const clean: Record<string, any> = {};
    const params: Record<string, string> = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        clean[k] = v;
        params[k] = String(v);
      }
    });
    params.tab = activeTab;
    setSearchParams(params, { replace: true });
    setFilters(clean);
  }, [filterValues, activeTab, setSearchParams]);

  const handleReset = useCallback(() => {
    setFilterValues({});
    setFilters({});
    setTreeBusinessTemplate(undefined);
    setTreeAlarmType(undefined);
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab);
    setSelectedRowKeys([]);
  }, []);

  const handleConfirm = useCallback((recordId: number) => {
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    setData((prev) => prev.map((item) =>
      item.recordId === recordId
        ? { ...item, confirmStatus: '2', confirmerName: '当前用户', confirmTime: now }
        : item));
    message.success('已确认');
  }, []);

  const openHandleModal = useCallback((recordIds: number[], title: '处理' | '忽略') => {
    setHandleRecordIds(recordIds);
    setHandleTitle(title);
    setHandleOpen(true);
  }, []);

  const submitHandle = useCallback((desc: string) => {
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
    const newStatus = handleTitle === '处理' ? '2' : '3';
    const statusName = handleTitle === '处理' ? '已处理' : '已忽略';
    setData((prev) => prev.map((item) =>
      handleRecordIds.includes(item.recordId)
        ? { ...item, handleStatus: newStatus as AlarmRecord['handleStatus'], handlerName: '当前用户', handleTime: now, handleDesc: desc, handleTimeLong: `${Math.floor(Math.random() * 30) + 1}分钟` }
        : item));
    message.success(`已${statusName} ${handleRecordIds.length} 条报警`);
    setHandleOpen(false);
    setHandleRecordIds([]);
    setSelectedRowKeys([]);
  }, [handleTitle, handleRecordIds]);

  const handleBatchConfirm = useCallback(() => {
    Modal.confirm({
      title: '批量确认',
      content: `确认将 ${selectedRowKeys.length} 条报警标记为已确认？`,
      onOk: () => {
        const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
        setData((prev) => prev.map((item) =>
          selectedRowKeys.includes(item.recordId)
            ? { ...item, confirmStatus: '2', confirmerName: '当前用户', confirmTime: now }
            : item));
        message.success(`已批量确认 ${selectedRowKeys.length} 条`);
        setSelectedRowKeys([]);
      },
    });
  }, [selectedRowKeys]);

  const handleBatchAction = useCallback((title: '处理' | '忽略') => {
    if (selectedRowKeys.length === 0) return;
    openHandleModal(selectedRowKeys as number[], title);
  }, [selectedRowKeys, openHandleModal]);

  const handleView = useCallback((record: AlarmRecord) => {
    setDetailRecord(record);
    setDetailOpen(true);
  }, []);

  const columns: ProColumns<AlarmRecord>[] = useMemo(() => [
    { title: '报警时间', dataIndex: 'alarmTime', width: 170 },
    { title: '报警类型', dataIndex: 'category', width: 200, ellipsis: true },
    { title: '报警对象', dataIndex: 'alarmTargetObj', width: 140 },
    { title: '报警内容', dataIndex: 'alarmContent', width: 200, ellipsis: true },
    {
      title: (<span>报警优先级 <Tooltip title="红=一级紧急 / 橙=二级重要 / 蓝=三级一般"><span style={{ color: '#999', cursor: 'help' }}>?</span></Tooltip></span>),
      dataIndex: 'alarmPriorityDesc', width: 140,
      render: (_, r) => <Tag color={r.alarmPriorityColor}>{r.alarmPriorityDesc}</Tag>,
    },
    { title: '责任部门', dataIndex: 'responseDeptName', width: 100 },
    {
      title: '确认状态', dataIndex: 'confirmStatus', width: 100,
      render: (_, r) => <Tag color={r.confirmStatus === '1' ? 'orange' : 'green'}>{confirmStatusMap[r.confirmStatus]}</Tag>,
    },
    {
      title: '确认人员', dataIndex: 'confirmerName', width: 160,
      render: (_, r) => r.confirmerName ? `${r.confirmerName} ${r.confirmTime?.slice(11, 19) ?? ''}` : '-',
    },
    {
      title: '处理状态', dataIndex: 'handleStatus', width: 100,
      render: (_, r) => <Tag color={r.handleStatus === '1' ? 'blue' : r.handleStatus === '2' ? 'green' : 'default'}>{handleStatusMap[r.handleStatus]}</Tag>,
    },
    {
      title: '处理人员', dataIndex: 'handlerName', width: 160,
      render: (_, r) => r.handlerName ? `${r.handlerName} ${r.handleTime?.slice(11, 19) ?? ''}` : '-',
    },
    { title: '处理时长', dataIndex: 'handleTimeLong', width: 100 },
    {
      title: '消警状态', dataIndex: 'cancelStatus', width: 100,
      render: (_, r) => <Tag color={r.cancelStatus === '1' ? 'blue' : 'green'}>{cancelStatusMap[r.cancelStatus]}</Tag>,
    },
    { title: '自动消警时间', dataIndex: 'cancelTime', width: 170 },
    {
      title: '操作', width: 200, fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          {activeTab === 'MY_PENDING' && r.confirmStatus === '1' && (
            <a key="confirm" onClick={() => handleConfirm(r.recordId)}>确认</a>
          )}
          {activeTab === 'MY_PENDING' && r.handleStatus === '1' && (
            <a key="handle" onClick={() => openHandleModal([r.recordId], '处理')}>处理</a>
          )}
          {activeTab === 'MY_PENDING' && r.handleStatus === '1' && (
            <a key="ignore" style={{ color: '#ff4d4f' }} onClick={() => openHandleModal([r.recordId], '忽略')}>忽略</a>
          )}
          <a key="view" onClick={() => handleView(r)}>查看</a>
        </Space>
      ),
    },
  ], [activeTab, handleConfirm, openHandleModal, handleView]);

  return (
    <PageContainer>
      <div style={{ display: 'flex', gap: 16, alignItems: 'stretch' }}>
        <div style={{ width: 240, flexShrink: 0, display: 'flex' }}>
          <AlarmTree onSelect={handleTreeSelect} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <FilterBar>
            <Row gutter={[12, 8]}>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>报警对象</div>
                <Input allowClear placeholder="请输入" value={filterValues.alarmTargetObj} onChange={(e) => setFilterValues((p) => ({ ...p, alarmTargetObj: e.target.value || undefined }))} />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>报警时间</div>
                <DatePicker style={{ width: '100%' }} value={filterValues.alarmTime ? dayjs(filterValues.alarmTime) : undefined} onChange={(d) => setFilterValues((p) => ({ ...p, alarmTime: d?.format('YYYY-MM-DD') }))} />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>报警优先级</div>
                <Select allowClear placeholder="全部" style={{ width: '100%' }} value={filterValues.alarmPriority} onChange={(v) => setFilterValues((p) => ({ ...p, alarmPriority: v }))} options={priorityOptions} />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>确认状态</div>
                <Select allowClear placeholder="全部" style={{ width: '100%' }} value={filterValues.confirmStatus} onChange={(v) => setFilterValues((p) => ({ ...p, confirmStatus: v }))} options={confirmOptions} />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>处理状态</div>
                <Select allowClear placeholder="全部" style={{ width: '100%' }} value={filterValues.handleStatus} onChange={(v) => setFilterValues((p) => ({ ...p, handleStatus: v }))} options={handleOptions} />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>消警状态</div>
                <Select allowClear placeholder="全部" style={{ width: '100%' }} value={filterValues.cancelStatus} onChange={(v) => setFilterValues((p) => ({ ...p, cancelStatus: v }))} options={cancelOptions} />
              </Col>
              <Col span={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}>
                <Space>
                  <Button type="primary" onClick={handleSearch}>查询</Button>
                  <Button onClick={handleReset}>重置</Button>
                </Space>
              </Col>
            </Row>
          </FilterBar>

          <div style={{ background: '#fff', borderRadius: 6, padding: '16px 16px 0' }}>
            <Tabs
              activeKey={activeTab}
              onChange={handleTabChange}
              type="card"
              style={{ marginBottom: 0 }}
              items={Object.entries(tabMap).map(([key, label]) => ({ key, label }))}
            />
            <CommonTable<AlarmRecord>
              className="alarm-center-table"
              rowKey="recordId"
              columns={columns}
              dataSource={filteredData}
              search={false}
              scroll={{ x: 1800, y: 440 }}
              pagination={{ defaultPageSize: 10, showSizeChanger: true }}
              rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }}
              locale={{ emptyText: '暂无报警记录' }}
              toolBarRender={() => [
                <Button key="bc" disabled={selectedRowKeys.length === 0} onClick={handleBatchConfirm}>批量确认</Button>,
                <Button key="bh" disabled={selectedRowKeys.length === 0} onClick={() => handleBatchAction('处理')}>批量处理</Button>,
                <Button key="bi" disabled={selectedRowKeys.length === 0} danger onClick={() => handleBatchAction('忽略')}>批量忽略</Button>,
                <Button key="ex" onClick={() => message.info('导出功能（Demo）')}>导出</Button>,
              ]}
            />
          </div>

          {selectedRowKeys.length > 0 && (
            <FooterToolbar>
              <span>已选 {selectedRowKeys.length} 条</span>
            </FooterToolbar>
          )}
        </div>
      </div>

      <AlarmDetailModal open={detailOpen} record={detailRecord} onClose={() => setDetailOpen(false)} />
      <HandleModal open={handleOpen} title={handleTitle} onFinish={submitHandle} onCancel={() => setHandleOpen(false)} />
    </PageContainer>
  );
}
