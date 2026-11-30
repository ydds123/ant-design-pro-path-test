import {
  DeleteOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { feedback, stopped, textLength } from '../measure-edit/data';
import {
  type ConfigField,
  invalidFieldRows,
  newField,
} from '../measure-edit/fieldRows';
import RoleSelect from '../measure-edit/RoleSelect';
import { Frame, go, useScene } from '../shared';
import {
  addMeasure,
  demoTicket,
  isLocked,
  readTicket,
  type Ticket,
  ticketNumber,
  writeTicket,
} from '../ticket';
import {
  type AddState,
  addTicketLevels,
  manualMeasure,
  onsiteGroup,
  signerDrafts,
  states,
  validTicketLevel,
  visibleGroups,
} from './data';

function fixture(scene: AddState): Ticket {
  let ticket = demoTicket('ready');
  if (scene === '无可见分组') ticket.measures = [];
  if (scene === '打开后锁定') ticket = demoTicket('complete');
  if (scene === '已保存回读失败') {
    const added = manualMeasure(
      '清理作业区可燃物',
      '现场准备',
      signerDrafts(scene),
      ticket.ticketType,
      ticket.level,
    );
    if (added) ticket = addMeasure(ticket, added);
  }
  writeTicket(ticket);
  return ticket;
}

function initial(scene: AddState) {
  return new URLSearchParams(window.location.search).get('from') === 'handling'
    ? readTicket()
    : fixture(scene);
}

export default function MeasureAdd() {
  const [scene, setScene] = useScene(states);
  const [ticket, setTicket] = useState(() => initial(scene));
  const [type, setType] = useState(ticket.ticketType);
  const [level, setLevel] = useState(ticket.level);
  const [text, setText] = useState(() =>
    scene === '选择分组' ? '' : '清理作业区可燃物',
  );
  const context =
    new URLSearchParams(window.location.search).get('group') || '';
  const [group, setGroup] = useState(() => {
    const current = visibleGroups(ticket);
    return current.includes(context) ? context : (current[0] ?? '');
  });
  const [signers, setSigners] = useState(() => signerDrafts(scene));
  const [processing, setProcessing] = useState(false);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const groups = visibleGroups(ticket);
  const chosen = groups.length ? group : onsiteGroup;
  const readingFailed = scene === '分组读取失败';
  const locked = isLocked(ticket) || scene === '打开后锁定';
  const unknown = scene === '结果未知';
  const saved = scene === '已保存回读失败';
  const loading = processing || scene === '处理中';
  const blocked = readingFailed || locked || unknown || saved || loading;
  const invalid = invalidFieldRows(signers);
  const invalidRole = signers.some((signer) => signer.roles.includes(stopped));
  const tooLong = textLength(text) > 256;
  const canSave =
    validTicketLevel(type, level) &&
    !blocked &&
    !invalid &&
    !tooLong &&
    !!text.trim() &&
    !!chosen;

  function updateSigner(id: string, patch: Partial<ConfigField>) {
    setSigners((current) =>
      current.map((signer) =>
        signer.id === id ? { ...signer, ...patch } : signer,
      ),
    );
  }
  function back(target = context) {
    go('handling', {
      from: 'ticket',
      group: visibleGroups(readTicket()).includes(context) ? context : target,
    });
  }
  function switchState(next: AddState) {
    clearTimeout(timer.current);
    busy.current = false;
    setProcessing(false);
    const nextTicket = fixture(next);
    setTicket(nextTicket);
    setSigners(signerDrafts(next));
    setType(nextTicket.ticketType);
    setLevel(nextTicket.level);
    setGroup(visibleGroups(nextTicket)[0] ?? '');
    setText(next === '选择分组' ? '' : '清理作业区可燃物');
    setScene(next);
  }
  function reread() {
    if (saved || unknown) {
      back(chosen);
      return;
    }
    setTicket(readTicket());
    setScene('选择分组');
  }
  function confirm() {
    if (!canSave || busy.current) return;
    busy.current = true;
    setProcessing(true);
    timer.current = setTimeout(() => {
      const latest = readTicket();
      busy.current = false;
      setProcessing(false);
      if (isLocked(latest)) {
        setTicket(latest);
        setScene('打开后锁定');
        return;
      }
      const liveGroups = visibleGroups(latest);
      if (
        liveGroups.length
          ? !liveGroups.includes(chosen)
          : chosen !== onsiteGroup
      ) {
        setTicket(latest);
        setGroup('');
        return;
      }
      const added = manualMeasure(text, chosen, signers, type, level);
      if (!added) return;
      writeTicket(addMeasure(latest, added));
      back(chosen);
    }, 300);
  }
  const notice = locked
    ? '安全措施已确认完成，当前节点只读。'
    : readingFailed
      ? feedback.read
      : unknown
        ? feedback.unknown
        : saved
          ? feedback.saved
          : invalidRole
            ? '该角色已不可用，请重新选择或移除后保存。'
            : '';
  return (
    <Frame page="P09" states={states} scene={scene} onScene={switchState}>
      <Card
        title="新增安全措施"
        extra={
          <Typography.Text type="secondary">{ticketNumber}</Typography.Text>
        }
      >
        <Flex vertical gap="middle">
          {notice && (
            <Alert
              showIcon
              type={invalidRole || readingFailed ? 'error' : 'warning'}
              title={notice}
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
            <Flex gap="middle" wrap="wrap">
              <Form.Item label="票种" required style={{ minWidth: 200 }}>
                <Select
                  aria-label="票种"
                  value={type}
                  options={Object.keys(addTicketLevels).map((value) => ({
                    value,
                  }))}
                  onChange={(v) => {
                    setType(v);
                    setLevel('');
                  }}
                />
              </Form.Item>
              <Form.Item
                label="作业级别"
                required={!!addTicketLevels[type]?.length}
                style={{ minWidth: 180 }}
              >
                <Select
                  aria-label="作业级别"
                  disabled={!addTicketLevels[type]?.length}
                  placeholder={addTicketLevels[type]?.length ? '请选择' : '-'}
                  value={level || undefined}
                  options={(addTicketLevels[type] ?? []).map((value) => ({
                    value,
                  }))}
                  onChange={setLevel}
                />
              </Form.Item>
            </Flex>
            <Form.Item label="分组" required>
              {readingFailed ? (
                <Select disabled placeholder="请选择" />
              ) : groups.length ? (
                <Select
                  aria-label="分组"
                  placeholder="请选择"
                  value={group || undefined}
                  options={groups.map((g) => ({ value: g, label: g }))}
                  onChange={setGroup}
                />
              ) : (
                <Space>
                  <Typography.Text type="secondary">保存时建立</Typography.Text>
                  <Tag color="blue">{onsiteGroup}</Tag>
                </Space>
              )}
            </Form.Item>
            <Form.Item
              label="措施内容"
              required
              validateStatus={tooLong ? 'error' : undefined}
              help={tooLong ? feedback.length : undefined}
            >
              <Input.TextArea
                aria-label="措施内容"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
              />
            </Form.Item>
            <Form.Item label="签字人" required>
              <Table<ConfigField>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={signers}
                columns={[
                  {
                    title: '签字人名称',
                    width: '29%',
                    render: (_, signer, i) => (
                      <Input
                        aria-label={`第 ${i + 1} 项签字人名称`}
                        value={signer.name}
                        onChange={(e) =>
                          updateSigner(signer.id, { name: e.target.value })
                        }
                      />
                    ),
                  },
                  {
                    title: '关联角色',
                    render: (_, signer, i) => (
                      <RoleSelect
                        label={`第 ${i + 1} 项关联`}
                        value={signer.roles}
                        disabled={blocked}
                        onChange={(roles) => updateSigner(signer.id, { roles })}
                      />
                    ),
                  },
                  {
                    title: '操作',
                    width: 60,
                    render: (_, signer, i) => (
                      <Button
                        type="text"
                        danger
                        aria-label={`删除第 ${i + 1} 项`}
                        icon={<DeleteOutlined />}
                        disabled={blocked || signers.length === 1}
                        onClick={() =>
                          setSigners((rows) =>
                            rows.filter((row) => row.id !== signer.id),
                          )
                        }
                      />
                    ),
                  },
                ]}
              />
              <Button
                type="link"
                icon={<PlusOutlined />}
                disabled={blocked}
                onClick={() => setSigners((rows) => [...rows, newField()])}
              >
                新增签字人
              </Button>
            </Form.Item>
          </Form>
          <Flex justify="flex-end" gap="small">
            <Button disabled={loading} onClick={() => back()}>
              取消
            </Button>
            <Button
              type="primary"
              loading={loading}
              disabled={!canSave}
              onClick={confirm}
            >
              保存
            </Button>
          </Flex>
        </Flex>
      </Card>
    </Frame>
  );
}
