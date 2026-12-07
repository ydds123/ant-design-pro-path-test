import { ReloadOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Descriptions,
  Flex,
  Modal,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef } from 'react';
import {
  Frame,
  go,
  ListBackdrop,
  readRows,
  readSelection,
  useScene,
  writeRows,
  writeSelection,
} from '../shared';
import { deletionQuestion, states } from './data';

export default function DeleteConfirmPage() {
  const [scene, setScene] = useScene(states);
  const pending = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const rows = readRows();
  const requestedId =
    new URLSearchParams(window.location.search).get('id') || rows[0]?.id;
  const row = rows.find((item) => item.id === requestedId);
  const busy = scene === '处理中';
  const failedRead = scene === '读取失败' || !row;
  const noPermission = scene === '删除失权' || row?.deletable === false;
  const postAction = scene === '取消返回' || scene === '成功返回';
  const blocked = failedRead || noPermission || scene === '删除失败';
  const leave = () => go('config-list');
  const switching = (next: (typeof states)[number]) => {
    window.clearTimeout(timer.current);
    pending.current = false;
    setScene(next);
  };
  const reread = () => {
    const fresh = readRows().find((item) => item.id === requestedId);
    if (!fresh) {
      leave();
      return;
    }
    setScene(fresh.deletable === false ? '删除失权' : '待删除确认');
  };
  const remove = () => {
    if (pending.current || !row || blocked) return;
    pending.current = true;
    setScene('处理中');
    timer.current = window.setTimeout(() => {
      pending.current = false;
      try {
        const current = readRows();
        const target = current.find((item) => item.id === requestedId);
        if (!target) {
          setScene('读取失败');
          return;
        }
        if (target.deletable === false) {
          setScene('删除失权');
          return;
        }
        writeRows(current.filter((item) => item.id !== target.id));
        writeSelection(readSelection().filter((key) => key !== target.id));
        leave();
      } catch {
        setScene('删除失败');
      }
    }, 240);
  };

  return (
    <Frame page="P05" states={states} scene={scene} onScene={switching}>
      <ListBackdrop
        rows={
          scene === '成功返回'
            ? rows.filter((item) => item.id !== requestedId)
            : rows
        }
        hidden={!postAction}
      />
      {postAction && (
        <Flex align="center" justify="flex-end" gap="small">
          <Tag color={scene === '成功返回' ? 'success' : 'default'}>
            {scene === '成功返回' ? '已删除' : '已取消'}
          </Tag>
          <Button type="link" onClick={leave}>
            返回配置列表
          </Button>
        </Flex>
      )}
      {!postAction && (
        <Modal
          open
          getContainer={false}
          rootClassName="measure-modal"
          width={580}
          title="删除措施"
          mask={{ closable: false }}
          closable={!busy}
          onCancel={leave}
          footer={[
            <Button key="cancel" onClick={leave} disabled={busy}>
              取消
            </Button>,
            <Button
              key="delete"
              type="primary"
              danger
              disabled={blocked}
              loading={busy}
              onClick={remove}
            >
              {busy ? '处理中' : '删除'}
            </Button>,
          ]}
        >
          <Flex vertical gap="middle">
            {row && (
              <>
                <Typography.Text>{deletionQuestion(row.text)}</Typography.Text>
                <Descriptions
                  bordered
                  column={1}
                  size="small"
                  items={[
                    {
                      key: 'ticket',
                      label: '票种及等级',
                      children: (
                        <Space>
                          {row.ticket}
                          {row.levels.length
                            ? row.levels.map((level) => (
                                <Tag key={level}>{level}</Tag>
                              ))
                            : '-'}
                        </Space>
                      ),
                    },
                    {
                      key: 'group',
                      label: '分组',
                      children: row.group || '未分组',
                    },
                    {
                      key: 'text',
                      label: '措施内容',
                      children: <strong>{row.text}</strong>,
                    },
                    {
                      key: 'signers',
                      label: '签字人',
                      children: row.signers
                        .map((item) => item.join('/'))
                        .join('；'),
                    },
                  ]}
                />
              </>
            )}
            {failedRead && (
              <Alert
                showIcon
                type="error"
                title="读取失败，请重新读取。"
                action={
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={reread}
                  >
                    重新读取
                  </Button>
                }
              />
            )}
            {!failedRead && noPermission && (
              <Alert
                type="warning"
                showIcon
                title={
                  <Space>
                    删除权限<Tag color="warning">无权限</Tag>
                  </Space>
                }
                action={
                  <Button size="small" onClick={reread}>
                    重新读取
                  </Button>
                }
              />
            )}
            {!failedRead && !noPermission && scene === '删除失败' && (
              <Descriptions
                column={1}
                size="small"
                items={[
                  {
                    key: 'outcome',
                    label: '删除结果',
                    children: <Tag color="error">删除失败</Tag>,
                  },
                  {
                    key: 'cause',
                    label: '原因',
                    children: (
                      <Space>
                        无法保存删除结果
                        <Button size="small" onClick={reread}>
                          重新读取
                        </Button>
                      </Space>
                    ),
                  },
                ]}
              />
            )}
          </Flex>
        </Modal>
      )}
    </Frame>
  );
}
