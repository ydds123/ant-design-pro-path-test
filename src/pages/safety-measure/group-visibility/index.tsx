import {
  ApartmentOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Drawer,
  Empty,
  Flex,
  Skeleton,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Frame, useScene } from '../shared';
import {
  type GroupScene,
  getGroups,
  initialGroups,
  nodeName,
  saveGroups,
  shift,
  states,
  ticketName,
} from './data';

const messages = {
  读取失败: '读取失败，请重新读取。',
  结果未知: '暂时无法确认是否已保存，请重新读取核对。',
  保存后回读失败: '已保存，但页面刷新失败，请重新读取。',
};

function OrderButtons({
  index,
  size,
  disabled,
  move,
}: {
  index: number;
  size: number;
  disabled: boolean;
  move: (step: number) => void;
}) {
  return (
    <Space size={2}>
      <Button
        aria-label="上移"
        type="text"
        size="small"
        icon={<ArrowUpOutlined />}
        disabled={disabled || index === 0}
        onClick={() => move(-1)}
      />
      <Button
        aria-label="下移"
        type="text"
        size="small"
        icon={<ArrowDownOutlined />}
        disabled={disabled || index === size - 1}
        onClick={() => move(1)}
      />
    </Space>
  );
}

function Visibility({ scene }: { scene: GroupScene }) {
  const [open, setOpen] = useState(scene !== '节点字段显隐');
  const [status, setStatus] = useState(scene);
  const [groups, setGroups] = useState(() => initialGroups(scene));
  const fieldArea = useRef<HTMLElement>(null);
  const [restored, setRestored] = useState<string[]>(
    scene === '恢复可见' ? ['应急准备'] : [],
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(saveTimer.current), []);
  const loading = status === '读取中';
  const busy = status === '处理中';
  const feedback =
    status === '读取失败' ||
    status === '结果未知' ||
    status === '保存后回读失败'
      ? messages[status]
      : undefined;
  const blocked = busy || loading || !!feedback;
  const fromStorage = () => {
    setGroups(getGroups());
    setRestored([]);
    setStatus('节点字段显隐');
  };
  const save = () => {
    if (blocked) return;
    setStatus('处理中');
    saveTimer.current = setTimeout(() => {
      saveGroups(groups);
      setStatus('节点字段显隐');
      setOpen(false);
    }, 350);
  };
  const show = () => {
    fromStorage();
    setOpen(true);
  };
  return (
    <>
      <Card title="流程设计" extra={<Tag>{ticketName}</Tag>}>
        <Flex gap={24} align="start" wrap>
          <section style={{ minWidth: 200 }}>
            <Typography.Title level={5}>流程节点</Typography.Title>
            <Button
              type="primary"
              icon={<ApartmentOutlined />}
              aria-current="step"
              onClick={() => fieldArea.current?.focus()}
            >
              {nodeName}
            </Button>
          </section>
          <section
            ref={fieldArea}
            tabIndex={-1}
            aria-label="节点字段显隐"
            style={{ flex: 1, minWidth: 360 }}
          >
            <Typography.Title level={5}>{nodeName} · 字段显隐</Typography.Title>
            <Table
              rowKey="field"
              size="middle"
              pagination={false}
              dataSource={[{ field: '安全措施内容' }]}
              columns={[
                { title: '字段名称', dataIndex: 'field' },
                {
                  title: '节点显示',
                  render: () => <Tag color="green">已显示</Tag>,
                },
                {
                  title: '操作',
                  render: () => (
                    <Button
                      type="link"
                      icon={<SettingOutlined />}
                      onClick={show}
                    >
                      分组显隐
                    </Button>
                  ),
                },
              ]}
            />
          </section>
        </Flex>
      </Card>
      <Drawer
        title="分组显隐"
        size={520}
        placement="right"
        getContainer={false}
        rootStyle={{ position: 'absolute' }}
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        footer={
          <Flex justify="end" gap={8}>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="primary"
              loading={busy}
              disabled={blocked}
              onClick={save}
            >
              {busy ? '处理中' : '保存'}
            </Button>
          </Flex>
        }
      >
        <Space orientation="vertical" size={18} style={{ width: '100%' }}>
          <div>
            <Typography.Text type="secondary">当前节点</Typography.Text>
            <Typography.Title level={4} style={{ margin: '4px 0 0' }}>
              {nodeName}
            </Typography.Title>
            <Typography.Text type="secondary">
              {ticketName} / 安全措施内容
            </Typography.Text>
          </div>
          {feedback && (
            <Alert
              showIcon
              type={status === '结果未知' ? 'warning' : 'error'}
              title={feedback}
              action={
                <Button size="small" onClick={fromStorage}>
                  重新读取
                </Button>
              }
            />
          )}
          {loading ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : (
            <>
              <Typography.Text strong>分组设置</Typography.Text>
              {groups.length === 0 && !feedback && (
                <Empty description="暂无数据" />
              )}
              {groups.map((group, index) => (
                <Card
                  key={group.name}
                  size="small"
                  title={
                    <Space>
                      {group.name}
                      {restored.includes(group.name) && <Tag>恢复可见</Tag>}
                    </Space>
                  }
                  extra={
                    <OrderButtons
                      index={index}
                      size={groups.length}
                      disabled={blocked}
                      move={(step) => setGroups(shift(groups, index, step))}
                    />
                  }
                >
                  <Flex
                    align="center"
                    justify="space-between"
                    style={{ marginBottom: 12 }}
                  >
                    <Tag
                      color={
                        status === '读取失败' || status === '保存后回读失败'
                          ? 'red'
                          : group.hidden
                            ? 'default'
                            : 'green'
                      }
                    >
                      {status === '读取失败' || status === '保存后回读失败'
                        ? '读取失败'
                        : group.hidden
                          ? '明确隐藏'
                          : '默认可见'}
                    </Tag>
                    <Switch
                      aria-label={`${group.name}可见`}
                      disabled={blocked}
                      checked={!group.hidden}
                      onChange={(visible) => {
                        setGroups(
                          groups.map((item) =>
                            item.name === group.name
                              ? { ...item, hidden: !visible }
                              : item,
                          ),
                        );
                        setRestored((old) =>
                          visible
                            ? [
                                ...old.filter((name) => name !== group.name),
                                group.name,
                              ]
                            : old.filter((name) => name !== group.name),
                        );
                      }}
                    />
                  </Flex>
                  {group.measures.map((item, pos) => (
                    <Flex
                      key={item.id}
                      gap={8}
                      align="center"
                      justify="space-between"
                    >
                      <Typography.Text>{item.text}</Typography.Text>
                      {group.measures.length > 1 && (
                        <OrderButtons
                          index={pos}
                          size={group.measures.length}
                          disabled={blocked}
                          move={(step) =>
                            setGroups(
                              groups.map((other) =>
                                other.name === group.name
                                  ? {
                                      ...other,
                                      measures: shift(
                                        group.measures,
                                        pos,
                                        step,
                                      ),
                                    }
                                  : other,
                              ),
                            )
                          }
                        />
                      )}
                    </Flex>
                  ))}
                </Card>
              ))}
            </>
          )}
        </Space>
      </Drawer>
    </>
  );
}

export default function GroupVisibility() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P06" states={states} scene={scene} onScene={setScene}>
      <Visibility key={scene} scene={scene} />
    </Frame>
  );
}
