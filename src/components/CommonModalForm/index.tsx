import { ProForm } from '@ant-design/pro-components';
import type { ProFormInstance } from '@ant-design/pro-components';
import { Modal } from 'antd';
import React, { useEffect, useRef } from 'react';

export interface CommonModalFormProps<T = any> {
  open: boolean;
  title?: string;
  editingRecord?: T;
  readonly?: boolean;
  width?: number;
  onCancel: () => void;
  onSubmit?: (values: T) => void | Promise<void>;
  children: React.ReactNode;
}

function CommonModalForm<T extends Record<string, any>>({
  open,
  title,
  editingRecord,
  readonly = false,
  width = 720,
  onCancel,
  onSubmit,
  children,
}: CommonModalFormProps<T>) {
  const formRef = useRef<ProFormInstance>();
  const isEdit = !!editingRecord;

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      formRef.current?.setFieldsValue(editingRecord);
    } else {
      formRef.current?.resetFields();
    }
  }, [open, editingRecord]);

  const modalTitle = title || (readonly ? '详情' : isEdit ? '编辑' : '新增');

  return (
    <Modal
      open={open}
      title={modalTitle}
      onCancel={onCancel}
      footer={null}
      width={width}
      destroyOnHidden
    >
      <ProForm
        formRef={formRef}
        readonly={readonly}
        submitter={{
          render: readonly
            ? false
            : (_, dom) => <div style={{ textAlign: 'right' }}>{dom}</div>,
          searchConfig: {
            submitText: isEdit ? '保存' : '提交',
            resetText: '取消',
          },
          resetButtonProps: {
            onClick: onCancel,
          },
        }}
        onFinish={async (values) => {
          if (onSubmit) {
            await onSubmit(values as T);
          }
          onCancel();
        }}
      >
        {children}
      </ProForm>
    </Modal>
  );
}

export default CommonModalForm;
