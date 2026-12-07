import { ApartmentOutlined, SettingOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Drawer,
  Empty,
  Flex,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Frame, useScene } from '../shared';
import {
  type GroupScene,
  type GroupsByTicket,
  initialGroups,
  loadGroups,
  nodeName,
  saveGroups,
  states,
  ticketsFor,
} from './data';

const messages = {
  读取失败: '读取失败，请重新读取。',
  结果未知: '暂时无法确认是否已保存，请重新读取核对。',
  保存后回读失败: '已保存，但页面刷新失败，请重新读取。',
};

function Visibility({ scene }: { scene: GroupScene }) {
  const [open, setOpen] = useState(scene !== '节点字段显隐');
  const [status, setStatus] = useState(scene);
  const [tickets] = useState(() => ticketsFor(scene));
  const [active, setActive] = useState(tickets[0] ?? '');
  const [groupsByTicket, setGroupsByTicket] = useState<GroupsByTicket>(() =>
    initialGroups(scene),
  );
  const fieldArea = useRef<HTMLElement>(null);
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
  const groups = groupsByTicket[active] ?? [];
  const hiddenCount = Object.values(groupsByTicket).reduce(
    (total, list) =>
      total +
      list.reduce(
        (sum, group) =>
          sum + group.measures.filter((measure) => !measure.visible).length,
        0,
      ),
    0,
  );
  function fromStorage() {
    setGroupsByTicket(loadGroups(tickets));
    setStatus('节点字段显隐');
  }
  function save() {
    if (blocked) return;
    setStatus('处理中');
    saveTimer.current = setTimeout(() => {
      saveGroups(groupsByTicket);
      setStatus('节点字段显隐');
      setOpen(false);
    }, 350);
  }
  function show() {
    fromStorage();
    setOpen(true);
  }
  function toggleGroup(name: string, visible: boolean) {
    setGroupsByTicket((current) => ({
      ...current,
      [active]: (current[active] ?? []).map((group) =>
        group.name === name
          ? {
              ...group,
              measures: group.measures.map((measure) => ({
                ...measure,
                visible,
              })),
            }
          : group,
      ),
    }));
  }
  function toggleMeasure(groupName: string, id: string, visible: boolean) {
    setGroupsByTicket((current) => ({
      ...current,
      [active]: (current[active] ?? []).map((group) =>
        group.name === groupName
          ? {
              ...group,
              measures: group.measures.map((measure) =>
                measure.id === id ? { ...measure, visible } : measure,
              ),
            }
          : group,
      ),
    }));
  }
  return (
    <>
      <Card
        title="流程设计"
        extra={<Tag>{tickets.length > 1 ? '任务票' : tickets[0]}</Tag>}
      >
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
            />{' '}
          </section>
        </Flex>
      </Card>
      <Drawer
        title="分组显隐"
        size={560}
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
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <Typography.Text type="secondary">当前节点</Typography.Text>
            <Typography.Title level={4} style={{ margin: '4px 0 0' }}>
              {nodeName}
            </Typography.Title>
            <Typography.Text type="secondary">安全措施内容</Typography.Text>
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
              {tickets.length > 1 && (
                <Tabs
                  activeKey={active}
                  onChange={setActive}
                  items={tickets.map((ticket) => ({
                    key: ticket,
                    label: ticket,
                  }))}
                />
              )}
              <Typography.Text type="secondary">
                勾选本节点要显示的措施，默认全部勾选。取消勾选后，该措施不在本节点的办理、签字和完成判定中出现。
              </Typography.Text>
              <Typography.Text type="secondary">
                已隐藏 {hiddenCount} 条措施
              </Typography.Text>
              {groups.length === 0 && !feedback && (
                <Empty description="暂无数据" />
              )}
              {groups.map((group) => {
                const visibleCount = group.measures.filter(
                  (measure) => measure.visible,
                ).length;
                const all = visibleCount === group.measures.length;
                return (
                  <Card
                    key={group.name}
                    size="small"
                    title={
                      <Checkbox
                        checked={all}
                        indeterminate={!all && visibleCount > 0}
                        onChange={(event) =>
                          toggleGroup(group.name, event.target.checked)
                        }
                      >
                        <Typography.Text strong>{group.name}</Typography.Text>
                        <Typography.Text type="secondary">
                          （{visibleCount}/{group.measures.length}）
                        </Typography.Text>
                      </Checkbox>
                    }
                  >
                    <Flex vertical gap={10}>
                      {group.measures.map((measure) => (
                        <Checkbox
                          key={measure.id}
                          checked={measure.visible}
                          onChange={(event) =>
                            toggleMeasure(
                              group.name,
                              measure.id,
                              event.target.checked,
                            )
                          }
                        >
                          {measure.text}
                        </Checkbox>
                      ))}
                    </Flex>
                  </Card>
                );
              })}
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
