import { useNavigate, useParams } from '@umijs/max';
import { Button, Table } from 'antd';
import React, { useState } from 'react';
import { ledgerService } from '../../engine/service';
import type { RuntimeMeta } from '../../engine/serviceContract';
import type {
  CustomTableField as CustomTableFieldConfig,
  DetailRow,
  LedgerRecord,
  Terminal,
} from '../../engine/types';
import DetailTableDrawer from '../detail/DetailTableDrawer';
import { useServiceRequest } from '../useServiceRequest';
import type { FieldEditProps, FieldViewProps } from './registry';

const HINT_COLOR = 'rgba(0,0,0,0.45)';

function Hint({ children }: { children: string }) {
  return (
    <div style={{ color: HINT_COLOR, fontSize: 12, marginTop: 8 }}>
      {children}
    </div>
  );
}

function TemplateTable({ field }: { field: CustomTableFieldConfig }) {
  const columns = field.columns
    .filter((column) => !column.removed)
    .map((column) => ({
      title: column.name,
      dataIndex: column.id,
      key: column.id,
    }));
  if (columns.length === 0) {
    return <Hint>暂无表头</Hint>;
  }
  const dataSource = field.presetRows.map((row, index) => ({
    key: `preset-${index}`,
    ...row,
  }));
  return (
    <Table
      size="small"
      pagination={false}
      columns={columns}
      dataSource={dataSource}
      scroll={{ x: 'max-content' }}
    />
  );
}

interface DetailEntryProps {
  field: CustomTableFieldConfig;
  record: LedgerRecord;
  terminal: Terminal;
}

/** 编辑／详情里的明细入口：显示行数并打开明细抽屉（PRD 5.6）。 */
function DetailEntry({ field, record, terminal }: DetailEntryProps) {
  const navigate = useNavigate();
  const { code } = useParams<{ code?: string }>();
  const [open, setOpen] = useState(false);

  const metaReq = useServiceRequest<RuntimeMeta | null>(
    () =>
      code
        ? ledgerService.getRuntimeMeta(code, terminal)
        : Promise.resolve(null),
    [code, record.id, terminal],
  );
  const rowsReq = useServiceRequest<DetailRow[]>(
    () => ledgerService.listDetailRows(record.id, field.id),
    [record.id, field.id],
  );

  const allowEdit = metaReq.data?.allowedOps.includes('edit') ?? false;

  let count = <span style={{ color: HINT_COLOR }}>正在加载明细…</span>;
  if (!rowsReq.loading || rowsReq.data) {
    count = rowsReq.error ? (
      <span style={{ color: '#ff4d4f' }}>
        明细加载失败，请重新加载{' '}
        <Button type="link" size="small" onClick={rowsReq.reload}>
          重新加载
        </Button>
      </span>
    ) : (
      <span style={{ color: HINT_COLOR }}>
        {(rowsReq.data ?? []).length} 行明细
      </span>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {count}
      <Button
        size="small"
        // APP 端触控目标不小于 44 高（R2-D A-03）；Web 端保持 antd 默认外观。
        style={terminal === 'app' ? { height: 44, minWidth: 44 } : undefined}
        onClick={() => setOpen(true)}
      >
        查看明细
      </Button>
      <DetailTableDrawer
        open={open}
        field={field}
        recordId={record.id}
        allowEdit={allowEdit}
        terminal={terminal}
        onClose={() => setOpen(false)}
        onSaved={() => rowsReq.reload()}
        onMasterDeleted={() => {
          navigate(
            code ? `/lowcode-engine/ledger/${code}` : '/lowcode-engine/console',
          );
        }}
      />
    </div>
  );
}

/** 自定义表格：新增展示模板与预置行，编辑／详情可打开明细（PRD 3.3、5.6）。 */
export default function CustomTableField({
  field,
  mode,
  record,
  terminal = 'web',
}: FieldEditProps) {
  if (field.type !== 'customTable') {
    return null;
  }
  if (mode === 'create' || !record) {
    return <TemplateTable field={field} />;
  }
  return <DetailEntry field={field} record={record} terminal={terminal} />;
}

export function CustomTableFieldView({
  field,
  record,
  terminal = 'web',
}: FieldViewProps) {
  if (field.type !== 'customTable') {
    return null;
  }
  if (!record) {
    return <TemplateTable field={field} />;
  }
  return <DetailEntry field={field} record={record} terminal={terminal} />;
}
