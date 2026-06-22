import type { ProFormInstance } from '@ant-design/pro-components';
import { ProForm } from '@ant-design/pro-components';
import { Modal } from 'antd';
import type { ReactNode } from 'react';
import { useEffect } from 'react';

interface FormModalProps<T = any> {
  open: boolean;
  title?: string;
  width?: number;
  readonly?: boolean;
  editData?: T | null;
  initialValues?: Record<string, any>;
  form?: ProFormInstance<T>;
  children: ReactNode;
  onClose: () => void;
  onFinish: (values: T) => Promise<boolean>;
  submitText?: string;
}

export const FormModal = <T extends Record<string, any>>({
  open,
  title,
  width = 640,
  readonly = false,
  editData,
  initialValues,
  form: externalForm,
  children,
  onClose,
  onFinish,
  submitText = '保存',
}: FormModalProps<T>) => {
  const [internalForm] = ProForm.useForm<T>();
  const form = externalForm || internalForm;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue((initialValues ?? editData ?? {}) as any);
  }, [open, form, editData, initialValues]);

  return (
    <Modal
      title={title}
      open={open}
      onCancel={onClose}
      width={width}
      footer={null}
      destroyOnClose
      centered
      styles={{ body: { maxHeight: 'calc(100vh - 180px)', overflowY: 'auto', overflowX: 'hidden' } }}
    >
      <ProForm<T>
        form={form}
        layout="vertical"
        disabled={readonly}
        initialValues={initialValues ?? editData ?? ({} as Partial<T>)}
        scrollToFirstError
        submitter={
          readonly
            ? false
            : { searchConfig: { submitText }, resetButtonProps: { children: '取消' }, onReset: onClose }
        }
        onFinish={onFinish}
      >
        {children}
      </ProForm>
    </Modal>
  );
};

export default FormModal;
