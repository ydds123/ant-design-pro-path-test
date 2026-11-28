import {
  Alert,
  Button,
  Descriptions,
  Empty,
  Input,
  Modal,
  Radio,
  Space,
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
  alternate,
  demoTicket,
  maker,
  preparedText,
  readTicket,
  stampSignatures,
  type Ticket,
  validSignature,
  writeTicket,
} from '../ticket';
import {
  candidates,
  inScope,
  itemName,
  methods,
  type SingleState,
  sameContent,
  signText,
  states,
  submissionRefused,
} from './data';
import TicketBackdrop from './TicketBackdrop';

function start(scene: SingleState) {
  const params = new URLSearchParams(location.search);
  const linked = params.get('from') === 'handling' && scene === states[0];
  const persisted = linked ? readTicket() : demoTicket('ready');
  const opened = linked ? workingTicket(persisted) : structuredClone(persisted);
  const id = linked ? (params.get('id') ?? 'B') : 'B';
  const item = linked ? Number(params.get('item') || 0) : 0;
  const person = (linked && params.get('person')) || maker;
  const row = opened.measures.find((r) => r.id === id);
  if (!linked && row) {
    row.blank = '';
    if (scene === '仅监护人' || scene === '监护人不可用')
      row.signers[item] = ['监护人'];
    if (scene === '监护人混配') row.signers[item] = ['监护人', '制定人'];
    if (scene === '已锁定') opened.locked = true;
  }
  return { linked, persisted, opened, id, item, person };
}

function Signing({ scene }: { scene: SingleState }) {
  const [entry] = useState(() => start(scene));
  const [opened, setOpened] = useState(entry.opened);
  const [baseline, setBaseline] = useState(entry.persisted);
  const [phase, setPhase] = useState<SingleState>(scene);
  const [query, setQuery] = useState(
    scene === '无匹配结果' ? '演示落实员乙' : '',
  );
  const [selected, setSelected] = useState<string>();
  const [method, setMethod] = useState<string>();
  const submitting = useRef(false);
  const { id, item, person, linked } = entry;
  const row = opened.measures.find((r) => r.id === id);
  const roles = row?.signers[item] || [];
  const pureGuardian = roles.length === 1 && roles[0] === '监护人';
  const roster =
    phase === '暂无可签人员' ||
    phase === '监护人不可用' ||
    phase === '角色全部失效'
      ? []
      : candidates(roles);
  const matches = roster.filter((p) =>
    `${p.name} ${p.unit}`.includes(query.trim()),
  );
  const chosen = pureGuardian
    ? roster[0]?.name
    : roster.find((p) => p.id === selected)?.name;
  const label = row ? itemName(row, item) : undefined;
  const detail = row ? preparedText(row) : '';
  const busy = phase === '处理中';
  const locked = phase === '已锁定' || opened.locked;
  const valueChanged = phase === '内容已变更';
  const noAccess = phase === '资格失效' || phase === '他人已签';
  const readIssue = phase === '读取失败' || !row || !label;
  const saved = phase === '已保存回读失败';
  const unknown = phase === '结果未知';
  const error = locked
    ? signText.locked
    : readIssue
      ? signText.read
      : saved
        ? signText.saved
        : unknown
          ? signText.unknown
          : valueChanged
            ? signText.changed
            : noAccess
              ? submissionRefused([
                  `${detail}、${label}（${phase === '他人已签' ? '已签' : '资格失效'}）`,
                ])
              : phase === '监护人不可用'
                ? signText.noGuardian
                : phase === '角色全部失效'
                  ? signText.noRoles
                  : undefined;
  const cannotSign = !!error || busy;
  const close = () => go('handling', { from: 'ticket' });
  function newest(): Ticket {
    if (linked) return readTicket();
    if (phase === '他人已签' || saved) {
      return stampSignatures(
        opened,
        [{ id, item }],
        saved ? person : alternate,
      );
    }
    if (valueChanged && row) {
      const latest = structuredClone(opened);
      const changed = latest.measures.find((r) => r.id === id);
      if (changed) changed.blank = '3';
      return latest;
    }
    return opened;
  }
  function reread() {
    const latest = newest();
    if (saved || validSignature(latest, id, item)) {
      if (!linked) writeTicket(latest);
      close();
      return;
    }
    if (linked && draftConflict(latest, [id])) discardDrafts([id]);
    setBaseline(latest);
    setOpened(linked ? workingTicket(latest) : latest);
    setSelected(undefined);
    setQuery('');
    setPhase('签字确认');
  }
  function sign() {
    if (submitting.current || cannotSign || !method || !chosen || !row) return;
    const latest = newest();
    const before = baseline.measures.find((r) => r.id === id);
    const current = latest.measures.find((r) => r.id === id);
    if (latest.locked) return setPhase('已锁定');
    if (!before || !current) return setPhase('读取失败');
    if (
      linked &&
      (!sameContent(before, current) || draftConflict(latest, [id]))
    )
      return setPhase('内容已变更');
    const view = linked ? workingTicket(latest) : latest;
    const seen = view.measures.find((r) => r.id === id);
    if (!seen) return setPhase('读取失败');
    if (!sameContent(row, seen)) return setPhase('内容已变更');
    if (validSignature(latest, id, item)) return setPhase('他人已签');
    if (chosen !== person || !inScope(view, seen, item, person))
      return setPhase('资格失效');
    submitting.current = true;
    setPhase('处理中');
    const accepted = linked ? commitDrafts(latest, [id]) : view;
    writeTicket(stampSignatures(accepted, [{ id, item }], person));
    close();
  }
  return (
    <>
      <TicketBackdrop ticket={opened} />
      <Modal
        open
        getContainer={false}
        rootClassName="measure-modal"
        title="签字确认"
        width={660}
        onCancel={close}
        mask={{ closable: false }}
        closable={!busy}
        footer={
          <Space>
            <Button disabled={busy} onClick={close}>
              取消
            </Button>
            {error && !locked && <Button onClick={reread}>重新读取</Button>}
            <Button
              type="primary"
              loading={busy}
              disabled={cannotSign || !chosen || !method}
              onClick={sign}
            >
              {busy ? '处理中' : '确认签字'}
            </Button>
          </Space>
        }
      >
        <Space orientation="vertical" size={14} style={{ width: '100%' }}>
          {error && (
            <Alert
              type={locked || unknown ? 'warning' : 'error'}
              showIcon
              title={error}
            />
          )}
          {row && (
            <Descriptions
              size="small"
              bordered
              column={2}
              items={[
                { key: 'text', label: '措施内容', children: detail, span: 2 },
                {
                  key: 'scope',
                  label: '适用性',
                  children: row.applicability || '—',
                },
                { key: 'item', label: '签字项', children: label || '—' },
              ]}
            />
          )}
          <section aria-label="候选人员">
            <Typography.Text strong>候选人员</Typography.Text>
            {pureGuardian && roster.length ? (
              <p>
                {roster[0].name} · {roster[0].unit}
              </p>
            ) : (
              <>
                {!pureGuardian && (
                  <Input.Search
                    style={{ margin: '8px 0' }}
                    value={query}
                    aria-label="搜索候选人"
                    placeholder="搜索候选人"
                    onChange={(event) => setQuery(event.target.value)}
                    disabled={busy || !!error}
                    allowClear
                  />
                )}
                {matches.length ? (
                  <Radio.Group
                    aria-label="签字人"
                    value={selected}
                    onChange={(event) => setSelected(event.target.value)}
                    disabled={cannotSign}
                  >
                    <Space orientation="vertical">
                      {matches.map((p) => (
                        <Radio
                          key={p.id}
                          value={p.id}
                          disabled={p.name !== person}
                        >
                          {p.name}　
                          <Typography.Text type="secondary">
                            {p.unit}
                          </Typography.Text>
                        </Radio>
                      ))}
                    </Space>
                  </Radio.Group>
                ) : (
                  !error && (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        roster.length ? signText.noMatch : signText.none
                      }
                    />
                  )
                )}
              </>
            )}
          </section>
          <section>
            <Typography.Text strong>签字方式</Typography.Text>
            <div style={{ marginTop: 8 }}>
              <Radio.Group
                aria-label="签字方式"
                disabled={cannotSign}
                value={method}
                options={methods}
                onChange={(event) => setMethod(event.target.value)}
              />
            </div>
          </section>
        </Space>
      </Modal>
    </>
  );
}
export default function SingleSign() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P10" states={states} scene={scene} onScene={setScene}>
      <Signing key={scene} scene={scene} />
    </Frame>
  );
}
