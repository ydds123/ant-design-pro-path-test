import { HolderOutlined } from '@ant-design/icons';
import {
  Button,
  Empty,
  Flex,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { type ReactNode, useState } from 'react';
import { type Measure, readRows, writeRows } from '../shared';
import { queryTickets } from './data';
import styles from './order.module.css';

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

function SortableList<T>({
  items,
  name,
  itemKey,
  itemLabel,
  onReorder,
  renderItem,
  className,
}: {
  items: T[];
  name: string;
  itemKey: (item: T) => string;
  itemLabel: (item: T) => string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T, handle: ReactNode) => ReactNode;
  className: string;
}) {
  const [dragged, setDragged] = useState<string>();
  const [over, setOver] = useState<string>();
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    const next = items.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    onReorder(next);
  }
  function release() {
    setDragged(undefined);
    setOver(undefined);
  }
  return (
    <ol aria-label={name} className={`${styles.list} ${className}`}>
      {items.map((item, i) => {
        const key = itemKey(item);
        const handle = (
          <Button
            type="text"
            size="small"
            icon={<HolderOutlined />}
            className={styles.handle}
            draggable={items.length > 1}
            disabled={items.length < 2}
            aria-label={`拖动排序：${itemLabel(item)}`}
            aria-keyshortcuts="ArrowUp ArrowDown"
            title="拖动排序，或使用上下方向键"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', key);
              setDragged(key);
            }}
            onDragEnd={release}
            onKeyDown={(event) => {
              if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              move(i, event.key === 'ArrowUp' ? i - 1 : i + 1);
            }}
          />
        );
        return (
          <li
            key={key}
            className={styles.entry}
            data-drop={dragged !== key && over === key}
            onDragOver={(event) => {
              if (dragged === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = 'move';
              setOver(key);
            }}
            onDragLeave={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              ) {
                setOver(undefined);
              }
            }}
            onDrop={(event) => {
              if (dragged === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              move(
                items.findIndex((row) => itemKey(row) === dragged),
                i,
              );
              release();
            }}
          >
            {renderItem(item, handle)}
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderDialog({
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
  const [active, setActive] = useState(
    () => groupsFor(rows, initialTicket)[0]?.name ?? '',
  );
  const [draggedGroup, setDraggedGroup] = useState<string>();
  const [overGroup, setOverGroup] = useState<string>();
  const activeGroup =
    groups.find((group) => group.name === active) ?? groups[0];
  function moveGroup(fromName: string, toName: string) {
    setGroups((current) => {
      const from = current.findIndex((group) => group.name === fromName);
      const to = current.findIndex((group) => group.name === toName);
      if (from < 0 || to < 0 || from === to) return current;
      const next = current.slice();
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }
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
    <Modal
      open
      title="调整顺序"
      width={850}
      onCancel={onClose}
      getContainer={false}
      rootClassName="measure-modal"
      styles={{ body: { maxHeight: 'min(60vh, 545px)', overflowY: 'auto' } }}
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
              const next = groupsFor(rows, value);
              setGroups(next);
              setActive(next[0]?.name ?? '');
            }}
          />
        </Space>
        {ticket && !groups.length && <Empty description="暂无数据" />}
        {groups.length > 0 && activeGroup && (
          <>
            <Typography.Text type="secondary">
              点击页签切换分组；拖动页签左侧手柄调整分组顺序，拖动措施左侧手柄调整本组措施顺序。
            </Typography.Text>
            <div className={styles.tabs} role="tablist" aria-label="分组">
              {groups.map((group) => (
                <button
                  key={group.name}
                  type="button"
                  role="tab"
                  aria-selected={group.name === activeGroup.name}
                  className={styles.tab}
                  data-active={group.name === activeGroup.name}
                  data-drop={
                    draggedGroup !== undefined &&
                    draggedGroup !== group.name &&
                    overGroup === group.name
                  }
                  onDragOver={(event) => {
                    if (draggedGroup === undefined) return;
                    event.preventDefault();
                    setOverGroup(group.name);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (draggedGroup !== undefined)
                      moveGroup(draggedGroup, group.name);
                    setDraggedGroup(undefined);
                    setOverGroup(undefined);
                  }}
                  onClick={() => setActive(group.name)}
                >
                  <span
                    className={styles.tabHandle}
                    draggable={groups.length > 1}
                    data-disabled={groups.length < 2}
                    title="拖动调整分组顺序"
                    aria-hidden="true"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', group.name);
                      setDraggedGroup(group.name);
                    }}
                    onDragEnd={() => {
                      setDraggedGroup(undefined);
                      setOverGroup(undefined);
                    }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <HolderOutlined />
                  </span>
                  {group.name}
                </button>
              ))}
            </div>
            <SortableList
              name={`${activeGroup.name}内的措施排序`}
              className={styles.items}
              items={activeGroup.items}
              itemKey={(item) => item.id}
              itemLabel={(item) => item.text}
              onReorder={(items) =>
                setGroups((current) =>
                  current.map((groupRow) =>
                    groupRow.name === activeGroup.name
                      ? { ...groupRow, items }
                      : groupRow,
                  ),
                )
              }
              renderItem={(item, itemHandle) => (
                <Flex gap={8} align="flex-start" className={styles.item}>
                  {itemHandle}
                  <Flex vertical gap={4}>
                    <Typography.Text>{item.text}</Typography.Text>
                    <Flex wrap gap={4} aria-label="适用作业等级">
                      {item.levels.map((level) => (
                        <Tag key={level}>
                          {item.ticket === '动火作业' &&
                          !level.endsWith(item.ticket)
                            ? level + item.ticket
                            : level}
                        </Tag>
                      ))}
                    </Flex>
                  </Flex>
                </Flex>
              )}
            />
          </>
        )}
      </Space>
    </Modal>
  );
}
