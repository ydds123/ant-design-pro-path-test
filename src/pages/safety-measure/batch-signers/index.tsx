import { Alert, Button, Modal, Table, Tabs, Typography } from 'antd';
import { useRef, useState } from 'react';
import { feedback } from '../measure-edit/data';
import FieldTable from '../measure-edit/FieldTable';
import {
  type ConfigField,
  invalidFieldRows,
  newField,
  signatureType,
  signerSummary,
  toConfigRows,
  withConfigRows,
} from '../measure-edit/fieldRows';
import {
  Frame,
  go,
  ListBackdrop,
  type Measure,
  readRows,
  readSelection,
  useScene,
  writeRows,
  writeSelection,
} from '../shared';
import {
  describeField,
  planAppend,
  retentionMessage,
  sameSignatureScope,
  states,
} from './data';

type Failure = { id: string; name: string; reason: string };

function openSelection(scene: string) {
  const rows = readRows();
  const selection = readSelection();
  const fromList =
    new URLSearchParams(window.location.search).get('from') === 'list';
  const editable = rows.filter((row) => row.editable);
  const roles = [scene === '全部已有相同资格' ? '落实人' : '巡检员'];
  const signature = newField(signatureType);
  if (scene !== '选择资格') {
    signature.name = scene === '全部已有相同资格' ? '执行人' : '核验人';
    signature.roles = roles;
  }
  const includesRole = (row: Measure) =>
    toConfigRows(row).some((item) => sameSignatureScope(item, signature));
  let chosen: string[];
  if (scene === '选择资格' && (fromList || selection.length)) {
    chosen = selection;
  } else if (scene === '部分已有相同资格') {
    const append = editable.find((row) => !includesRole(row));
    const skip = editable.find(includesRole);
    chosen = [append, skip].flatMap((row) => (row ? [row.id] : []));
  } else if (scene === '全部已有相同资格') {
    chosen = editable
      .filter(includesRole)
      .slice(0, 2)
      .map((row) => row.id);
  } else {
    chosen = editable.slice(0, 2).map((row) => row.id);
  }
  const fields = [signature];
  if (scene === '部分已有相同资格') {
    fields.push({
      ...newField('单行文本'),
      name: '措施说明',
      value: '清理作业区可燃物',
      editable: false,
      required: false,
    });
  }
  return {
    snapshot: rows.filter((row) => chosen.includes(row.id) && row.editable),
    chosen,
    fields,
  };
}

function previewFailures(rows: Measure[]): Failure[] {
  return rows.map((row, index) => ({
    id: row.id,
    name: row.text,
    reason:
      index === 0 ? '该措施已被他人修改，请重新读取后再改' : feedback.read,
  }));
}

function displayFields(fields: ConfigField[]) {
  return fields.length ? fields.map(describeField).join('；') : '—';
}

function Batch({ scene }: { scene: string }) {
  const initialTab =
    new URLSearchParams(window.location.search).get('tab') === 'measures'
      ? 'measures'
      : 'fields';
  const [baseline, setBaseline] = useState(() => openSelection(scene));
  const [fields, setFields] = useState(baseline.fields);
  const [phase, setPhase] = useState(scene);
  const [failures, setFailures] = useState(() =>
    scene === '整批失败' ? previewFailures(baseline.snapshot) : [],
  );
  const committing = useRef(false);
  const busy = phase === '处理中';
  const needsRead =
    ['结果未知', '已保存回读失败'].includes(phase) || failures.length > 0;
  const completeFields = fields.filter(
    (field) => !invalidFieldRows([field], { batch: true }),
  );
  const ready = fields.length > 0 && completeFields.length === fields.length;
  const preview = baseline.snapshot.map((row) => ({
    row,
    ...planAppend(row, completeFields),
  }));
  const changed = preview.filter((item) => item.additions.length > 0);
  const additionCount = changed.reduce(
    (n, item) => n + item.additions.length,
    0,
  );
  const retained = preview.flatMap((item) => item.retained);
  const existingCount = retained.filter(
    (item) => item.reason === 'existingRoles',
  ).length;
  const appliedCount = retained.filter(
    (item) => item.reason === 'sameRequest',
  ).length;
  const repeatedCount = retained.filter(
    (item) => item.reason === 'repeatedRoles',
  ).length;

  function refresh() {
    if (phase === '已保存回读失败') {
      writeSelection([]);
      go('config-list');
      return;
    }
    setBaseline((prev) => ({
      ...prev,
      snapshot: readRows().filter(
        (row) => prev.chosen.includes(row.id) && row.editable,
      ),
    }));
    setFailures([]);
    setPhase('选择资格');
  }

  function apply() {
    if (
      committing.current ||
      busy ||
      needsRead ||
      !ready ||
      !baseline.chosen.length
    )
      return;
    const latest = readRows();
    const errors: Failure[] = [];
    for (const id of baseline.chosen) {
      const original = baseline.snapshot.find((row) => row.id === id);
      const row = latest.find((item) => item.id === id);
      if (!row || !original || !row.editable) {
        errors.push({
          id,
          name: row?.editable ? row.text : '所选措施',
          reason: !row
            ? '已删除'
            : !row.editable
              ? '无编辑权限'
              : feedback.read,
        });
      } else if (JSON.stringify(row) !== JSON.stringify(original)) {
        errors.push({
          id,
          name: row.text,
          reason: '该措施已被他人修改，请重新读取后再改',
        });
      }
    }
    if (errors.length) {
      setFailures(errors);
      return;
    }
    committing.current = true;
    setPhase('处理中');
    if (additionCount > 0) {
      writeRows(
        latest.map((row) => {
          if (!baseline.chosen.includes(row.id)) return row;
          const { existing, additions } = planAppend(row, fields);
          return additions.length
            ? withConfigRows(row, [...existing, ...additions])
            : row;
        }),
      );
    }
    writeSelection([]);
    go('config-list');
  }

  return (
    <Modal
      open
      getContainer={false}
      rootClassName="measure-modal"
      width={1120}
      title="批量配置签字人"
      mask={{ closable: false }}
      closable={!busy}
      onCancel={() => go('config-list')}
      styles={{ body: { maxHeight: 'min(60vh, 570px)', overflowY: 'auto' } }}
      footer={
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          {ready && (
            <div
              aria-live="polite"
              style={{ marginInlineEnd: 'auto', textAlign: 'start' }}
            >
              <Typography.Text strong>
                将为 {changed.length} 条措施追加 {additionCount} 个字段。
              </Typography.Text>
              {existingCount > 0 && (
                <Typography.Text type="secondary">
                  已有相同签字资格及适用范围，本次不追加 {existingCount} 项。
                </Typography.Text>
              )}
              {appliedCount > 0 && (
                <Typography.Text type="secondary">
                  本次已追加 {appliedCount} 项，无需再次追加。
                </Typography.Text>
              )}
              {repeatedCount > 0 && (
                <Typography.Text type="secondary">
                  待追加字段中有 {repeatedCount}{' '}
                  项的签字资格及适用范围重复，只追加一次。
                </Typography.Text>
              )}
            </div>
          )}
          <Button disabled={busy} onClick={() => go('config-list')}>
            取消
          </Button>
          {needsRead && <Button onClick={refresh}>重新读取</Button>}
          <Button
            type="primary"
            disabled={!ready || !baseline.chosen.length || needsRead || busy}
            loading={busy}
            onClick={apply}
          >
            {busy ? '处理中' : '确认追加'}
          </Button>
        </div>
      }
    >
      <Tabs
        defaultActiveKey={initialTab}
        items={[
          {
            key: 'fields',
            label: '待追加字段',
            children: (
              <FieldTable
                value={fields}
                onChange={setFields}
                batch
                disabled={busy || needsRead}
              />
            ),
          },
          {
            key: 'measures',
            label: '所选措施',
            children: (
              <>
                <Typography.Paragraph type="secondary">
                  已选 {baseline.chosen.length} 条措施
                </Typography.Paragraph>
                <Table
                  size="small"
                  dataSource={preview}
                  rowKey={(item) => item.row.id}
                  pagination={false}
                  locale={{ emptyText: '暂无数据' }}
                  scroll={{ x: 840, y: 148 }}
                  columns={[
                    {
                      title: '分组',
                      width: 96,
                      render: (_, item) => item.row.group || '未分组',
                    },
                    { title: '措施内容', render: (_, item) => item.row.text },
                    {
                      title: '现有签字人',
                      render: (_, item) => signerSummary(item.row),
                    },
                    {
                      title: '拟追加',
                      render: (_, item) => displayFields(item.additions),
                    },
                    {
                      title: '本次不追加',
                      render: (_, item) =>
                        item.retained.length
                          ? item.retained.map((record) => (
                              <div key={record.requested.id}>
                                {retentionMessage(record)}
                              </div>
                            ))
                          : '—',
                    },
                  ]}
                />
              </>
            ),
          },
        ]}
      />
      {failures.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <Alert
            type="error"
            showIcon
            title="批量配置未生效。请核对失败措施及原因："
          />
          <Table
            size="small"
            style={{ marginTop: 6 }}
            rowKey="id"
            dataSource={failures}
            pagination={false}
            columns={[
              { title: '失败措施', dataIndex: 'name' },
              { title: '原因', dataIndex: 'reason' },
            ]}
          />
        </div>
      )}
      {['结果未知', '已保存回读失败'].includes(phase) && (
        <Alert
          style={{ marginTop: 12 }}
          showIcon
          type={phase === '结果未知' ? 'warning' : 'error'}
          title={phase === '结果未知' ? feedback.unknown : feedback.saved}
        />
      )}
    </Modal>
  );
}

export default function BatchSigners() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P03" states={states} scene={scene} onScene={setScene}>
      <ListBackdrop />
      <Batch key={scene} scene={scene} />
    </Frame>
  );
}
