import { FileTextOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Flex,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { textType } from '../measure-edit/fieldRows';
import { invalidSigner } from '../new-measure-template/data';
import { Frame, go, useScene } from '../shared';
import {
  addMeasure,
  demoTicket,
  readTicket,
  snapshotFields,
  type Ticket,
  type TicketMeasure,
  ticketNumber,
  unit,
  writeTicket,
} from '../ticket';
import { type AddState, onsiteGroup, states } from './data';

function fixture(scene: AddState): Ticket {
  const t = demoTicket('ready');
  if (scene === '未配置模板') t.template = null;
  if (scene === '模板无效' && t.template) t.template.signers = [];
  if (scene === '无可见分组') return { ...t, measures: [] };
  if (scene === '打开后锁定') t.locked = true;
  return t;
}
function newRecord(
  ticket: Ticket,
  text: string,
  group: string,
  fields: TicketMeasure['fields'],
): TicketMeasure {
  return {
    id: crypto.randomUUID(),
    text,
    group,
    fields: snapshotFields(fields),
    blank: '',
    applicability: '',
    signers: ticket.template?.signers.map((s) => [...s.roles]) ?? [
      ['不限角色'],
    ],
  };
}
function initial(scene: AddState) {
  if (new URLSearchParams(window.location.search).get('from') === 'handling')
    return readTicket();
  let t = fixture(scene);
  if (scene === '已保存回读失败')
    t = addMeasure(
      t,
      newRecord(t, '清理作业区可燃物', '现场准备', t.template?.fields),
    );
  writeTicket(t);
  return t;
}

export default function MeasureAdd() {
  const [scene, setScene] = useScene(states);
  const [ticket, setTicket] = useState(() => initial(scene));
  const [text, setText] = useState(() =>
    scene === '选择分组' ? '' : '清理作业区可燃物',
  );
  const [group, setGroup] = useState('');
  const [fields, setFields] = useState(() =>
    structuredClone(ticket.template?.fields ?? []),
  );
  const [processing, setProcessing] = useState(false);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const context =
    new URLSearchParams(window.location.search).get('group') || '';
  const groups = [...new Set(ticket.measures.map((m) => m.group))].filter(
    (g) => !ticket.hiddenGroups?.includes(g),
  );
  const chosen = groups.length ? group : onsiteGroup;
  const readingFailed =
    scene === '模板读取失败' ||
    scene === '分组读取失败' ||
    ticket.template === undefined;
  const configInvalid =
    ticket.template &&
    (!ticket.template.signers.length || invalidSigner(ticket.template) !== -1);
  const locked = ticket.locked || scene === '打开后锁定';
  const unknown = scene === '结果未知';
  const saved = scene === '已保存回读失败';
  const loading = processing || scene === '处理中';
  const blocked =
    readingFailed || !!configInvalid || locked || unknown || saved || loading;
  const tooLong = Array.from(text.trim()).length > 256;
  function back(target = context) {
    go('handling', { from: 'ticket', group: target });
  }
  function switchState(next: AddState) {
    clearTimeout(timer.current);
    busy.current = false;
    setProcessing(false);
    let t = fixture(next);
    if (next === '已保存回读失败')
      t = addMeasure(
        t,
        newRecord(t, '清理作业区可燃物', '现场准备', t.template?.fields),
      );
    writeTicket(t);
    setTicket(t);
    setFields(structuredClone(t.template?.fields ?? []));
    setGroup('');
    setText(next === '选择分组' ? '' : '清理作业区可燃物');
    setScene(next);
  }
  function reread() {
    const latest = readTicket();
    if (saved || unknown) {
      back(chosen);
      return;
    }
    setTicket(latest);
    setScene('选择分组');
  }
  function confirm() {
    if (blocked || busy.current || tooLong || !text.trim() || !chosen) return;
    busy.current = true;
    setProcessing(true);
    timer.current = setTimeout(() => {
      const latest = readTicket();
      busy.current = false;
      setProcessing(false);
      if (latest.locked) {
        setTicket(latest);
        setScene('打开后锁定');
        return;
      }
      const liveGroups = [
        ...new Set(latest.measures.map((m) => m.group)),
      ].filter((g) => !latest.hiddenGroups?.includes(g));
      if (liveGroups.length && !liveGroups.includes(chosen)) {
        setTicket(latest);
        setGroup('');
        return;
      }
      const next = addMeasure(latest, newRecord(latest, text, chosen, fields));
      writeTicket(next);
      back(chosen);
    }, 300);
  }
  const feedback = locked
    ? '当前节点已提交或通过，安全措施只读。'
    : readingFailed
      ? '读取失败，请重新读取。'
      : configInvalid
        ? '措施配置异常，请联系配置人员核对。'
        : unknown
          ? '暂时无法确认是否已保存，请重新读取核对。'
          : saved
            ? '已保存，但页面刷新失败，请重新读取。'
            : '';
  return (
    <Frame page="P09" states={states} scene={scene} onScene={switchState}>
      <div aria-hidden inert>
        <Card
          title={
            <Space>
              <FileTextOutlined />
              作业票办理
            </Space>
          }
        >
          <Descriptions
            items={[
              { key: 'ticket', label: '票号', children: ticketNumber },
              { key: 'type', label: '票种', children: '二级动火票' },
              { key: 'unit', label: '作业单位', children: unit },
            ]}
          />
          <Typography.Title level={5}>安全措施</Typography.Title>
          <Space wrap>
            {groups.map((name) => (
              <Tag key={name}>{name}</Tag>
            ))}
          </Space>
        </Card>
      </div>
      <Modal
        title="新增安全措施"
        open
        getContainer={false}
        rootClassName="measure-modal"
        width={610}
        mask={{ closable: false }}
        closable={!loading}
        onCancel={() => back()}
        footer={[
          <Button key="cancel" disabled={loading} onClick={() => back()}>
            取消
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={loading}
            disabled={blocked || tooLong || !text.trim() || !chosen}
            onClick={confirm}
          >
            {loading ? '处理中' : '确认'}
          </Button>,
        ]}
      >
        <Flex vertical gap="middle">
          <Space>
            <Typography.Text type="secondary">二级动火票</Typography.Text>
            <Typography.Text code>{ticketNumber}</Typography.Text>
          </Space>
          {feedback && (
            <Alert
              showIcon
              type={configInvalid || readingFailed ? 'error' : 'warning'}
              title={feedback}
              action={
                (readingFailed || unknown || saved) && (
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={reread}
                  >
                    重新读取
                  </Button>
                )
              }
            />
          )}
          <Form layout="vertical" disabled={blocked}>
            <Form.Item
              label="措施内容"
              required
              validateStatus={tooLong ? 'error' : undefined}
              help={tooLong ? '措施内容超过 256 字，请修改。' : undefined}
            >
              <Input.TextArea
                aria-label="措施内容"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
              />
            </Form.Item>
            <Form.Item label="归入分组" required>
              {scene === '分组读取失败' ? (
                <Select disabled placeholder="请选择" />
              ) : groups.length ? (
                <Select
                  aria-label="归入分组"
                  placeholder="请选择"
                  value={group || undefined}
                  options={groups.map((g) => ({ value: g, label: g }))}
                  onChange={setGroup}
                />
              ) : (
                <Descriptions
                  size="small"
                  items={[
                    {
                      key: 'new',
                      label: '保存时建立',
                      children: <Tag color="blue">{onsiteGroup}</Tag>,
                    },
                  ]}
                />
              )}
            </Form.Item>
            {!readingFailed && !configInvalid && (
              <>
                {fields.map((field, i) =>
                  field.type === textType ? (
                    // biome-ignore lint/suspicious/noArrayIndexKey: field order is fixed by the ticket snapshot; names can repeat.
                    <Typography.Paragraph key={`${field.name}-${i}`}>
                      {field.value}
                    </Typography.Paragraph>
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: field order is fixed by the ticket snapshot; names can repeat.
                    <Form.Item label={field.name} key={`${field.name}-${i}`}>
                      <Input
                        aria-label={field.name}
                        value={field.value}
                        onChange={(e) =>
                          setFields(
                            fields.map((f, j) =>
                              j === i ? { ...f, value: e.target.value } : f,
                            ),
                          )
                        }
                      />
                    </Form.Item>
                  ),
                )}
                <Form.Item label="签字项">
                  <Space wrap>
                    {(
                      ticket.template?.signers ?? [
                        { key: 'explicit-unlimited', roles: ['不限角色'] },
                      ]
                    ).map((item) => (
                      <Tag key={item.key}>{item.roles.join(' / ')}</Tag>
                    ))}
                  </Space>
                </Form.Item>
              </>
            )}
          </Form>
        </Flex>
      </Modal>
    </Frame>
  );
}
