import { Alert, App, Button, Modal, Tabs, theme } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { deepClone } from '../../engine/clone';
import { normalizeSort } from '../../engine/rules/listColumns';
import type { ListConfig } from '../../engine/types';
import { useWorkbench } from '../WorkbenchContext';
import ColumnsEditor from './ColumnsEditor';
import FiltersEditor from './FiltersEditor';
import PagingSortEditor from './PagingSortEditor';
import ToolbarOpsEditor from './ToolbarOpsEditor';

const SORT_FALLBACK_TEXT = '默认排序字段已失效，已改为最近编辑时间降序';

interface ListSettingsDrawerProps {
  open: boolean;
  onClose(): void;
}

/**
 * 列表数据配置抽屉（PRD 3.4）：编辑本地副本，点「确定」才保存；
 * 取消或关闭只放弃尚未保存的改动。
 */
export default function ListSettingsDrawer({
  open,
  onClose,
}: ListSettingsDrawerProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const { snapshot, issues, saveWith } = useWorkbench();
  const [local, setLocal] = useState<ListConfig | null>(null);
  const [tab, setTab] = useState<'data' | 'ops'>('data');
  const [sortFallback, setSortFallback] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const normalized = normalizeSort(deepClone(snapshot.list), snapshot.form);
    setLocal(normalized.list);
    setSortFallback(normalized.changed);
    setTab('data');
    setSaving(false);
  }, [open]);

  const handleChange = useCallback(
    (next: ListConfig) => {
      const normalized = normalizeSort(next, snapshot.form);
      setLocal(normalized.list);
      if (normalized.changed) {
        setSortFallback(true);
      }
    },
    [snapshot.form],
  );

  const handleCancel = () => {
    setLocal(null);
    onClose();
  };

  const handleOk = async () => {
    if (!local || saving) {
      return;
    }
    setSaving(true);
    const result = await saveWith(
      (draft) => {
        draft.list = deepClone(local);
      },
      {
        failureMessage: (reason) => `列表配置未保存：${reason}。请修正后重试`,
      },
    );
    setSaving(false);
    if (result) {
      const firstWarning = result.warnings[0];
      if (firstWarning) {
        message.warning(firstWarning.message);
      }
      setLocal(null);
      onClose();
    }
  };

  const listIssues = issues.filter((issue) => issue.tab === 'list');

  return (
    <Modal
      open={open}
      width={760}
      centered
      destroyOnHidden
      title="列表数据配置"
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto', paddingTop: 8 } }}
      onCancel={() => {
        if (!saving) {
          handleCancel();
        }
      }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button disabled={saving} onClick={handleCancel}>
            取消
          </Button>
          <Button
            type="primary"
            loading={saving}
            disabled={saving}
            onClick={() => {
              void handleOk();
            }}
          >
            {saving ? '保存中…' : '确定'}
          </Button>
        </div>
      }
    >
      {local ? (
        <>
          {sortFallback ? (
            <Alert
              type="warning"
              showIcon
              title={SORT_FALLBACK_TEXT}
              style={{ marginBottom: 16 }}
            />
          ) : null}
          <Tabs
            activeKey={tab}
            onChange={(key: string) => setTab(key === 'ops' ? 'ops' : 'data')}
            items={[
              {
                key: 'data',
                label: '数据与列表',
                children: (
                  <>
                    <div style={{ background: token.colorBgContainer }}>
                      <ColumnsEditor
                        list={local}
                        form={snapshot.form}
                        supportApp={snapshot.menu.supportApp}
                        issues={listIssues}
                        onChange={handleChange}
                      />
                    </div>
                    <div
                      style={{
                        background: token.colorBgContainer,
                        marginTop: 24,
                      }}
                    >
                      <FiltersEditor
                        list={local}
                        form={snapshot.form}
                        onChange={handleChange}
                      />
                    </div>
                    <div
                      style={{
                        background: token.colorBgContainer,
                        marginTop: 24,
                      }}
                    >
                      <PagingSortEditor
                        list={local}
                        form={snapshot.form}
                        onChange={handleChange}
                      />
                    </div>
                  </>
                ),
              },
              {
                key: 'ops',
                label: '工具栏与操作',
                children: (
                  <ToolbarOpsEditor list={local} onChange={handleChange} />
                ),
              },
            ]}
          />
        </>
      ) : null}
    </Modal>
  );
}
