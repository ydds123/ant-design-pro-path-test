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
import { inScope, itemName, submissionRefused } from '../single-sign/data';
import {
  displayFields,
  implementer,
  maker,
  measureText,
  readTicket,
  statusOf,
  type Ticket,
  type TicketMeasure,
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
  finishSigning,
  noSignableItems,
  openSigning,
  type Signing,
} from './signing';
import { type SigningPreview, signingPreview } from './signingPreview';

function initialTicket(scene: HandlingState) {
  const params = new URLSearchParams(window.location.search);
  if (params.has('state') && !params.has('from')) {
    discardDrafts();
    const t = handlingFixture(scene);
    writeTicket(t);
    return t;
  }
  return readTicket();
}

function preferredGroup(scene: HandlingState) {
  return ['跨日续填', '涉及与不涉及', '修改后作废', '并发修改'].includes(scene)
    ? '应急准备'
    : '现场准备';
}

function sizeOf(text: string) {
  return Array.from(text.trim()).length;
}

export default function Handling({
  preview,
}: {
  preview?: SigningPreview;
} = {}) {
  const [demo] = useState(() =>
    preview ? signingPreview(preview) : undefined,
  );
  const [flow, setFlow] = useState<Signing | undefined>(demo?.flow);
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
    (m) => m.applicability === '涉及' && !m.signers.length,
  );
  const frozen = ticket.locked || fault;
  const invalidText = visible.some(
    (m) => !m.text.trim() || sizeOf(m.text) > 256,
  );
  const status = statusOf(working, { saved: ticket, readable: !fault });
  const title =
    status === '已完成'
      ? '已完成（可编辑）'
      : status === '已锁定'
        ? '已锁定（只读）'
        : status;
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
    if (frozen) return;
    const base = ticket.measures.find((m) => m.id === row.id);
    if (!base) return;
    stageDraft(base, { ...row, ...patch });
    setWorking(workingTicket(ticket));
    setSaved(false);
  }
  function save(submitNode = false) {
    const latest = readTicket();
    if (latest.locked) {
      refresh(latest);
      return;
    }
    const ids = visible.map((m) => m.id);
    if (conflict || draftConflict(latest, ids)) {
      setConflict(true);
      return;
    }
    if (controlsDisabled) return;
    const draft = workingTicket(latest);
    if (submitNode && statusOf(draft) !== '已完成') return;
    const next = commitDrafts(latest, ids);
    if (submitNode) next.locked = true;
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
    const nextStatus = statusOf(latest);
    const resumedScene =
      nextStatus === '已完成'
        ? '已完成可编辑'
        : nextStatus === '已锁定'
          ? '节点已锁定'
          : nextStatus;
    setScene(resumedScene);
    refresh(latest);
  }
  function openSigner(row?: TicketMeasure, item = 0) {
    if (controlsDisabled) return;
    const latest = readTicket();
    if (latest.locked) {
      refresh(latest);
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
    if (!row && !next.items.length) {
      setFlow(undefined);
      setNotice(noSignableItems);
      return;
    }
    setNotice(undefined);
    setFlow(next);
  }
  function endSigning() {
    if (!flow || (notice && notice !== '无匹配结果')) return;
    const { ticket: latest, retry } = finishSigning(flow);
    refresh(latest);
    setFlow(retry);
    if (retry?.stale.length) {
      setWorking(
        workingTicket(
          latest,
          latest.measures
            .filter((m) => !retry.stale.includes(m.id))
            .map((m) => m.id),
        ),
      );
    }
  }
  function rereadSigning() {
    if (!flow) return;
    const latest = readTicket();
    refresh(latest);
    setNotice(undefined);
    if (latest.locked || notice === '已保存，但页面刷新失败，请重新读取。') {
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

  const originText = (row: TicketMeasure) =>
    ticket.measures.find((m) => m.id === row.id)?.text || row.text;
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
              { key: 'type', label: '票种', children: '二级动火票' },
              { key: 'unit', label: '作业单位', children: unit },
              { key: 'node', label: '当前节点', children: '安全措施办理' },
            ]}
          />
        </Card>
        <Card
          title={
            <Space>
              安全措施
              <Tag
                color={
                  ticket.locked
                    ? 'default'
                    : status === '已完成'
                      ? 'success'
                      : 'processing'
                }
              >
                {title}
              </Tag>
            </Space>
          }
          extra={
            <Space wrap>
              <Typography.Text type="secondary">当前签署人</Typography.Text>
              <Select
                value={person}
                aria-label="当前签署人"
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
          }
        >
          <Flex vertical gap="middle">
            {ticket.locked && (
              <Alert
                type="info"
                showIcon
                title="当前节点已提交或通过，安全措施只读。"
              />
            )}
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
                    : '此票种和等级没有匹配措施，请联系配置人员补配或在本票新增。'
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
                const revoked =
                  row.applicability === '涉及' &&
                  row.signers.some(
                    (_, i) =>
                      !validSignature(ticket, row.id, i) &&
                      ticket.audit.some(
                        (a) =>
                          a.measureId === row.id &&
                          a.item === i &&
                          a.action === '作废',
                      ),
                  );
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
                          {row.ticketType} · {row.level}
                        </Typography.Text>
                      )}
                      <Space>
                        <Typography.Text>是否涉及</Typography.Text>
                        <Radio.Group
                          aria-label={`${row.text}是否涉及`}
                          value={row.applicability}
                          disabled={frozen || !!flow}
                          options={['涉及', '不涉及']}
                          onChange={(e) =>
                            change(row, { applicability: e.target.value })
                          }
                        />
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
                              value={reviewed && !value.trim() ? '/' : value}
                              readOnly={
                                frozen ||
                                !!flow ||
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
                      {revoked && (
                        <Alert
                          type="warning"
                          showIcon
                          title={`措施「${originText(row)}」已修改，原签字已作废，请核对后重签。`}
                        />
                      )}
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
                        const wasVoided = ticket.audit.some(
                          (e) =>
                            e.measureId === row.id &&
                            e.item === item &&
                            e.action === '作废',
                        );
                        const stillSigned = validSignature(
                          working,
                          row.id,
                          item,
                        );
                        const eligible = inScope(working, row, item, person);
                        return (
                          <Flex key={`sign-${item}`} gap="small" align="center">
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
                            {signature ? (
                              <>
                                <Tag color="success">已签</Tag>
                                {signature.name}
                              </>
                            ) : row.applicability === '不涉及' ? (
                              <Tag>不涉及</Tag>
                            ) : (
                              <Tag color={wasVoided ? 'warning' : undefined}>
                                {wasVoided ? '已作废 · 待签' : '未签'}
                              </Tag>
                            )}
                            {!flow &&
                              eligible &&
                              !ticket.locked &&
                              !stillSigned && (
                                <Button
                                  size="small"
                                  type="link"
                                  disabled={
                                    controlsDisabled ||
                                    !eligible ||
                                    row.applicability !== '涉及'
                                  }
                                  onClick={() => openSigner(row, item)}
                                >
                                  签字
                                </Button>
                              )}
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
                    onClick={endSigning}
                  >
                    签字确认
                  </Button>
                )}
              </Space>
              <Space>
                {saved && !ticket.locked && <Tag color="success">已暂存</Tag>}
                <Button
                  icon={<SaveOutlined />}
                  disabled={controlsDisabled || !!flow}
                  onClick={() => save()}
                >
                  暂存
                </Button>
                <Button
                  type="primary"
                  disabled={controlsDisabled || !!flow || status !== '已完成'}
                  onClick={() => save(true)}
                >
                  提交节点
                </Button>
              </Space>
            </Flex>
          </Flex>
        </Card>
      </Flex>
      {flow && flow.step !== 'select' && (
        <SigningDialog
          key={flow.step}
          flow={flow}
          setFlow={setFlow}
          close={() => {
            setFlow(undefined);
            setNotice(undefined);
          }}
          confirm={endSigning}
          notice={notice}
          retry={rereadSigning}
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
