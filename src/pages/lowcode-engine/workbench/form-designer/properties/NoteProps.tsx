import { Button } from 'antd';
import { useMemo, useState } from 'react';
import type {
  CustomTableField,
  DetailColumn,
  LedgerFunction,
  RichTextField,
} from '../../../engine/types';
import InfoTip from '../../../shared/InfoTip';
import { useWorkbench } from '../../WorkbenchContext';
import { HINT_STYLE } from './CommonProps';
import DetailHeaderModal from './DetailHeaderModal';
import DetailPresetModal from './DetailPresetModal';

export interface NotePropsProps {
  field: CustomTableField | RichTextField;
}

const ROW_STYLE = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  marginBottom: 10,
};

function publishedColumnsOf(
  fieldId: string,
  ledger: LedgerFunction | null,
): DetailColumn[] {
  if (!ledger) {
    return [];
  }
  const version = ledger.versions.find(
    (item) => item.version === ledger.currentVersion,
  );
  const field = version?.snapshot.form.fields[fieldId];
  return field?.type === 'customTable' ? field.columns : [];
}

/** 自定义表格的表头与预置内容入口（PRD 5.6）。 */
function CustomTableNote({ field }: { field: CustomTableField }) {
  const { ledger, updateSnapshot } = useWorkbench();
  const [headerOpen, setHeaderOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);

  const visibleColumns = useMemo(
    () => field.columns.filter((column) => !column.removed),
    [field.columns],
  );
  const publishedColumnIds = useMemo(
    () => publishedColumnsOf(field.id, ledger).map((column) => column.id),
    [field.id, ledger],
  );

  const update = (mutator: (target: CustomTableField) => void) => {
    updateSnapshot((draft) => {
      const target = draft.form.fields[field.id];
      if (target?.type === 'customTable') {
        mutator(target);
      }
    });
  };

  return (
    <>
      <div style={ROW_STYLE}>
        <Button onClick={() => setHeaderOpen(true)}>表头配置</Button>
        <span style={HINT_STYLE}>{visibleColumns.length} 列</span>
      </div>
      <div style={ROW_STYLE}>
        <Button
          disabled={visibleColumns.length === 0}
          onClick={() => setPresetOpen(true)}
        >
          内容配置
        </Button>
        <span style={HINT_STYLE}>
          {visibleColumns.length === 0
            ? '请先配置表头'
            : `${field.presetRows.length} 行预置内容`}
        </span>
      </div>
      <DetailHeaderModal
        open={headerOpen}
        columns={field.columns}
        publishedColumnIds={publishedColumnIds}
        onCancel={() => setHeaderOpen(false)}
        onConfirm={(columns) => {
          update((target) => {
            target.columns = columns;
            const kept = new Set(
              columns
                .filter((column) => !column.removed)
                .map((column) => column.id),
            );
            target.presetRows = target.presetRows.map((row) => {
              const next: Record<string, unknown> = {};
              for (const [key, value] of Object.entries(row)) {
                if (kept.has(key)) {
                  next[key] = value;
                }
              }
              return next;
            });
          });
          setHeaderOpen(false);
        }}
      />
      <DetailPresetModal
        open={presetOpen}
        columns={visibleColumns}
        presetRows={field.presetRows}
        onCancel={() => setPresetOpen(false)}
        onConfirm={(rows) => {
          update((target) => {
            target.presetRows = rows;
          });
          setPresetOpen(false);
        }}
      />
    </>
  );
}

/** 富文本与自定义表格的高级属性说明（PRD 3.3、5.6）。 */
export default function NoteProps({ field }: NotePropsProps) {
  if (field.type === 'richText') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 13 }}>
        内容说明
        <InfoTip
          label="内容说明"
          title="支持文字和图片。填写说明可写在提示内容中"
        />
      </div>
    );
  }
  return <CustomTableNote field={field} />;
}
