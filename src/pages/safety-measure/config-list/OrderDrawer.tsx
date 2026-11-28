import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import {
  Button,
  Card,
  Drawer,
  Empty,
  Flex,
  Select,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { type Measure, readRows, writeRows } from '../shared';
import { queryTickets } from './data';

function groupsFor(rows: Measure[], ticket: string) {
  const groups = new Map<string, Measure[]>();
  for (const row of rows.filter((item) => item.ticket === ticket)) {
    const name = row.group || '未分组';
    const items = groups.get(name) || [];
    items.push(row);
    groups.set(name, items);
  }
  return Array.from(groups, ([name, items]) => ({ name, items }));
}

function shifted<T>(items: T[], index: number, step: number) {
  const next = [...items];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  return next;
}

function Moves({
  name,
  index,
  length,
  move,
}: {
  name: string;
  index: number;
  length: number;
  move: (step: number) => void;
}) {
  return (
    <Space size={2}>
      <Button
        aria-label={`上移${name}`}
        size="small"
        icon={<ArrowUpOutlined />}
        disabled={index === 0}
        onClick={() => move(-1)}
      />
      <Button
        aria-label={`下移${name}`}
        size="small"
        icon={<ArrowDownOutlined />}
        disabled={index === length - 1}
        onClick={() => move(1)}
      />
    </Space>
  );
}

export default function OrderDrawer({
  rows,
  initialTicket,
  onClose,
  onSaved,
}: {
  rows: Measure[];
  initialTicket: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [ticket, setTicket] = useState(initialTicket);
  const [groups, setGroups] = useState(() => groupsFor(rows, initialTicket));
  function save() {
    const rank = new Map(
      groups
        .flatMap((group) => group.items)
        .map((row, index) => [row.id, index]),
    );
    const fresh = readRows();
    const ordered = fresh
      .filter((row) => row.ticket === ticket)
      .sort(
        (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
      );
    let next = 0;
    writeRows(
      fresh.map((row) => (row.ticket === ticket ? ordered[next++] : row)),
    );
    onSaved();
  }
  return (
    <Drawer
      open
      title="调整顺序"
      size={560}
      onClose={onClose}
      getContainer={false}
      rootStyle={{ position: 'absolute' }}
      footer={
        <Flex justify="end" gap={8}>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" disabled={!groups.length} onClick={save}>
            保存
          </Button>
        </Flex>
      }
    >
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <Space>
          <Typography.Text>票种</Typography.Text>
          <Select
            aria-label="排序票种"
            placeholder="请选择票种"
            style={{ width: 200 }}
            options={queryTickets.map((value) => ({ value, label: value }))}
            value={ticket || undefined}
            onChange={(value) => {
              setTicket(value);
              setGroups(groupsFor(rows, value));
            }}
          />
        </Space>
        {ticket && !groups.length && <Empty description="暂无数据" />}
        {groups.map((group, i) => (
          <Card
            key={group.name}
            size="small"
            title={group.name}
            extra={
              <Moves
                name={group.name}
                index={i}
                length={groups.length}
                move={(step) => setGroups(shifted(groups, i, step))}
              />
            }
          >
            <Flex vertical gap={8}>
              {group.items.map((item, j) => (
                <Flex
                  key={item.id}
                  justify="space-between"
                  align="center"
                  gap={8}
                >
                  <Typography.Text>{item.text}</Typography.Text>
                  <Moves
                    name={item.text}
                    index={j}
                    length={group.items.length}
                    move={(step) =>
                      setGroups(
                        groups.map((g, k) =>
                          k === i
                            ? { ...g, items: shifted(g.items, j, step) }
                            : g,
                        ),
                      )
                    }
                  />
                </Flex>
              ))}
            </Flex>
          </Card>
        ))}
      </Space>
    </Drawer>
  );
}
