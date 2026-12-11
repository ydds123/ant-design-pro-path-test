import type { ProColumns } from '@ant-design/pro-components';
import { Button, Modal, Result } from 'antd';
import { CommonTable } from '@/components';
import { ledgerService } from '../engine/service';
import type { PublishedVersion } from '../engine/types';
import { DASH, fmtDateTimeSec } from '../shared/format';
import { useServiceRequest } from '../shared/useServiceRequest';

export interface VersionNotesModalProps {
  ledgerId: string;
  menuName: string;
  onClose: () => void;
}

/**
 * 版本说明弹窗（PRD 3.1「查看版本说明」）：只读，底部只有「关闭」。
 * 每次打开重新读取全部成功发布记录，关闭不会触发树表重载。
 */
export default function VersionNotesModal({
  ledgerId,
  menuName,
  onClose,
}: VersionNotesModalProps) {
  const history = useServiceRequest(
    () => ledgerService.listPublishHistory(ledgerId),
    [ledgerId],
  );
  const users = useServiceRequest(() => ledgerService.listUsers(), []);

  const userName = (userId: string): string =>
    users.data?.find((user) => user.id === userId)?.name ?? DASH;

  const reload = () => {
    history.reload();
    if (users.error) {
      users.reload();
    }
  };

  const columns: ProColumns<PublishedVersion>[] = [
    {
      title: '操作人',
      dataIndex: 'publishedBy',
      width: 120,
      render: (_, row) => userName(row.publishedBy),
    },
    {
      title: '操作时间',
      dataIndex: 'publishedAt',
      width: 180,
      render: (_, row) => fmtDateTimeSec(row.publishedAt),
    },
    {
      title: '对应版本',
      dataIndex: 'version',
      width: 100,
      render: (_, row) => `V${row.version}`,
    },
    {
      title: '版本说明',
      dataIndex: 'note',
      render: (_, row) =>
        row.note ? (
          <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {row.note}
          </div>
        ) : (
          DASH
        ),
    },
  ];

  return (
    <Modal
      title={`版本说明 - ${menuName}`}
      open
      width={760}
      onCancel={onClose}
      destroyOnHidden
      footer={<Button onClick={onClose}>关闭</Button>}
    >
      {history.error ? (
        <Result
          status="error"
          title="版本说明加载失败"
          extra={<Button onClick={reload}>重新加载</Button>}
        />
      ) : (
        <CommonTable<PublishedVersion>
          rowKey="version"
          search={false}
          options={false}
          pagination={false}
          tableLayout="fixed"
          scroll={{ y: 360 }}
          dataSource={history.data ?? []}
          loading={history.loading}
          locale={{
            emptyText: history.loading ? '正在加载版本说明…' : DASH,
          }}
          columns={columns}
        />
      )}
    </Modal>
  );
}
