import {
  FileTextOutlined,
  PlusOutlined,
  SaveOutlined,
  SignatureOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Descriptions,
  Flex,
  Input,
  Radio,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { textType } from '../measure-edit/fieldRows';
import { blankValues, storeBlanks } from '../measureContent';
import { Frame, go, loadDemo, saveDemo, useScene } from '../shared';
import {
  candidates,
  inScope,
  itemName,
  recognitionKey,
  retryBatchKey,
  signText,
  submissionRefused,
} from '../single-sign/data';
import {
  activeSignerIndices,
  blanksFilled,
  clearSignature,
  displayFields,
  implementer,
  isLocked,
  maker,
  measureSigned,
  measureText,
  readTicket,
  statusOf,
  type Ticket,
  type TicketMeasure,
  ticketFromConfiguration,
  ticketNumber,
  unit,
  validSignature,
  writeTicket,
} from '../ticket';
import {
  commitDrafts,
  discardDrafts,
  draftConflict,
  type HandlingState,
  handlingFixture,
  stageDraft,
  states,
  workingTicket,
} from './data';
import { SigningDialog } from './SigningDialog';
import {
  chooseColumn,
  noSignableItems,
  openSigning,
  type Signing,
} from './signing';
import { type SigningPreview, signingPreview } from './signingPreview';

function initialTicket(scene: HandlingState) {
  const params = new URLSearchParams(window.location.search);
  if (params.get('source') === 'config') {
    discardDrafts();
    const ticket = ticketFromConfiguration(params.get('configId') ?? undefined);
    writeTicket(ticket);
    return ticket;
  }
  if (params.has('state') && !params.has('from')) {
    discardDrafts();
    const t = handlingFixture(scene);
    writeTicket(t);
    return t;
  }
  return readTicket();
}

function preferredGroup(scene: HandlingState) {
  return ['跨日续填', '涉及与不涉及', '并发修改'].includes(scene)
    ? '应急准备'
    : '现场准备';
}

function sizeOf(text: string) {
  return Array.from(text.trim()).length;
}

function CandidateRoster({
  roster,
}: {
  roster: ReturnType<typeof candidates>;
}) {
  const [query, setQuery] = useState('');
  const filtered = roster.filter((candidate) =>
    `${candidate.name} ${candidate.unit}`.includes(query.trim()),
  );
  return (
    <Collapse
      size="small"
      items={[
        {
          key: 'people',
          label: '查看可签人员',
          children: (
            <Flex vertical gap="small">
              <Input
                aria-label="搜索可签人员"
                placeholder="搜索可签人员"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {filtered.length ? (
                filtered.map((candidate) => (
                  <Typography.Text key={candidate.id}>
                    {candidate.name} · {candidate.unit}
                  </Typography.Text>
                ))
              ) : (
                <Typography.Text type="secondary">
                  {roster.length ? signText.noMatch : signText.none}
                </Typography.Text>
              )}
            </Flex>
          ),
        },
      ]}
    />
  );
}

export default function Handling({
  preview,
}: {
  preview?: SigningPreview;
} = {}) {
  const [demo] = useState(() =>
    preview ? signingPreview(preview) : undefined,
  );
  const params = new URLSearchParams(window.location.search);
  const [flow, setFlow] = useState<Signing | undefined>(() => {
    if (demo?.flow) return demo.flow;
    if (params.get('from') !== 'recognition') return undefined;
    const resumed = loadDemo<Signing | null>(retryBatchKey, null);
    saveDemo(retryBatchKey, null);
    return resumed ?? undefined;
  });
  const [notice, setNotice] = useState(demo?.notice);
  const [scene, setScene] = useScene(states);
  const [ticket, setTicket] = useState(
    () => demo?.ticket ?? initialTicket(scene),
  );
  const [working, setWorking] = useState(() => workingTicket(ticket));
  const [group, setGroup] = useState(
    () =>
      new URLSearchParams(window.location.search).get('group') ||
      preferredGroup(scene),
  );
  const [person, setPerson] = useState(
    () =>
      demo?.flow?.person ?? loadDemo<string>('current-ticket-signer', maker),
  );
  const [conflict, setConflict] = useState(scene === '并发修改');
  const [saved, setSaved] = useState(false);
  const visible = working.measures.filter(
    (m) => !working.hiddenGroups?.includes(m.group),
  );
  const groups = [...new Set(visible.map((m) => m.group))];
  const active = groups.includes(group) ? group : groups[0];
  const fault = ['读取失败', '结果未知', '已保存回读失败'].includes(scene);
  const badConfig = visible.some(
    (m) =>
      (m.applicability === '涉及' && !m.signers.length) ||
      activeSignerIndices(m).some((index) => !itemName(m, index).trim()),
  );
  const locked = isLocked(ticket);
  const frozen = locked || fault;
  const invalidText = visible.some(
    (m) => !m.text.trim() || sizeOf(m.text) > 256,
  );
  const status = statusOf(ticket, { readable: !fault });
  const title = status === '已完成' ? '已完成（只读）' : status;
  const controlsDisabled = frozen || conflict || invalidText;

  const refresh = (next: Ticket) => {
    setTicket(next);
    setWorking(workingTicket(next));
  };
  function changeScene(next: HandlingState) {
    discardDrafts();
    const t = handlingFixture(next);
    writeTicket(t);
    refresh(t);
    setFlow(undefined);
    setNotice(undefined);
    setSaved(false);
    setConflict(next === '并发修改');
    setGroup(preferredGroup(next));
    setScene(next);
  }
  function change(row: TicketMeasure, patch: Partial<TicketMeasure>) {
    if (frozen || measureSigned(ticket, row.id)) return;
    const base = ticket.measures.find((m) => m.id === row.id);
    if (!base) return;
    stageDraft(base, { ...row, ...patch });
    setWorking(workingTicket(ticket));
    setSaved(false);
  }
  function save() {
    const latest = readTicket();
    if (isLocked(latest)) {
      refresh(latest);
      return;
    }
    const ids = visible.map((m) => m.id);
    if (conflict || draftConflict(latest, ids)) {
      setConflict(true);
      return;
    }
    if (controlsDisabled) return;
    const next = commitDrafts(latest, ids);
    writeTicket(next);
    refresh(next);
    setFlow(undefined);
    setNotice(undefined);
    setSaved(true);
  }
  function reload() {
    const latest = readTicket();
    if (conflict)
      discardDrafts(
        latest.measures
          .filter((m) => draftConflict(latest, [m.id]))
          .map((m) => m.id),
      );
    setConflict(false);
    const current = statusOf(latest);
    setScene(current === '已完成' ? '已完成只读' : current);
    refresh(latest);
  }
  function clear(row: TicketMeasure, item: number) {
    const latest = readTicket();
    const next = clearSignature(latest, row.id, item);
    if (next === latest) return;
    writeTicket(next);
    refresh(next);
    setNotice(undefined);
    setSaved(false);
  }
  function openSigner(row?: TicketMeasure, item = 0) {
    if (controlsDisabled) return;
    const latest = readTicket();
    if (isLocked(latest)) {
      refresh(latest);
      return;
    }
    if (row && row.applicability === '涉及' && !blanksFilled(row)) {
      setNotice('请填写本条措施的全部填空后再签字。');
      return;
    }
    if (draftConflict(latest, row ? [row.id] : visible.map((m) => m.id))) {
      setConflict(true);
      return;
    }
    const next = openSigning(
      latest,
      active || '',
      person,
      row ? { id: row.id, item } : undefined,
    );
    if (!next.items.length) {
      setFlow(undefined);
      setNotice(noSignableItems);
      return;
    }
    setNotice(undefined);
    if (row) {
      startRecognition(next);
      return;
    }
    setFlow(next);
  }
  function startRecognition(signing: Signing) {
    if (!signing.keys.length || notice) return;
    saveDemo(recognitionKey, { ...signing, step: 'identify' });
    go('single-sign', { from: signing.mode });
  }
  function rereadSigning() {
    if (!flow) return;
    const latest = readTicket();
    refresh(latest);
    setNotice(undefined);
    if (isLocked(latest) || notice === '已保存，但页面刷新失败，请重新读取。') {
      setFlow(undefined);
      return;
    }
    const cur = flow.items[0];
    const fresh = openSigning(
      latest,
      flow.group,
      person,
      flow.mode === 'single' && cur
        ? { id: cur.id, item: cur.item }
        : undefined,
      true,
    );
    if (flow.mode === 'single' && !fresh.keys.length) {
      setFlow(undefined);
      return;
    }
    setFlow(
      flow.mode === 'batch' && flow.label
        ? chooseColumn(fresh, flow.label)
        : fresh,
    );
  }
  const picking = flow?.mode === 'batch' && flow.step === 'select';

  const body = (
    <>
      <Flex vertical gap="middle">
        <Card
          size="small"
          title={
            <Space>
              <FileTextOutlined />
              作业票办理
            </Space>
          }
          extra={
            <Button
              type="link"
              onClick={() => go('ticket-detail', { from: 'handling' })}
            >
              查看详情
            </Button>
          }
        >
          <Descriptions
            size="small"
            column={4}
            items={[
              { key: 'code', label: '票号', children: ticketNumber },
              {
                key: 'type',
                label: '票种',
                children: [ticket.ticketType, ticket.level]
                  .filter(Boolean)
                  .join(' · '),
              },
              { key: 'unit', label: '作业单位', children: unit },
              { key: 'node', label: '当前节点', children: '安全措施办理' },
            ]}
          />
        </Card>
        <Card
          title={
            <Space>
              安全措施
              <Tag color={status === '已完成' ? 'success' : 'processing'}>
                {title}
              </Tag>
            </Space>
          }
          extra={
            !preview &&
            !params.has('export') && (
              <Space wrap>
                <Typography.Text type="secondary">演示身份</Typography.Text>
                <Select
                  value={person}
                  aria-label="演示身份"
                  options={[maker, implementer].map((value) => ({
                    label: value,
                    value,
                  }))}
                  onChange={(v) => {
                    setFlow(undefined);
                    setNotice(undefined);
                    setPerson(v);
                    saveDemo('current-ticket-signer', v);
                  }}
                />
              </Space>
            )
          }
        >
          <Flex vertical gap="middle">
            {locked && <Alert type="info" showIcon title={signText.locked} />}
            {fault && (
              <Alert
                type="warning"
                showIcon
                title={
                  scene === '读取失败'
                    ? '读取失败，请重新读取。'
                    : scene === '结果未知'
                      ? '暂时无法确认是否已保存，请重新读取核对。'
                      : '已保存，但页面刷新失败，请重新读取。'
                }
                action={
                  <Button size="small" onClick={reload}>
                    重新读取
                  </Button>
                }
              />
            )}
            {conflict && (
              <Alert
                type="warning"
                showIcon
                title="该措施已被他人修改，请重新读取后再改"
                action={
                  <Button size="small" onClick={reload}>
                    重新读取
                  </Button>
                }
              />
            )}
            {badConfig && (
              <Alert
                type="error"
                showIcon
                title="措施配置异常，请联系配置人员核对。"
              />
            )}
            {!fault && !visible.length && (
              <Alert
                type="info"
                showIcon
                title={
                  ticket.measures.length
                    ? '此节点无需办理'
                    : '当前票据尚未匹配到措施，请联系配置人员补录，或在办理区新增。'
                }
              />
            )}
            {groups.length > 0 && (
              <Tabs
                activeKey={active}
                onChange={(g) => {
                  setFlow(undefined);
                  setNotice(undefined);
                  setGroup(g);
                }}
                items={groups.map((g) => ({ key: g, label: g }))}
              />
            )}
            {!flow && notice === noSignableItems && (
              <Alert type="info" showIcon title={notice} />
            )}
            {!flow && notice && notice !== noSignableItems && (
              <Alert type="warning" showIcon title={notice} />
            )}
            {picking && (
              <Flex vertical gap="small">
                {notice && (
                  <Alert
                    type="warning"
                    showIcon
                    title={notice}
                    action={<Button onClick={rereadSigning}>重新读取</Button>}
                  />
                )}
                {!!flow.problems.length && (
                  <Alert
                    type="error"
                    title="整批未签"
                    showIcon
                    description={submissionRefused(flow.problems)}
                  />
                )}
                <Flex align="center" gap="small" wrap="wrap">
                  <Typography.Text strong>
                    {flow.group} · {flow.label}
                  </Typography.Text>
                  <Checkbox
                    aria-label="全选当前签字栏"
                    disabled={
                      !flow.items.some((it) => it.label === flow.label) ||
                      !!notice
                    }
                    checked={
                      !!flow.keys.length &&
                      flow.keys.length ===
                        flow.items.filter((it) => it.label === flow.label)
                          .length
                    }
                    indeterminate={
                      !!flow.keys.length &&
                      flow.keys.length <
                        flow.items.filter((it) => it.label === flow.label)
                          .length
                    }
                    onChange={(e) =>
                      setFlow({
                        ...flow,
                        keys: e.target.checked
                          ? flow.items
                              .filter((it) => it.label === flow.label)
                              .map((it) => it.key)
                          : [],
                      })
                    }
                  >
                    全选
                  </Checkbox>
                  <Typography.Text>将签 {flow.keys.length} 项</Typography.Text>
                  <Button
                    size="small"
                    onClick={() => {
                      setFlow(undefined);
                      setNotice(undefined);
                    }}
                  >
                    取消批量签字
                  </Button>
                </Flex>
                {!flow.keys.length && (
                  <Alert
                    type="info"
                    title={
                      flow.items.some((it) => it.label === flow.label)
                        ? '已选择 0 项，无法提交签字。'
                        : noSignableItems
                    }
                  />
                )}
              </Flex>
            )}
            {visible
              .filter((m) => m.group === active)
              .map((row, n) => {
                const reviewed = picking
                  ? flow.items.find(
                      (it) =>
                        it.id === row.id &&
                        it.label === flow.label &&
                        flow.keys.includes(it.key),
                    )
                  : undefined;
                const rowLocked = measureSigned(working, row.id);
                return (
                  <Card
                    key={row.id}
                    type="inner"
                    title={
                      <span
                        style={
                          reviewed
                            ? { whiteSpace: 'normal', overflowWrap: 'anywhere' }
                            : undefined
                        }
                      >
                        {n + 1}. {reviewed?.text ?? measureText(row)}
                      </span>
                    }
                    size="small"
                  >
                    <Flex vertical gap="small">
                      {row.ticketType && (
                        <Typography.Text type="secondary">
                          {[row.ticketType, row.level]
                            .filter(Boolean)
                            .join(' · ')}
                        </Typography.Text>
                      )}
                      <Space>
                        <Typography.Text>是否涉及</Typography.Text>
                        <Radio.Group
                          aria-label={`${row.text}是否涉及`}
                          value={row.applicability}
                          disabled={frozen || !!flow || rowLocked}
                          options={['涉及', '不涉及']}
                          onChange={(e) =>
                            change(row, { applicability: e.target.value })
                          }
                        />
                        {rowLocked && !locked && (
                          <Typography.Text type="secondary">
                            已有签字，清除该条全部签字后可修改
                          </Typography.Text>
                        )}
                      </Space>
                      {blankValues(row).map((value, index, values) => {
                        const label =
                          values.length === 1
                            ? '措施填空'
                            : `措施填空 ${index + 1}`;
                        return (
                          <Space key={label}>
                            <Typography.Text>{label}</Typography.Text>
                            <Input
                              aria-label={label}
                              style={{ width: 130 }}
                              value={
                                reviewed &&
                                row.applicability === '不涉及' &&
                                !value.trim()
                                  ? '/'
                                  : value
                              }
                              readOnly={
                                frozen ||
                                !!flow ||
                                rowLocked ||
                                row.applicability === '不涉及'
                              }
                              onChange={(e) =>
                                change(
                                  row,
                                  storeBlanks(
                                    values.map((other, i) =>
                                      i === index ? e.target.value : other,
                                    ),
                                  ),
                                )
                              }
                            />
                          </Space>
                        );
                      })}
                      {displayFields(row).map(({ kind, index }) => {
                        if (kind === 'value') {
                          const i = index,
                            f = row.fields?.[index];
                          if (!f) return null;
                          return f.type === textType && f.editable === false ? (
                            <Typography.Text key={`${f.name}-${i}`}>
                              {f.value}
                            </Typography.Text>
                          ) : (
                            <Space key={`${f.name}-${String(i)}`}>
                              <Typography.Text>
                                {f.name}
                                {f.required ? ' *' : ''}
                              </Typography.Text>
                              <Input
                                aria-label={f.name}
                                value={f.value}
                                readOnly={
                                  f.editable === false ||
                                  frozen ||
                                  !!flow ||
                                  rowLocked ||
                                  row.applicability === '不涉及'
                                }
                                onChange={(e) =>
                                  change(row, {
                                    fields: row.fields?.map((x, j) =>
                                      j === i
                                        ? { ...x, value: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                              />
                            </Space>
                          );
                        }
                        const item = index;
                        const signature = validSignature(working, row.id, item);
                        const configuredRoles = row.signers[item] ?? [];
                        const roleNames = configuredRoles.filter(
                          (role) => role !== '不限角色',
                        );
                        const roster = configuredRoles.includes('不限角色')
                          ? undefined
                          : candidates(configuredRoles);
                        const canAttempt = inScope(working, row, item, person, {
                          ignoreContent: true,
                        });
                        return (
                          <Flex
                            key={`sign-${item}`}
                            gap="small"
                            align="center"
                            wrap="wrap"
                          >
                            {picking &&
                              flow.items.some(
                                (it) =>
                                  it.id === row.id &&
                                  it.item === item &&
                                  it.label === flow.label,
                              ) && (
                                <Checkbox
                                  aria-label={`${row.text} ${flow.label}`}
                                  disabled={!!notice}
                                  checked={flow.keys.includes(
                                    `${row.id}/${item}`,
                                  )}
                                  onChange={(e) => {
                                    const key = `${row.id}/${item}`;
                                    setFlow({
                                      ...flow,
                                      keys: e.target.checked
                                        ? [...flow.keys, key]
                                        : flow.keys.filter((k) => k !== key),
                                    });
                                  }}
                                />
                              )}
                            <Typography.Text strong>
                              {itemName(row, item)}
                            </Typography.Text>
                            {roster && !signature && !locked && (
                              <CandidateRoster roster={roster} />
                            )}
                            <Flex
                              gap="small"
                              align="center"
                              justify="end"
                              wrap="wrap"
                              style={{ marginInlineStart: 'auto' }}
                            >
                              {signature ? (
                                <Space size={4}>
                                  <Tag color="success">已签</Tag>
                                  {!locked && (
                                    <Button
                                      size="small"
                                      type="link"
                                      danger
                                      onClick={() => clear(row, item)}
                                    >
                                      清除
                                    </Button>
                                  )}
                                </Space>
                              ) : (
                                <Tag>待签</Tag>
                              )}
                              {roleNames.length > 0 && (
                                <Typography.Text type="secondary">
                                  {roleNames.join('、')}
                                </Typography.Text>
                              )}
                              {signature?.name}
                              {!flow && canAttempt && !locked && !signature && (
                                <Button
                                  size="small"
                                  type="link"
                                  disabled={controlsDisabled}
                                  onClick={() => openSigner(row, item)}
                                >
                                  签字
                                </Button>
                              )}
                            </Flex>
                          </Flex>
                        );
                      })}
                    </Flex>
                  </Card>
                );
              })}
            <Flex
              justify="space-between"
              align="center"
              wrap="wrap"
              gap="small"
            >
              <Space>
                <Button
                  icon={<PlusOutlined />}
                  disabled={frozen || !!flow}
                  onClick={() =>
                    go('measure-add', { from: 'handling', group: active || '' })
                  }
                >
                  新增
                </Button>
                <Button
                  icon={<SignatureOutlined />}
                  disabled={controlsDisabled}
                  onClick={() => openSigner()}
                >
                  批量签字
                </Button>
                {picking && (
                  <Button
                    type="primary"
                    disabled={controlsDisabled || !!notice || !flow.keys.length}
                    onClick={() => startRecognition(flow)}
                  >
                    签字确认
                  </Button>
                )}
              </Space>
              <Space>
                {saved && !locked && <Tag color="success">已暂存</Tag>}
                <Button
                  icon={<SaveOutlined />}
                  disabled={controlsDisabled || !!flow}
                  onClick={save}
                >
                  暂存
                </Button>
              </Space>
            </Flex>
          </Flex>
        </Card>
      </Flex>
      {flow?.step === 'choose' && (
        <SigningDialog
          key={flow.step}
          flow={flow}
          setFlow={setFlow}
          close={() => {
            setFlow(undefined);
            setNotice(undefined);
          }}
          notice={notice}
        />
      )}
    </>
  );
  return preview ? (
    body
  ) : (
    <Frame page="P08" states={states} scene={scene} onScene={changeScene}>
      {body}
    </Frame>
  );
}
