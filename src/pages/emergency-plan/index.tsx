import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer } from '@ant-design/pro-components';
import { CommonTable } from '@/components';
import { useLocation } from '@umijs/max';
import { Anchor, Button, Col, Input, Modal, Row, Select, Space } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isPrdPreviewLocation } from '@/utils/prdPreview';
import { usePrdAnchor } from '@/hooks/usePrdAnchor';
import type { EmergencyPlanBase, PlanFullData } from './data.d';
import {
  planLevelMap,
  planReviewedStateMap,
  planTypeMap,
  reviseStateMap,
} from './constants';
import { useFileCrud } from '@/hooks/useFileCrud';
import PlanEditModal from './components/PlanEditModal';
import './index.less';

const planTypeOptions = Object.entries(planTypeMap).map(([k, v]) => ({ value: k, label: v }));
const planLevelOptions = Object.entries(planLevelMap).map(([k, v]) => ({ value: k, label: v }));
const planStatusOptions = Object.entries(planReviewedStateMap).map(([k, v]) => ({ value: k, label: v }));
const PREVIEW_LIST_TITLE = '菜单入口：平台功能 / 应急预案';
const CREATE_ENTRY_TITLE = '触发入口：点击「新增预案」弹出';
const VIEW_ENTRY_TITLE = '触发入口：点击列表操作列「查看」弹出';
const EDIT_ENTRY_TITLE = '触发入口：点击列表操作列「编辑」弹出';

const EmergencyPlanList: React.FC = () => {
  const { pathname, search } = useLocation();
  const actionRef = useRef<ActionType | null>(null);
  const hasInitializedPreview = useRef(false);
  const isAdmin = false;
  const isPrdPreview = useMemo(() => isPrdPreviewLocation(pathname, search), [pathname, search]);

  const { data: plans, loading, save, remove } = useFileCrud<PlanFullData>('/api/emergency-plans', (item) => item.base.id);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editPlanId, setEditPlanId] = useState<string | null>(null);
  const [editReadonly, setEditReadonly] = useState(false);
  const [editEntryTitle, setEditEntryTitle] = useState(CREATE_ENTRY_TITLE);

  // ── 筛选 ──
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

  const filteredData = useMemo(() => {
    const { planName, planType, planLevel, planStatus } = filters;
    return plans.filter((item) => {
      if (planName && !item.base.planName.includes(planName)) return false;
      if (planType && item.base.planType !== planType) return false;
      if (planLevel && item.base.planLevel !== planLevel) return false;
      if (planStatus && item.base.planReviewedState !== planStatus) return false;
      return true;
    });
  }, [plans, filters]);

  // ── 编辑 / 删除 ──

  const openEdit = useCallback((planId: string, readonly = false) => {
    setEditPlanId(planId);
    setEditReadonly(readonly);
    setEditEntryTitle(readonly ? VIEW_ENTRY_TITLE : EDIT_ENTRY_TITLE);
    setEditModalOpen(true);
  }, []);

  const openCreate = useCallback(() => {
    setEditPlanId(null);
    setEditReadonly(false);
    setEditEntryTitle(CREATE_ENTRY_TITLE);
    setEditModalOpen(true);
  }, []);

  useEffect(() => {
    if (!isPrdPreview || hasInitializedPreview.current) {
      return;
    }

    hasInitializedPreview.current = true;
    openCreate();
  }, [isPrdPreview, openCreate]);

  const handleDelete = (plan: PlanFullData) => {
    Modal.confirm({
      title: '确认删除',
      content: `删除预案「${plan.base.planName}」将同时删除其下所有关联数据（预案结构、应急机构、流程、措施、疏散路线、评估记录），确定继续？`,
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        await remove(plan.base.id);
      },
    });
  };

  const handleSave = async (data: PlanFullData) => {
    await save(data);
  };

  const columns: ProColumns<PlanFullData>[] = [
    {
      title: '预案名称',
      dataIndex: ['base', 'planName'],
      ellipsis: true,
      width: 220,
    },
    {
      title: '预案类别',
      dataIndex: ['base', 'planType'],
      width: 140,
      render: (_, r) => planTypeMap[r.base.planType] || '-',
    },
    {
      title: '预案等级',
      dataIndex: ['base', 'planLevel'],
      width: 140,
      render: (_, r) => planLevelMap[r.base.planLevel] || '-',
    },
    {
      title: '评估状态',
      dataIndex: ['base', 'planReviewedState'],
      width: 100,
      render: (_, r) => {
        const label = planReviewedStateMap[r.base.planReviewedState] || '-';
        return r.base.planReviewedState === '2' ? (
          <span style={{ color: '#ff4d4f' }}>{label}</span>
        ) : (
          label
        );
      },
    },
    {
      title: '修订状态',
      dataIndex: ['base', 'reviseState'],
      width: 100,
      render: (_, r) => reviseStateMap[r.base.reviseState] || '-',
    },
    {
      title: '最近评估日期',
      dataIndex: ['base', 'reviewedRecentlyDate'],
      width: 130,
    },
    {
      title: '操作',
      width: isAdmin ? 80 : 200,
      fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <a onClick={() => openEdit(r.base.id, true)}>查看</a>
          {!isAdmin && (
            <>
              <a onClick={() => openEdit(r.base.id, false)}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => handleDelete(r)}>删除</a>
            </>
          )}
        </Space>
      ),
    },
  ];
  const { anchorItems, handleAnchorClick } = usePrdAnchor({ containerId: 'list-area' });

  const pageContent = (
    <div data-prd-container="list-area" style={{ position: 'relative' }}>
      {anchorItems.length > 0 && (
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          zIndex: 10,
          background: '#fff',
          borderRadius: '6px',
          padding: '4px 0',
        }}>
          <Anchor
            affix={false}
            items={anchorItems}
            onClick={(e, link) => {
              e.preventDefault();
              handleAnchorClick(link.href.replace(/^#prd-/, ''));
            }}
          />
        </div>
      )}
      {isPrdPreview && (
        <div
          style={{
            marginBottom: 12,
            padding: '4px 2px',
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: 20,
              fontWeight: 600,
              lineHeight: 1.4,
              color: 'rgba(0,0,0,0.88)',
            }}
          >
            {PREVIEW_LIST_TITLE}
          </h1>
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
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>预案名称</div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.planName ?? ''}
              onChange={(e) => handleFilterChange('planName', e.target.value || undefined)}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>预案类型</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.planType}
              onChange={(v) => handleFilterChange('planType', v)}
              options={planTypeOptions}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>预案级别</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.planLevel}
              onChange={(v) => handleFilterChange('planLevel', v)}
              options={planLevelOptions}
            />
          </Col>
          <Col span={6}>
            <div style={{ marginBottom: 4, fontSize: 13, color: 'rgba(0,0,0,0.65)' }}>评估状态</div>
            <Select
              placeholder="全部"
              allowClear
              style={{ width: '100%' }}
              value={filterValues.planStatus}
              onChange={(v) => handleFilterChange('planStatus', v)}
              options={planStatusOptions}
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

      <CommonTable<PlanFullData>
        data-prd-anchor="plan-table"
        headerTitle="应急预案列表"
        onActionRef={(ref) => {
          actionRef.current = ref.current ?? null;
        }}
        rowKey={(r) => r.base.id}
        search={false}
        dataSource={filteredData}
        columns={columns}
        toolBarRender={() =>
          isAdmin
            ? []
            : [
                <Button data-prd-anchor="action-buttons" key="add" type="primary" onClick={openCreate}>
                  新增预案
                </Button>,
              ]
        }
        pagination={{ pageSize: 10 }}
        scroll={{ x: 1100 }}
        locale={{
          emptyText: '暂无应急预案，请联系管理员',
        }}
      />

      <PlanEditModal
        open={editModalOpen}
        planId={editPlanId}
        readonly={editReadonly}
        previewMode={isPrdPreview}
        entryTitle={editEntryTitle}
        plans={plans}
        onClose={() => setEditModalOpen(false)}
        onSave={handleSave}
      />

      <div data-prd-anchor="business-rules" style={{ padding: '4px 0', fontSize: 12, color: '#999' }}>
        业务规则：按钮权限控制、版本流转约束、驳回理由校验等见 PRD
      </div>
      <div data-prd-anchor="exceptions" style={{ padding: '4px 0', fontSize: 12, color: '#999' }}>
        异常处理：审批超时升级提醒、并发编辑冲突提示、误操作二次确认等见 PRD
      </div>
      <span data-prd-anchor="exceptions" style={{ display: 'none' }} />
    </div>
  );

  if (isPrdPreview) {
    return <div style={{ minHeight: '100vh', padding: 12, background: '#f5f7fa' }}>{pageContent}</div>;
  }

  return <PageContainer>{pageContent}</PageContainer>;
};

export default EmergencyPlanList;
