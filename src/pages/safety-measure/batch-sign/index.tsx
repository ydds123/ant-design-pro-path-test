import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Empty,
  Modal,
  Radio,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import {
  commitDrafts,
  discardDrafts,
  draftConflict,
  workingTicket,
} from '../handling/data';
import { Frame, go, useScene } from '../shared';
import {
  methods,
  sameContent,
  signText,
  submissionRefused,
} from '../single-sign/data';
import TicketBackdrop from '../single-sign/TicketBackdrop';
import {
  alternate,
  demoTicket,
  maker,
  readTicket,
  stampSignatures,
  type Ticket,
  writeTicket,
} from '../ticket';
import {
  type BatchItem,
  type BatchState,
  blockedItems,
  signableItems,
  states,
} from './data';

function start(scene: BatchState) {
  const params = new URLSearchParams(location.search);
  const linked = params.get('from') === 'handling' && scene === states[0];
  const person = (linked && params.get('person')) || maker;
  const persisted = linked
    ? readTicket()
    : demoTicket(scene === '无可签项' ? 'complete' : 'ready');
  const original = linked
    ? workingTicket(persisted)
    : structuredClone(persisted);
  if (!linked && !original.audit.length) {
    const second = original.measures.find((m) => m.id === 'B');
    if (second) second.blank = '2';
  }
  const initial = signableItems(original, person);
  let current = original;
  let issues: string[] = [];
  if (!linked && scene === '整批阻断后重建') {
    const b = initial.find((r) => r.id === 'B');
    if (b) current = stampSignatures(original, [b], alternate);
    issues = blockedItems(current, initial, person);
  } else if (!linked && scene === '内容已变更') {
    current = structuredClone(original);
    const b = current.measures.find((r) => r.id === 'B');
    if (b) b.blank = b.blank === '3' ? '2' : '3';
    issues = blockedItems(current, initial, person);
  } else if (!linked && scene === '已锁定') {
    current = { ...original, locked: true };
  } else if (!linked && scene === '已保存回读失败') {
    current = stampSignatures(original, initial, person);
  }
  const items = signableItems(current, person);
  const keys = (
    scene === '全部取消' ? [] : scene === '逐项取消' ? items.slice(0, 1) : items
  ).map((r) => r.key);
  return { linked, person, persisted, current, items, keys, issues };
}

function BatchSigning({ scene }: { scene: BatchState }) {
  const [entry] = useState(() => start(scene));
  const [phase, setPhase] = useState<BatchState>(scene);
  const [baseline, setBaseline] = useState(entry.persisted);
  const [opened, setOpened] = useState(entry.current);
  const [items, setItems] = useState(entry.items);
  const [keys, setKeys] = useState<string[]>(entry.keys);
  const [issues, setIssues] = useState(entry.issues);
  const [reviewedStale, setReviewedStale] = useState<string[]>([]);
  const [method, setMethod] = useState<string>();
  const pending = useRef(false);
  const { person, linked } = entry;
  const busy = phase === '处理中';
  const unknown = phase === '结果未知';
  const saved = phase === '已保存回读失败';
  const readError = phase === '读取失败';
  const locked = phase === '已锁定' || opened.locked;
  const blocked = busy || unknown || saved || readError || locked;
  const selected = items.filter((i) => keys.includes(i.key));
  const close = () => go('handling', { from: 'ticket' });
  const newest = () => (linked ? readTicket() : opened);
  function rebuild(persisted: Ticket, problems: string[] = []) {
    // Review the saved version of a conflicting row; keep its previous input until confirmation.
    const stale = linked
      ? persisted.measures
          .filter((r) => draftConflict(persisted, [r.id]))
          .map((r) => r.id)
      : [];
    const current = linked
      ? workingTicket(
          persisted,
          persisted.measures
            .filter((r) => !stale.includes(r.id))
            .map((r) => r.id),
        )
      : persisted;
    setReviewedStale(stale);
    const list = signableItems(current, person);
    setOpened(current);
    setBaseline(persisted);
    setItems(list);
    setKeys(list.map((r) => r.key));
    setIssues(problems);
    setPhase(current.locked ? '已锁定' : '默认全选');
  }
  function reread() {
    const latest = newest();
    if (saved) {
      if (!linked) writeTicket(latest);
      close();
    } else {
      rebuild(latest);
    }
  }
  function sign() {
    if (pending.current || blocked || !method || !selected.length) return;
    const latest = newest();
    const view = linked
      ? workingTicket(
          latest,
          latest.measures
            .filter((r) => !reviewedStale.includes(r.id))
            .map((r) => r.id),
        )
      : latest;
    let problems = blockedItems(view, selected, person);
    if (linked) {
      const stale = selected.flatMap(({ id, text, label }) => {
        const before = baseline.measures.find((r) => r.id === id);
        const current = latest.measures.find((r) => r.id === id);
        return before &&
          current &&
          (!sameContent(before, current) ||
            (!reviewedStale.includes(id) && draftConflict(latest, [id])))
          ? [`${text}、${label}（${signText.changed}）`]
          : [];
      });
      problems = [...new Set([...problems, ...stale])];
    }
    if (problems.length) {
      rebuild(latest, problems);
      return;
    }
    pending.current = true;
    setPhase('处理中');
    if (linked)
      discardDrafts(
        selected
          .filter((it) => reviewedStale.includes(it.id))
          .map((it) => it.id),
      );
    const accepted = linked
      ? commitDrafts(latest, [...new Set(selected.map((it) => it.id))])
      : view;
    writeTicket(stampSignatures(accepted, selected, person));
    close();
  }
  let notice = '';
  if (unknown) notice = signText.unknown;
  else if (saved) notice = signText.saved;
  else if (readError) notice = signText.read;
  else if (locked) notice = signText.locked;
  return (
    <>
      <TicketBackdrop ticket={opened} />
      <Modal
        open
        getContainer={false}
        rootClassName="measure-modal"
        title="批签清单"
        width={790}
        onCancel={close}
        mask={{ closable: false }}
        closable={!busy}
        footer={
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            <Typography.Text style={{ marginRight: 'auto' }}>
              将签 <strong>{selected.length}</strong> 项
            </Typography.Text>
            <Button onClick={close} disabled={busy}>
              取消
            </Button>
            {(unknown || saved || readError) && (
              <Button onClick={reread}>重新读取</Button>
            )}
            <Button
              type="primary"
              loading={busy}
              disabled={blocked || !selected.length || !method}
              onClick={sign}
            >
              {busy ? '处理中' : '确认签字'}
            </Button>
          </div>
        }
      >
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          {notice && (
            <Alert
              type={unknown || locked ? 'warning' : 'error'}
              showIcon
              title={notice}
            />
          )}
          {issues.length > 0 && (
            <Alert
              type="error"
              showIcon
              title="整批未签"
              description={submissionRefused(issues)}
            />
          )}
          <Space wrap>
            <Typography.Text strong>签字人</Typography.Text>
            <Tag>{person}</Tag>
          </Space>
          {items.length > 0 ? (
            <>
              <Checkbox
                disabled={blocked}
                checked={selected.length === items.length}
                indeterminate={
                  !!selected.length && selected.length < items.length
                }
                onChange={(event) =>
                  setKeys(event.target.checked ? items.map((it) => it.key) : [])
                }
              >
                全选
              </Checkbox>
              <Table<BatchItem>
                size="small"
                rowKey="key"
                pagination={false}
                dataSource={items}
                rowSelection={{
                  hideSelectAll: true,
                  selectedRowKeys: keys,
                  onChange: (next) => setKeys(next.map(String)),
                  getCheckboxProps: (it) => ({
                    disabled: blocked,
                    'aria-label': `${it.text} ${it.label}`,
                  }),
                }}
                columns={[
                  { title: '分组', dataIndex: ['row', 'group'], width: 105 },
                  { title: '措施内容', dataIndex: 'text' },
                  { title: '签字项', dataIndex: 'label', width: 115 },
                ]}
              />
              {!selected.length && (
                <Alert type="info" title="已选择 0 项，无法提交签字。" />
              )}
            </>
          ) : (
            !notice && (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="当前没有可签项。"
              />
            )
          )}
          {!!items.length && (
            <>
              <Divider style={{ margin: '2px 0' }} />
              <Space wrap>
                <Typography.Text strong>签字方式</Typography.Text>
                <Radio.Group
                  options={methods}
                  aria-label="签字方式"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                  disabled={blocked}
                />
              </Space>
            </>
          )}
        </Space>
      </Modal>
    </>
  );
}
export default function BatchSign() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P11" states={states} scene={scene} onScene={setScene}>
      <BatchSigning key={scene} scene={scene} />
    </Frame>
  );
}
