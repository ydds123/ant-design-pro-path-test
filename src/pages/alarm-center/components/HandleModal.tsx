import { CommonModalForm } from '@/components';
import { Input } from 'antd';
import type { FC } from 'react';
import { useState, useEffect } from 'react';

interface HandleModalProps {
  open: boolean;
  title: '处理' | '忽略';
  onFinish: (desc: string) => void;
  onCancel: () => void;
}

const HandleModal: FC<HandleModalProps> = ({ open, title, onFinish, onCancel }) => {
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setDesc(''); setError(''); }
  }, [open]);

  const handleSubmit = () => {
    if (!desc.trim()) {
      setError('请填写说明');
      return;
    }
    onFinish(desc.trim());
  };

  return (
    <CommonModalForm
      open={open}
      title={title}
      width={520}
      onCancel={onCancel}
      onSubmit={handleSubmit}
    >
      <div style={{ marginBottom: 8, color: 'rgba(0,0,0,0.65)' }}>
        {title === '处理' ? '处理后该报警将标记为已处理' : '忽略后该报警将标记为已忽略'}
      </div>
      <Input.TextArea
        rows={4}
        status={error ? 'error' : undefined}
        placeholder={title === '处理' ? '请输入处理说明' : '请输入忽略说明'}
        value={desc}
        onChange={(e) => { setDesc(e.target.value); setError(''); }}
      />
      {error && <div style={{ color: '#ff4d4f', fontSize: 12, marginTop: 4 }}>{error}</div>}
    </CommonModalForm>
  );
};

export default HandleModal;
