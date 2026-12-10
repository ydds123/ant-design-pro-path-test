import { Button, Input, Modal, Radio } from 'antd';
import { useEffect, useState } from 'react';
import { ledgerService } from '../../../engine/service';
import type { ID, OptionSource } from '../../../engine/types';
import { useServiceRequest } from '../../../shared/useServiceRequest';
import { HINT_STYLE } from './CommonProps';

export interface SourcePickerModalProps {
  open: boolean;
  currentSourceId: ID | null;
  onCancel: () => void;
  onConfirm: (sourceId: ID) => void;
}

export function optionSourceKindLabel(source: OptionSource): string {
  return source.kind === 'dict' ? '数据字典' : '票据配置选择器';
}

export function optionSourceModeLabel(source: OptionSource): string {
  if (source.selectMode === 'single') {
    return '单选';
  }
  return source.maxCount ? `多选，最多 ${source.maxCount} 项` : '多选';
}

/** 选择选项来源弹窗（PRD 3.3）：只列启用的来源，保留服务端顺序。 */
export default function SourcePickerModal({
  open,
  currentSourceId,
  onCancel,
  onConfirm,
}: SourcePickerModalProps) {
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

  const enabledSources = (request.data ?? []).filter(
    (source) => source.enabled,
  );
  const trimmed = keyword.trim();
  const visibleSources = trimmed
    ? enabledSources.filter((source) => source.name.includes(trimmed))
    : enabledSources;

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
          placeholder="请输入来源名称"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          style={{ marginBottom: 8 }}
        />
        {visibleSources.length === 0 ? (
          <div
            style={{
              padding: '24px 0',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
            }}
          >
            {enabledSources.length === 0 ? '暂无可选项' : '未找到匹配选项'}
          </div>
        ) : (
          <Radio.Group
            value={selectedId ?? undefined}
            onChange={(event) => setSelectedId(event.target.value as ID)}
            style={{ width: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {visibleSources.map((source) => (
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
                    <span
                      style={{ ...HINT_STYLE, display: 'block', marginTop: 2 }}
                    >
                      {optionSourceKindLabel(source)} ·{' '}
                      {optionSourceModeLabel(source)} ·{' '}
                      {source.hierarchical ? '分级' : '平铺'}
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
      title="选择选项来源"
      okText="确定"
      cancelText="取消"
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
