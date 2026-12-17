import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import {
  Button,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  type TableProps,
  Tooltip,
} from 'antd';
import { useEffect, useState } from 'react';
import { DETAIL_COLUMN_TYPES } from '../../../engine/constants';
import {
  DETAIL_APP_POSITION_LABELS,
  DETAIL_COLUMN_NAME_MAX,
  DETAIL_COLUMN_TYPE_LABELS,
  validateDetailColumns,
} from '../../../engine/rules/detailTable';
import { ledgerService } from '../../../engine/service';
import type { DetailColumn, ID, OptionSource } from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { ERROR_STYLE, HINT_STYLE } from './CommonProps';

export interface DetailHeaderModalProps {
  open: boolean;
  /** 字段当前的全部列（含已移除列）。 */
  columns: DetailColumn[];
  /** 当前正式版里已有的列 id：移除时标记 removed，类型不可改。 */
  publishedColumnIds: ID[];
  onCancel(): void;
  /** 确认后的全部列：未移除列 + 标记 removed=true 的已发布列。 */
  onConfirm(columns: DetailColumn[]): void;
}

let columnSequence = 0;

function createColumnId(): ID {
  columnSequence += 1;
  return `dc-${columnSequence}-${Date.now().toString(36)}`;
}

function newColumn(): DetailColumn {
  return {
    id: createColumnId(),
    name: '',
    type: 'text',
    sourceId: undefined,
    appPosition: 'detail',
    required: false,
    editable: true,
    batchEditable: false,
    removed: false,
  };
}

const SOURCE_PLACEHOLDER = <span style={HINT_STYLE}>暂无可选项</span>;

/** 表头配置弹窗（PRD 5.6，原型 rId230）。 */
export default function DetailHeaderModal({
  open,
  columns,
  publishedColumnIds,
  onCancel,
  onConfirm,
}: DetailHeaderModalProps) {
  const [rows, setRows] = useState<DetailColumn[]>([]);
  const [removedRows, setRemovedRows] = useState<DetailColumn[]>([]);
  const [errors, setErrors] = useState<Record<ID, string>>({});
  const [focusColumnId, setFocusColumnId] = useState<ID | null>(null);

  const sourcesReq = useServiceRequest<OptionSource[]>(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );

  // 新增列后把该行滚到可视区域，并聚焦列名输入（F-27）。
  useEffect(() => {
    if (!focusColumnId) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document
        .querySelector(`[data-row-key="${focusColumnId}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusColumnId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setRows(columns.filter((column) => !column.removed));
    setRemovedRows(columns.filter((column) => column.removed));
    setErrors({});
  }, [open, columns]);

  const publishedIds = new Set(publishedColumnIds);
  const candidates = (sourcesReq.data ?? []).filter(
    (source) => source.enabled && source.selectMode === 'single',
  );

  const update = (id: ID, mutator: (column: DetailColumn) => void) => {
    setRows((previous) =>
      previous.map((column) => {
        if (column.id !== id) {
          return column;
        }
        const next = { ...column };
        mutator(next);
        return next;
      }),
    );
  };

  const move = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= rows.length) {
      return;
    }
    setRows((previous) => {
      const next = previous.slice();
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const remove = (column: DetailColumn) => {
    setRows((previous) => previous.filter((item) => item.id !== column.id));
    if (publishedIds.has(column.id)) {
      setRemovedRows((previous) => [...previous, { ...column, removed: true }]);
    }
  };

  const handleConfirm = () => {
    const nextErrors = validateDetailColumns(rows);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    onConfirm([
      ...rows.map((column) => ({ ...column, removed: false })),
      ...removedRows,
    ]);
  };

  const sourceCell = (column: DetailColumn) => {
    if (column.type !== 'select') {
      return <span style={HINT_STYLE}>—</span>;
    }
    if (sourcesReq.loading) {
      return <span style={HINT_STYLE}>正在加载…</span>;
    }
    if (sourcesReq.error) {
      return (
        <Space size={4}>
          <span style={ERROR_STYLE}>加载失败，请重新加载</span>
          <Button type="link" size="small" onClick={sourcesReq.reload}>
            重新加载
          </Button>
        </Space>
      );
    }
    if (candidates.length === 0) {
      return SOURCE_PLACEHOLDER;
    }
    return (
      <Select
        size="small"
        style={{ width: '100%' }}
        allowClear
        placeholder="请选择选项来源"
        value={column.sourceId}
        options={candidates.map((source) => ({
          label: source.name,
          value: source.id,
        }))}
        onChange={(value) => {
          update(column.id, (target) => {
            target.sourceId = value;
          });
        }}
      />
    );
  };

  const tableColumns: TableProps<DetailColumn>['columns'] = [
    {
      title: '列名',
      dataIndex: 'name',
      width: '19%',
      render: (_value, column) => (
        <div>
          <Input
            size="small"
            autoFocus={column.id === focusColumnId}
            value={column.name}
            maxLength={DETAIL_COLUMN_NAME_MAX + 10}
            placeholder="请输入列名"
            status={errors[column.id] ? 'error' : undefined}
            onChange={(event) => {
              const value = event.target.value;
              update(column.id, (target) => {
                target.name = value;
              });
            }}
          />
          {errors[column.id] ? (
            <div style={ERROR_STYLE}>{errors[column.id]}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: '列类型',
      dataIndex: 'type',
      width: '13%',
      render: (_value, column) => {
        const select = (
          <Select
            size="small"
            style={{ width: '100%' }}
            value={column.type}
            disabled={publishedIds.has(column.id)}
            options={DETAIL_COLUMN_TYPES.map((type) => ({
              label: DETAIL_COLUMN_TYPE_LABELS[type],
              value: type,
            }))}
            onChange={(value) => {
              update(column.id, (target) => {
                target.type = value;
              });
            }}
          />
        );
        if (!publishedIds.has(column.id)) {
          return select;
        }
        return (
          <Tooltip title="已发布的列不能改类型，请新增列">
            <span style={{ display: 'inline-block', width: '100%' }}>
              {select}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: '选项来源',
      key: 'source',
      width: '18%',
      render: (_value, column) => sourceCell(column),
    },
    {
      title: 'APP 对应位置',
      dataIndex: 'appPosition',
      width: '14%',
      render: (_value, column) => (
        <Select
          size="small"
          style={{ width: '100%' }}
          value={column.appPosition}
          options={Object.entries(DETAIL_APP_POSITION_LABELS).map(
            ([value, label]) => ({ value, label }),
          )}
          onChange={(value) => {
            update(column.id, (target) => {
              target.appPosition = value;
            });
          }}
        />
      ),
    },
    {
      title: '必填',
      dataIndex: 'required',
      width: '9%',
      align: 'center',
      render: (_value, column) => (
        <Switch
          size="small"
          checked={column.required}
          onChange={(checked) => {
            update(column.id, (target) => {
              target.required = checked;
            });
          }}
        />
      ),
    },
    {
      title: '可编辑',
      dataIndex: 'editable',
      width: '9%',
      align: 'center',
      render: (_value, column) => (
        <Switch
          size="small"
          checked={column.editable}
          onChange={(checked) => {
            update(column.id, (target) => {
              target.editable = checked;
              if (!checked) {
                target.batchEditable = false;
              }
            });
          }}
        />
      ),
    },
    {
      title: '可批量修改',
      dataIndex: 'batchEditable',
      width: '9%',
      align: 'center',
      render: (_value, column) => (
        <Switch
          size="small"
          checked={column.batchEditable}
          disabled={!column.editable}
          onChange={(checked) => {
            update(column.id, (target) => {
              target.batchEditable = checked;
            });
          }}
        />
      ),
    },
    {
      title: '操作',
      key: 'ops',
      width: '9%',
      align: 'center',
      render: (_value, column) => {
        const index = rows.findIndex((item) => item.id === column.id);
        return (
          <Space size={0}>
            <Tooltip title="上移">
              <Button
                type="text"
                size="small"
                icon={<ArrowUpOutlined />}
                aria-label="上移列"
                disabled={index <= 0}
                onClick={() => move(index, -1)}
              />
            </Tooltip>
            <Tooltip title="下移">
              <Button
                type="text"
                size="small"
                icon={<ArrowDownOutlined />}
                aria-label="下移列"
                disabled={index < 0 || index >= rows.length - 1}
                onClick={() => move(index, 1)}
              />
            </Tooltip>
            <Tooltip title="移除">
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label="移除列"
                onClick={() => remove(column)}
              />
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  return (
    <Modal
      open={open}
      width="min(1080px, 92vw)"
      styles={{ body: { maxHeight: '60vh', overflow: 'auto' } }}
      title="表头配置"
      okText="确定"
      cancelText="取消"
      onOk={handleConfirm}
      onCancel={onCancel}
      footer={(_, { OkBtn, CancelBtn }) => (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Button
            type="dashed"
            onClick={() => {
              const column = newColumn();
              setRows((previous) => [...previous, column]);
              setFocusColumnId(column.id);
            }}
          >
            新增列
          </Button>
          <Space>
            <CancelBtn />
            <OkBtn />
          </Space>
        </div>
      )}
    >
      <div
        style={{
          maxHeight: '70vh',
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        <Table<DetailColumn>
          size="small"
          rowKey="id"
          pagination={false}
          tableLayout="fixed"
          scroll={{ x: 'max-content', y: 360 }}
          columns={tableColumns}
          dataSource={rows}
          locale={{
            emptyText: (
              <div
                style={{
                  padding: '24px 0',
                  textAlign: 'center',
                  color: 'rgba(0,0,0,0.45)',
                }}
              >
                暂无表头，请新增列
              </div>
            ),
          }}
          onRow={(column) => ({
            style: errors[column.id] ? { background: '#fff1f0' } : undefined,
          })}
        />
      </div>
    </Modal>
  );
}
