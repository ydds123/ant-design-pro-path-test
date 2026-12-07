import { Alert, Button, Empty, Flex, Modal, Space, Typography } from 'antd';
import { availableColumns, chooseColumn, type Signing } from './signing';

export function SigningDialog({
  flow,
  setFlow,
  close,
  notice,
}: {
  flow: Signing;
  setFlow: (flow: Signing) => void;
  close: () => void;
  notice?: string;
}) {
  const labels = availableColumns(flow);
  return (
    <Modal
      open
      title="选择签字栏"
      getContainer={false}
      rootClassName="measure-modal"
      width={520}
      mask={{ closable: false }}
      onCancel={close}
      footer={<Button onClick={close}>取消</Button>}
    >
      <Flex vertical gap="middle">
        {!!notice && <Alert type="warning" showIcon title={notice} />}
        <Typography.Text type="secondary">{flow.group}</Typography.Text>
        {labels.length ? (
          <Space wrap>
            {labels.map((label) => (
              <Button
                key={label}
                disabled={!!notice}
                onClick={() => setFlow(chooseColumn(flow, label))}
              >
                {label}
              </Button>
            ))}
          </Space>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="当前没有可签项。"
          />
        )}
      </Flex>
    </Modal>
  );
}
