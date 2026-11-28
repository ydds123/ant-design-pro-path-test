import type { ProColumns } from '@ant-design/pro-components';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Col,
  Input,
  message,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import dayjs from 'dayjs';
import React, { useCallback, useMemo, useState } from 'react';
import { CommonTable } from '@/components';
import DetectionUnitModal from './components/DetectionUnitModal';
import GasEditModal from './components/GasEditModal';
import {
  GAS_TYPE_COLOR,
  GAS_TYPE_LABEL,
  SELECTABLE_GAS_TYPE_OPTIONS,
} from './constants';
import type { GasAnalysisItem, GasFilters, GasType } from './data.d';
import {
  buildGasSummary,
  collectConfigIssues,
  filterGases,
  sortGasTypes,
} from './helpers';
import { useDetectionUnits } from './useDetectionUnits';
import { useGasLibrary } from './useGasLibrary';
import {
  buildExportMeta,
  downloadGasXlsx,
  parseGasImportRows,
  readGasWorkbook,
} from './xlsx';
import './index.less';

const { Text } = Typography;

const emptyFilters: GasFilters = { keyword: '', types: [] };

const GasAnalysisLibraryPage: React.FC = () => {
  const { items, loading, localOnly, saveGas, removeGas } = useGasLibrary();
  const { units, saveUnits } = useDetectionUnits();
  const [messageApi, contextHolder] = message.useMessage();

  // ── 筛选：输入值与生效条件分离，点「查询」才生效 ──
  const [filterValues, setFilterValues] = useState<GasFilters>(emptyFilters);
  const [filters, setFilters] = useState<GasFilters>(emptyFilters);

  // 新增 / 编辑 / 查看共用一个弹窗
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGas, setEditingGas] = useState<GasAnalysisItem | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [unitModalOpen, setUnitModalOpen] = useState(false);

  const dataSource = useMemo(
    () => filterGases(items, filters),
    [items, filters],
  );

  const handleQuery = useCallback(() => {
    setFilters({
      keyword: filterValues.keyword.trim(),
      types: filterValues.types,
    });
  }, [filterValues]);

  const handleReset = useCallback(() => {
    setFilterValues(emptyFilters);
    setFilters(emptyFilters);
  }, []);

  const openCreate = useCallback(() => {
    setEditingGas(null);
    setReadonly(false);
    setModalOpen(true);
  }, []);

  const openEdit = useCallback((record: GasAnalysisItem) => {
    setEditingGas(record);
    setReadonly(false);
    setModalOpen(true);
  }, []);

  const openView = useCallback((record: GasAnalysisItem) => {
    setEditingGas(record);
    setReadonly(true);
    setModalOpen(true);
  }, []);

  const handleSubmit = useCallback(
    async (values: GasAnalysisItem) => {
      const isNew = !values.id;
      setSaving(true);
      try {
        await saveGas(
          {
            ...values,
            id: values.id || `gas-${Date.now().toString(36)}`,
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
          },
          isNew,
        );
        messageApi.success(isNew ? '已新增气体配置' : '已保存气体配置');
        setModalOpen(false);
      } catch {
        messageApi.error('保存失败，请稍后重试');
      } finally {
        setSaving(false);
      }
    },
    [messageApi, saveGas],
  );

  const handleDelete = useCallback(
    async (record: GasAnalysisItem) => {
      try {
        await removeGas(record.id);
        messageApi.success('已删除');
      } catch {
        messageApi.error('删除失败，请稍后重试');
      }
    },
    [messageApi, removeGas],
  );

  /** 导出当前筛选结果：列与列表一致，另附一张说明表 */
  const handleExport = useCallback(async () => {
    if (dataSource.length === 0) {
      messageApi.warning('当前没有可导出的数据');
      return;
    }
    setExporting(true);
    try {
      await downloadGasXlsx({
        filename: `气体分析库_${dayjs().format('YYYYMMDD_HHmm')}.xlsx`,
        rows: dataSource,
        meta: buildExportMeta(filters, dataSource.length, units),
        units,
      });
      messageApi.success(`已导出 ${dataSource.length} 条气体配置`);
    } catch {
      messageApi.error('导出失败，请重试');
    } finally {
      setExporting(false);
    }
  }, [dataSource, filters, messageApi, units]);

  /** 导入：按「气体名称」匹配已有记录，命中则更新，否则新增 */
  const handleImport = useCallback(
    async (file: File) => {
      setImporting(true);
      try {
        const rows = await readGasWorkbook(file);
        const { items: parsed, errors } = parseGasImportRows(
          rows,
          () =>
            `gas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        );
        if (parsed.length === 0) {
          messageApi.error(
            errors.length > 0
              ? `导入失败：${errors[0]}`
              : '文件里没有可导入的数据',
          );
          return;
        }
        let created = 0;
        let updated = 0;
        for (const item of parsed) {
          const exists = items.find((record) => record.name === item.name);
          const record: GasAnalysisItem = {
            ...item,
            id: exists?.id ?? item.id,
            updatedAt: dayjs().format('YYYY-MM-DD HH:mm'),
          };
          await saveGas(record, !exists);
          if (exists) updated += 1;
          else created += 1;
        }
        messageApi.success(
          `导入完成：新增 ${created} 条，更新 ${updated} 条${
            errors.length > 0 ? `，跳过 ${errors.length} 行` : ''
          }`,
        );
        if (errors.length > 0) {
          messageApi.warning(errors.slice(0, 3).join('；'));
        }
      } catch {
        messageApi.error('导入失败，请确认文件格式');
      } finally {
        setImporting(false);
      }
    },
    [items, messageApi, saveGas],
  );

  const columns: ProColumns<GasAnalysisItem>[] = [
    {
      title: '气体名称',
      dataIndex: 'name',
      width: 180,
      render: (_, record) => {
        const issues = collectConfigIssues(record);
        return (
          <Space size={6} wrap>
            <a onClick={() => openView(record)}>{record.name}</a>
            {issues.length > 0 ? (
              <Tooltip title={`待完善：${issues.join('；')}`}>
                <Tag color="warning">待完善 {issues.length}</Tag>
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: 'CAS号',
      dataIndex: 'casNo',
      width: 130,
      render: (_, record) =>
        record.casNo ? (
          <span className="gas-analysis-number">{record.casNo}</span>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: '气体类型',
      dataIndex: 'types',
      width: 170,
      render: (_, record) => (
        <Space size={4} wrap>
          {sortGasTypes(record.types).map((type) => (
            <Tag key={type} color={GAS_TYPE_COLOR[type]}>
              {GAS_TYPE_LABEL[type]}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '判定依据配置',
      dataIndex: 'summary',
      tooltip:
        '按判断区块展示：可燃判断给爆炸上下限、有毒判断给职业接触限值、氧气判断给氧含量区间（填了富氧上限时在同一行说明）；区间用 4≤数值≤75 %VOL 的写法。',
      render: (_, record) => {
        const lines = buildGasSummary(record, units);
        return (
          <Space vertical size={2}>
            {lines.map((line) => (
              <div className="gas-analysis-summary-line" key={line.key}>
                <Text type="secondary">{line.label}</Text>
                <Text className="gas-analysis-summary-text">{line.text}</Text>
              </div>
            ))}
          </Space>
        );
      },
    },
    {
      title: '最近更新时间',
      dataIndex: 'updatedAt',
      width: 150,
      render: (_, record) =>
        record.updatedAt ? (
          <Text className="gas-analysis-number">{record.updatedAt}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: '操作',
      key: 'option',
      valueType: 'option',
      width: 180,
      fixed: 'right',
      render: (_, record) => [
        <a key="view" onClick={() => openView(record)}>
          查看
        </a>,
        <a key="edit" onClick={() => openEdit(record)}>
          编辑
        </a>,
        <Popconfirm
          key="delete"
          title="确认删除？"
          description={`删除「${record.name}」后，使用该判定依据的作业票将失去对应规则。`}
          okText="确认删除"
          okButtonProps={{ danger: true }}
          cancelText="取消"
          onConfirm={() => handleDelete(record)}
        >
          <Button type="link" danger size="small">
            删除
          </Button>
        </Popconfirm>,
      ],
    },
  ];

  const typeOptions = SELECTABLE_GAS_TYPE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
  }));

  return (
    <PageContainer className="gas-analysis-library-page">
      {contextHolder}

      {localOnly ? (
        <Alert
          type="warning"
          showIcon
          className="gas-analysis-library-local-tip"
          title="未连接保存接口，当前使用本地演示数据"
          description="表单交互与校验逻辑完全可用；保存、删除只在本次会话内生效。"
        />
      ) : null}

      {/* ── 筛选栏 ── */}
      <div className="gas-analysis-library-filter">
        <Row gutter={[12, 8]}>
          <Col span={6}>
            <div className="gas-analysis-library-filter-label">
              气体名称 / CAS号
            </div>
            <Input
              placeholder="请输入"
              allowClear
              value={filterValues.keyword}
              onChange={(event) =>
                setFilterValues((prev) => ({
                  ...prev,
                  keyword: event.target.value,
                }))
              }
              onPressEnter={handleQuery}
            />
          </Col>
          <Col span={6}>
            <div className="gas-analysis-library-filter-label">气体类型</div>
            <Select
              placeholder="全部"
              allowClear
              mode="multiple"
              maxTagCount={2}
              style={{ width: '100%' }}
              value={filterValues.types}
              onChange={(types: GasType[]) =>
                setFilterValues((prev) => ({ ...prev, types }))
              }
              options={typeOptions}
            />
          </Col>
          <Col
            span={6}
            style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 22 }}
          >
            <Space>
              <Button type="primary" onClick={handleQuery}>
                查询
              </Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </div>

      <CommonTable<GasAnalysisItem>
        rowKey="id"
        headerTitle={
          <Space>
            <Button type="primary" onClick={openCreate}>
              新增气体
            </Button>
            <Upload
              accept=".xlsx,.xls"
              showUploadList={false}
              beforeUpload={(file) => {
                void handleImport(file);
                return false;
              }}
            >
              <Button loading={importing}>导入</Button>
            </Upload>
            <Button loading={exporting} onClick={handleExport}>
              导出
            </Button>
            <Button onClick={() => setUnitModalOpen(true)}>检测单位配置</Button>
          </Space>
        }
        search={false}
        loading={loading}
        columns={columns}
        dataSource={dataSource}
        scroll={{ x: 1100 }}
        pagination={{ pageSize: 10, showSizeChanger: false }}
      />

      <GasEditModal
        open={modalOpen}
        gas={editingGas}
        units={units}
        readonly={readonly}
        saving={saving}
        onCancel={() => setModalOpen(false)}
        onSubmit={handleSubmit}
      />

      <DetectionUnitModal
        open={unitModalOpen}
        units={units}
        onCancel={() => setUnitModalOpen(false)}
        onSubmit={(next) => {
          saveUnits(next);
          setUnitModalOpen(false);
          messageApi.success('已保存检测单位配置');
        }}
      />
    </PageContainer>
  );
};

export default GasAnalysisLibraryPage;
