import {
  InfoCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import { Button, Card, Empty, Pagination, Table, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { fieldName, refKey } from '../../engine/rules/listColumns';
import type { FilterValue } from '../../engine/serviceContract';
import type { ListColumn } from '../../engine/types';
import { FilterControl } from '../../shared/filters/FilterControl';
import { filterSpecOf } from '../../shared/filters/filterSpec';
import { useFillHeight } from '../layout';
import { useWorkbench } from '../WorkbenchContext';
import CategoryPreview from './CategoryPreview';

const EMPTY_TEXT = '当前分类下暂无数据，请调整筛选条件或切换其他分类';
const NO_COLUMN_FILTER_TEXT = '请先配置列表数据，再设置筛选条件';
const NO_FILTER_TEXT = '暂无筛选条件';
const NO_COLUMN_DESC = '请点击右上角【设置】配置列表数据';

const LABEL_STYLE = {
  color: '#595959',
  fontSize: 12,
  marginBottom: 4,
};

const ROW_OP_LABEL: Record<'view' | 'edit' | 'delete', string> = {
  view: '查看',
  edit: '编辑',
  delete: '删除',
};

interface PreviewRow {
  key: string;
}

interface ListPreviewProps {
  onOpenSettings(): void;
  onOpenCategorySettings(): void;
}

/** 画布预览（PRD 3.4「确定后回到画布预览」）：左侧分类树，右侧筛选区 + 列表区，不展示业务数据。 */
export default function ListPreview({
  onOpenSettings,
  onOpenCategorySettings,
}: ListPreviewProps) {
  const { snapshot } = useWorkbench();
  const { list, form } = snapshot;
  const fill = useFillHeight<HTMLDivElement>();
  const [filters, setFilters] = useState<
    Record<string, FilterValue | undefined>
  >({});

  const filterableColumns = list.columns.filter(
    (column) =>
      column.filterable && filterSpecOf(column.ref, form).kind !== 'none',
  );

  // 列被删除或取消筛选后，丢弃该条件已输入的值，避免重新加回时旧值残留。
  useEffect(() => {
    const active = new Set(
      list.columns
        .filter(
          (column) =>
            column.filterable && filterSpecOf(column.ref, form).kind !== 'none',
        )
        .map((column) => refKey(column.ref)),
    );
    setFilters((previous) => {
      const keys = Object.keys(previous);
      if (keys.every((key) => active.has(key))) {
        return previous;
      }
      const next: Record<string, FilterValue | undefined> = {};
      for (const key of keys) {
        if (active.has(key)) {
          next[key] = previous[key];
        }
      }
      return next;
    });
  }, [list.columns, form]);

  const tableColumns: TableColumnsType<PreviewRow> = list.columns.map(
    (column, index) => ({
      key: refKey(column.ref),
      title: fieldName(column.ref, form),
      width: Number.isInteger(column.width) ? column.width : undefined,
      fixed: list.fixFirstColumn && index === 0 ? 'left' : undefined,
      render: () => null,
    }),
  );

  const enabledRowOps = list.rowOps.filter((op) => op.enabled);
  if (enabledRowOps.length > 0) {
    tableColumns.push({
      key: '__rowOps',
      title: '操作',
      width: 160,
      fixed: 'right',
      render: () => (
        <span>
          {enabledRowOps.map((op) => (
            <Button key={op.key} type="link" size="small" disabled>
              {ROW_OP_LABEL[op.key]}
            </Button>
          ))}
        </span>
      ),
    });
  }

  const scrollWidth = tableColumns.reduce(
    (total, column) => total + Number(column.width ?? 0),
    0,
  );

  const enabledToolbarOps = list.toolbarOps.filter((op) => op.enabled);

  const renderFilterBody = () => {
    if (list.columns.length === 0) {
      return <CenterHint text={NO_COLUMN_FILTER_TEXT} />;
    }
    if (filterableColumns.length === 0) {
      return <CenterHint text={NO_FILTER_TEXT} />;
    }
    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: '12px 16px',
        }}
      >
        {filterableColumns.map((column: ListColumn) => {
          const key = refKey(column.ref);
          const spec = filterSpecOf(column.ref, form);
          const controlId = `lc-preview-filter-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
          const labelId = `${controlId}-label`;
          const composite =
            spec.kind === 'dateRange' || spec.kind === 'dateTimeRange';
          return (
            <div
              key={key}
              style={{
                flex: '1 1 200px',
                minWidth: 180,
                maxWidth: 340,
              }}
            >
              <label
                id={labelId}
                htmlFor={composite ? undefined : controlId}
                style={{ ...LABEL_STYLE, display: 'block' }}
              >
                {spec.label}
              </label>
              <FilterControl
                spec={spec}
                form={form}
                controlId={composite ? undefined : controlId}
                labelledBy={labelId}
                value={filters[key]}
                onChange={(value) => {
                  setFilters((previous) => ({ ...previous, [key]: value }));
                }}
              />
            </div>
          );
        })}
        <div style={{ marginInlineStart: 'auto', display: 'flex', gap: 8 }}>
          <Button type="primary" icon={<SearchOutlined />} disabled>
            查询
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => setFilters({})}>
            重置
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={fill.ref}
      style={{
        display: 'flex',
        alignItems: 'stretch',
        gap: 16,
        height: fill.height,
        minHeight: 0,
      }}
    >
      <Card
        title="分类树"
        style={{
          flex: '0 0 280px',
          width: 280,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}
        styles={{
          header: { padding: '0 16px', minHeight: 44 },
          body: {
            flex: 1,
            minHeight: 0,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
          },
        }}
        extra={
          <Button icon={<SettingOutlined />} onClick={onOpenCategorySettings}>
            分类树设置
          </Button>
        }
      >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            paddingRight: 4,
          }}
        >
          <CategoryPreview />
        </div>
      </Card>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        <Tag
          icon={<InfoCircleOutlined />}
          color="blue"
          style={{
            position: 'absolute',
            top: 14,
            right: 16,
            zIndex: 2,
            marginInlineEnd: 0,
            pointerEvents: 'none',
          }}
        >
          预览不展示业务数据，预览中的按钮不可操作
        </Tag>
        <Card
          title="筛选查询"
          style={{ flex: '0 0 auto', marginBottom: 12 }}
          styles={{
            header: { padding: '0 16px', minHeight: 44 },
            body: { padding: '12px 16px' },
          }}
        >
          {renderFilterBody()}
        </Card>
        <Card
          title="列表数据"
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
          styles={{
            header: { padding: '0 16px', minHeight: 44 },
            body: {
              flex: 1,
              minHeight: 0,
              padding: '12px 16px',
              overflow: 'auto',
              display: 'flex',
              flexDirection: 'column',
            },
          }}
          extra={
            <Button icon={<SettingOutlined />} onClick={onOpenSettings}>
              列表设置
            </Button>
          }
        >
          {list.columns.length === 0 ? (
            <Empty description={NO_COLUMN_DESC} />
          ) : (
            <>
              {enabledToolbarOps.length > 0 ? (
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  {enabledToolbarOps.map((op) =>
                    op.key === 'add' ? (
                      <Button
                        key={op.key}
                        type="primary"
                        icon={<PlusOutlined />}
                        disabled
                      >
                        新增
                      </Button>
                    ) : (
                      <Button key={op.key} disabled>
                        表单批量操作
                      </Button>
                    ),
                  )}
                </div>
              ) : null}
              <Table<PreviewRow>
                rowKey="key"
                size="small"
                dataSource={[]}
                columns={tableColumns}
                pagination={false}
                scroll={{ x: scrollWidth }}
                locale={{ emptyText: EMPTY_TEXT }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 12,
                }}
              >
                <span>共 0 条</span>
                <Pagination
                  total={0}
                  pageSize={list.pageSize}
                  disabled
                  showSizeChanger
                  pageSizeOptions={[10, 20, 50, 100]}
                />
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function CenterHint({ text }: { text: string }) {
  return (
    <div
      style={{
        textAlign: 'center',
        color: '#595959',
        padding: '16px 0',
      }}
    >
      {text}
    </div>
  );
}
