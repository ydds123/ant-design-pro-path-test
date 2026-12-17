import { Button, Input, Modal, Radio, Tag } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { ledgerService } from '../../../engine/service';
import type { ID, OptionSource } from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { HINT_STYLE } from './CommonProps';

export interface DictPickerModalProps {
  open: boolean;
  currentSourceId: ID | null;
  onCancel: () => void;
  onConfirm: (sourceId: ID) => void;
}

function dictSummary(source: OptionSource): string {
  return `${source.hierarchical ? '分级' : '平铺'} · ${source.items.length} 个选项`;
}

/**
 * 选择数据字典（契约 v1.2：「数据字典」来源的可选范围）。
 * 复用原「选择选项来源」弹窗的结构，只列可用的有效字典。
 */
export default function DictPickerModal({
  open,
  currentSourceId,
  onCancel,
  onConfirm,
}: DictPickerModalProps) {
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState<ID | null>(currentSourceId);
  const request = useServiceRequest(
    () => (open ? ledgerService.listOptionSources() : Promise.resolve([])),
    [open],
  );

  useEffect(() => {
    if (open) {
      setSelectedId(currentSourceId);
      setKeyword('');
    }
  }, [open, currentSourceId]);

  const enabledDicts = useMemo(
    () => (request.data ?? []).filter((source) => source.enabled),
    [request.data],
  );
  const trimmed = keyword.trim();
  const visibleDicts = trimmed
    ? enabledDicts.filter((source) => source.name.includes(trimmed))
    : enabledDicts;

  let body = null;
  if (request.loading) {
    body = (
      <div
        style={{
          padding: '24px 0',
          textAlign: 'center',
          color: 'rgba(0,0,0,0.45)',
        }}
      >
        正在加载…
      </div>
    );
  } else if (request.error) {
    body = (
      <div style={{ padding: '24px 0', textAlign: 'center' }}>
        <div style={{ color: 'rgba(0,0,0,0.45)', marginBottom: 8 }}>
          加载失败，请重新加载
        </div>
        <Button size="small" onClick={request.reload}>
          重新加载
        </Button>
      </div>
    );
  } else {
    body = (
      <div>
        <Input.Search
          allowClear
          placeholder="请输入字典名称"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          style={{ marginBottom: 8 }}
        />
        {visibleDicts.length === 0 ? (
          <div
            style={{
              padding: '24px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            {enabledDicts.length === 0 ? '暂无可选项' : '未找到匹配选项'}
          </div>
        ) : (
          <Radio.Group
            value={selectedId ?? undefined}
            onChange={(event) => setSelectedId(event.target.value as ID)}
            style={{ width: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {visibleDicts.map((source) => (
                <Radio
                  key={source.id}
                  value={source.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    padding: '6px 8px',
                    border: '1px solid #f0f0f0',
                    borderRadius: 6,
                  }}
                >
                  <span style={{ display: 'block' }}>
                    <span style={{ fontSize: 13 }}>{source.name}</span>
                    <Tag style={{ marginInlineStart: 6 }}>数据字典</Tag>
                    <span
                      style={{ ...HINT_STYLE, display: 'block', marginTop: 2 }}
                    >
                      {dictSummary(source)}
                    </span>
                  </span>
                </Radio>
              ))}
            </div>
          </Radio.Group>
        )}
      </div>
    );
  }

  return (
    <Modal
      open={open}
      title="选择字典"
      okText="确定"
      cancelText="取消"
      width={560}
      onCancel={onCancel}
      onOk={() => {
        if (selectedId) {
          onConfirm(selectedId);
        }
      }}
      okButtonProps={{
        disabled: !selectedId || request.loading || !!request.error,
      }}
      destroyOnHidden
    >
      {body}
    </Modal>
  );
}
