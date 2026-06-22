import { Modal } from 'antd';
import type { ReactNode } from 'react';

interface StepsModalShellProps {
  open: boolean;
  title?: ReactNode;
  width?: number;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
}

const StepsModalShell: React.FC<StepsModalShellProps> = ({
  open,
  title,
  width = 640,
  children,
  footer,
  onClose,
}) => {
  return (
    <Modal
      title={title}
      open={open}
      onCancel={onClose}
      width={width}
      footer={footer}
      destroyOnClose
      centered
      styles={{
        body: {
          maxHeight: 'calc(100vh - 180px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '32px 40px 48px',
        },
      }}
    >
      {children}
    </Modal>
  );
};

export default StepsModalShell;
