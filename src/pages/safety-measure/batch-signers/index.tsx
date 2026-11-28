import { Alert, Button, Modal, Table, Tag, Typography, theme } from 'antd';
import { useRef, useState } from 'react';
import { feedback } from '../measure-edit/data';
import RoleSelect from '../measure-edit/RoleSelect';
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
import { hasQualification, qualify, states } from './data';

type Failure = { id: string; name: string; reason: string };

function openSelection(scene: string) {
  const rows = readRows();
  const selection = readSelection();
  const fromList =
    new URLSearchParams(window.location.search).get('from') === 'list';
  const editable = rows.filter((row) => row.editable);
  const roles =
    scene === '选择资格' ? [] : [scene === '全部跳过' ? '落实人' : '监护人'];
  let chosen: string[];
  if (scene === '选择资格' && (fromList || selection.length)) {
    chosen = selection;
  } else if (scene === '部分跳过') {
    const append = editable.find((row) => !hasQualification(row, roles));
    const skip = editable.find((row) => hasQualification(row, roles));
    chosen = [append, skip].flatMap((row) => (row ? [row.id] : []));
  } else if (scene === '全部跳过') {
    chosen = editable
      .filter((row) => hasQualification(row, roles))
      .slice(0, 2)
      .map((row) => row.id);
  } else {
    chosen = editable.slice(0, 2).map((row) => row.id);
  }
  const snapshot = rows.filter((row) => chosen.includes(row.id));
  return { snapshot, chosen, roles };
}

function previewFailures(rows: Measure[]): Failure[] {
  return rows.map((row, index) => ({
    id: row.id,
    name: row.text,
    reason:
      index === 0
        ? '该措施已被他人修改，请重新读取后再改'
        : '读取失败，请重新读取。',
  }));
}

function Batch({ scene }: { scene: string }) {
  const { token } = theme.useToken();
  const [baseline, setBaseline] = useState(() => openSelection(scene));
  const [roles, setRoles] = useState<string[]>(baseline.roles);
  const [phase, setPhase] = useState(scene);
  const [failures, setFailures] = useState(() =>
    scene === '整批失败' ? previewFailures(baseline.snapshot) : [],
  );
  const committing = useRef(false);
  const busy = phase === '处理中';
  const needsRead =
    ['结果未知', '已保存回读失败'].includes(phase) || failures.length > 0;
  const skip = baseline.snapshot.filter((row) =>
    hasQualification(row, roles),
  ).length;
  const applyCount = baseline.chosen.length - skip;
  const qualified = roles.join(' / ');
  const reason = failures
    .map((item) => `${item.name}（${item.reason}）`)
    .join('；');

  function refresh() {
    if (phase === '已保存回读失败') {
      writeSelection([]);
      go('config-list');
      return;
    }
    setBaseline((prev) => ({
      ...prev,
      snapshot: readRows().filter((row) => prev.chosen.includes(row.id)),
    }));
    setFailures([]);
    setPhase('选择资格');
  }

  function apply() {
    if (
      committing.current ||
      busy ||
      needsRead ||
      !roles.length ||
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
          name: '所选措施',
          reason: !row
            ? '已删除'
            : !original
              ? '读取失败，请重新读取。'
              : '无编辑权限',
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
    if (applyCount > 0) writeRows(qualify(latest, baseline.chosen, roles));
    writeSelection([]);
    go('config-list');
  }

  return (
    <Modal
      open
      getContainer={false}
      rootClassName="measure-modal"
      width={800}
      title="批量配置签字人"
      mask={{ closable: false }}
      closable={!busy}
      onCancel={() => go('config-list')}
      styles={{ body: { maxHeight: 'min(50vh, 470px)', overflowY: 'auto' } }}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button disabled={busy} onClick={() => go('config-list')}>
            取消
          </Button>
          {needsRead && <Button onClick={refresh}>重新读取</Button>}
          <Button
            type="primary"
            disabled={
              !roles.length || !baseline.chosen.length || needsRead || busy
            }
            loading={busy}
            onClick={apply}
          >
            {busy ? '处理中' : '确认追加'}
          </Button>
        </div>
      }
    >
      <div
        style={{
          paddingBottom: 18,
          marginBottom: 16,
          borderBottom: `1px solid ${token.colorSplit}`,
        }}
      >
        <div style={{ marginBottom: 8 }}>
          <Typography.Text strong>签字资格</Typography.Text>
        </div>
        <RoleSelect
          label="追加签字资格"
          value={roles}
          disabled={busy || needsRead}
          onChange={setRoles}
        />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <Typography.Text strong>所选措施</Typography.Text>
        <Typography.Text type="secondary">
          已选 {baseline.chosen.length} 条
        </Typography.Text>
      </div>
      <Table
        size="small"
        dataSource={baseline.snapshot}
        rowKey="id"
        pagination={false}
        locale={{ emptyText: '暂无数据' }}
        scroll={{ y: 130 }}
        columns={[
          {
            title: '分组',
            dataIndex: 'group',
            width: 115,
            render: (group: string) => group || '未分组',
          },
          { title: '措施内容', dataIndex: 'text' },
          {
            title: '现有签字人',
            width: 165,
            render: (_, row) =>
              row.signers.map((item) => item.join('/')).join('；'),
          },
          {
            title: '本次操作',
            width: 100,
            render: (_, row) =>
              !roles.length ? (
                '—'
              ) : hasQualification(row, roles) ? (
                <Tag>跳过</Tag>
              ) : (
                <Tag color="processing">追加</Tag>
              ),
          },
        ]}
      />
      {roles.length > 0 && (
        <div
          style={{
            marginTop: 16,
            background: token.colorFillQuaternary,
            borderRadius: token.borderRadius,
            padding: '11px 14px',
          }}
        >
          <Typography.Text strong>
            将为 {applyCount} 条措施追加签字人：{qualified}
          </Typography.Text>
          <div style={{ marginTop: 4 }}>
            <Typography.Text type="secondary">
              另有 {skip} 条已有相同资格，将跳过。
            </Typography.Text>
          </div>
        </div>
      )}
      {failures.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <Alert
            type="error"
            showIcon
            title={`批量配置未生效。请核对失败措施及原因：${reason}。`}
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
