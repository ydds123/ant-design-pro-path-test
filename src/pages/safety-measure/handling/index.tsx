import {
  EditOutlined,
  FileTextOutlined,
  PlusOutlined,
  SaveOutlined,
  SignatureOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Flex,
  Form,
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
import { blankValues, contentParts, storeBlanks } from '../measureContent';
import { Frame, go, loadDemo, saveDemo, useScene } from '../shared';
import { inScope, itemName } from '../single-sign/data';
import {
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

export default function Handling() {
  const [scene, setScene] = useScene(states);
  const [ticket, setTicket] = useState(() => initialTicket(scene));
  const [working, setWorking] = useState(() => workingTicket(ticket));
  const [group, setGroup] = useState(
    () =>
      new URLSearchParams(window.location.search).get('group') ||
      preferredGroup(scene),
  );
  const [person, setPerson] = useState(() =>
    loadDemo<string>('current-ticket-signer', maker),
  );
  const [editId, setEditId] = useState('');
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
  const status = fault || badConfig ? '确认中' : statusOf(working);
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
    setEditId('');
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
    setEditId('');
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
    setScene('确认中');
    refresh(latest);
  }
  function openSigner(path: string, row?: TicketMeasure, item = 0) {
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
    go(path, {
      from: 'handling',
      person,
      ...(row ? { id: row.id, item: String(item) } : {}),
    });
  }
  const originText = (row: TicketMeasure) =>
    ticket.measures.find((m) => m.id === row.id)?.text || row.text;
  return (
    <Frame page="P08" states={states} scene={scene} onScene={changeScene}>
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
                onChange={setGroup}
                items={groups.map((g) => ({ key: g, label: g }))}
              />
            )}
            {visible
              .filter((m) => m.group === active)
              .map((row, n) => {
                const editing = editId === row.id && !frozen;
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
                    title={`${n + 1}. ${measureText(row)}`}
                    size="small"
                    extra={
                      !ticket.locked && (
                        <Button
                          size="small"
                          type="link"
                          icon={<EditOutlined />}
                          disabled={frozen}
                          onClick={() => setEditId(editing ? '' : row.id)}
                        >
                          {editing ? '收起编辑' : '修改措施'}
                        </Button>
                      )
                    }
                  >
                    <Flex vertical gap="small">
                      {editing && (
                        <Form.Item
                          label="措施内容"
                          validateStatus={
                            sizeOf(row.text) > 256 ? 'error' : undefined
                          }
                          help={
                            sizeOf(row.text) > 256
                              ? '措施内容超过 256 字，请修改。'
                              : undefined
                          }
                          style={{ margin: 0 }}
                        >
                          <Input.TextArea
                            value={row.text}
                            onChange={(e) =>
                              change(row, {
                                text: e.target.value,
                                ...storeBlanks(
                                  blankValues(row).slice(
                                    0,
                                    contentParts(e.target.value).length - 1,
                                  ),
                                ),
                              })
                            }
                            autoSize
                          />
                        </Form.Item>
                      )}
                      <Space>
                        <Typography.Text>是否涉及</Typography.Text>
                        <Radio.Group
                          aria-label={`${row.text}是否涉及`}
                          value={row.applicability}
                          disabled={frozen}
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
                              value={value}
                              readOnly={
                                frozen || row.applicability === '不涉及'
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
                      {row.fields?.map((f, i) =>
                        f.type === textType && f.editable === false ? (
                          // biome-ignore lint/suspicious/noArrayIndexKey: field order is fixed by the ticket snapshot; names can repeat.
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
                        ),
                      )}
                      {revoked && (
                        <Alert
                          type="warning"
                          showIcon
                          title={`措施「${originText(row)}」已修改，原签字已作废，请核对后重签。`}
                        />
                      )}
                      <Flex gap="large" wrap="wrap">
                        {row.signers.map((roles, item) => {
                          const signature = validSignature(
                            ticket,
                            row.id,
                            item,
                          );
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
                            <Space key={roles.join('/') + String(item)}>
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
                              {!ticket.locked && !stillSigned && (
                                <Button
                                  size="small"
                                  type="link"
                                  disabled={
                                    controlsDisabled ||
                                    !eligible ||
                                    row.applicability !== '涉及'
                                  }
                                  onClick={() =>
                                    openSigner('single-sign', row, item)
                                  }
                                >
                                  单签
                                </Button>
                              )}
                            </Space>
                          );
                        })}
                      </Flex>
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
                  disabled={frozen}
                  onClick={() =>
                    go('measure-add', { from: 'handling', group: active || '' })
                  }
                >
                  新增
                </Button>
                <Button
                  icon={<SignatureOutlined />}
                  disabled={controlsDisabled || !visible.length}
                  onClick={() => openSigner('batch-sign')}
                >
                  批量签字
                </Button>
              </Space>
              <Space>
                {saved && !ticket.locked && <Tag color="success">已暂存</Tag>}
                <Button
                  icon={<SaveOutlined />}
                  disabled={controlsDisabled}
                  onClick={() => save()}
                >
                  暂存
                </Button>
                <Button
                  type="primary"
                  disabled={controlsDisabled || status !== '已完成'}
                  onClick={() => save(true)}
                >
                  提交节点
                </Button>
              </Space>
            </Flex>
          </Flex>
        </Card>
      </Flex>
    </Frame>
  );
}
