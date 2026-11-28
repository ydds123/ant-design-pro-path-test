import {
  DownloadOutlined,
  FileExcelOutlined,
  InboxOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Descriptions,
  Flex,
  Modal,
  Space,
  Tag,
  Typography,
  Upload,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Frame, go, ListBackdrop, useScene } from '../shared';
import {
  demoFilename,
  demoHeaderIssue,
  demoRowIssues,
  messages,
  sampleCount,
  states,
} from './data';
import { downloadTemplate } from './files';

export default function ImportPage() {
  const [scene, setScene] = useScene(states);
  const [filename, setFilename] = useState(demoFilename);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);

  const switching = (next: (typeof states)[number]) => {
    clearTimeout(pending.current);
    pending.current = undefined;
    setFilename(demoFilename);
    setScene(next);
  };
  const leave = () => go('config-list');
  const submit = () => {
    if (pending.current !== undefined || scene !== '已选文件') return;
    setScene('处理中');
    pending.current = setTimeout(() => {
      pending.current = undefined;
      setScene('导入成功');
    }, 450);
  };

  const uploading = scene === '处理中';
  const complete = scene === '导入成功';
  const unknown = scene === '结果未知' || scene === '已保存回读失败';
  const blocked = scene === '读取失败';
  const errors =
    scene === '表头错误'
      ? [demoHeaderIssue]
      : scene === '逐行错误'
        ? demoRowIssues
        : [];
  const replacementAllowed = !uploading && !unknown && !complete;
  const reread = () => {
    if (unknown) leave();
    else setScene('已选文件');
  };

  return (
    <Frame page="P04" states={states} scene={scene} onScene={switching}>
      <ListBackdrop />
      <Modal
        open
        getContainer={false}
        rootClassName="measure-modal"
        width={670}
        title="导入安全措施"
        mask={{ closable: false }}
        closable={!uploading}
        onCancel={leave}
        footer={
          complete ? (
            <Button type="primary" onClick={leave}>
              返回列表
            </Button>
          ) : (
            [
              <Button key="cancel" onClick={leave} disabled={uploading}>
                取消
              </Button>,
              <Button
                key="submit"
                type="primary"
                loading={uploading}
                disabled={scene !== '已选文件'}
                onClick={submit}
              >
                {uploading ? '处理中' : '导入'}
              </Button>,
            ]
          )
        }
      >
        <Flex vertical gap="middle">
          <Flex justify="space-between" align="center" wrap="wrap" gap="small">
            <Space>
              <Typography.Text strong>导入模板</Typography.Text>
              <Typography.Text type="secondary">
                Excel · .xls / .xlsx
              </Typography.Text>
            </Space>
            <Button
              type="link"
              icon={<DownloadOutlined />}
              onClick={downloadTemplate}
              disabled={uploading}
            >
              下载模板
            </Button>
          </Flex>
          {!complete && (
            <>
              <Typography.Text type="secondary">
                措施正文含空白括号（　）时自动识别为填空，其余识别为文本。
              </Typography.Text>
              <Typography.Text strong>导入文件</Typography.Text>
              <Upload.Dragger
                accept=".xls,.xlsx"
                maxCount={1}
                multiple={false}
                disabled={!replacementAllowed}
                openFileDialogOnClick={replacementAllowed}
                showUploadList={false}
                beforeUpload={(next) => {
                  setFilename(next.name);
                  setScene('已选文件');
                  return false;
                }}
              >
                <p className="ant-upload-drag-icon">
                  {scene === '选择文件' ? (
                    <InboxOutlined />
                  ) : (
                    <FileExcelOutlined />
                  )}
                </p>
                <p className="ant-upload-text">
                  {scene === '选择文件' ? '选择或拖入文件' : filename}
                </p>
                <p className="ant-upload-hint">
                  {scene === '选择文件' ? '.xls / .xlsx' : 'Excel 工作簿'}
                </p>
              </Upload.Dragger>
            </>
          )}
          {complete && (
            <Descriptions
              title="导入结果（演示）"
              bordered
              column={1}
              size="small"
              items={[
                { key: 'file', label: '文件', children: filename },
                {
                  key: 'count',
                  label: '已导入',
                  children: <Tag color="success">{sampleCount} 条措施</Tag>,
                },
              ]}
            />
          )}
          {errors.length > 0 && (
            <Flex vertical gap="small" role="status">
              <Space>
                <Typography.Text strong>校验结果</Typography.Text>
                <Tag color="error">{errors.length} 项错误</Tag>
              </Space>
              {errors.map(({ sheet, line, field, reason }) => (
                <Alert
                  key={`${sheet}-${line}-${field}-${reason}`}
                  showIcon
                  type="error"
                  title={
                    line === undefined
                      ? messages.header(field)
                      : messages.row(line, field, reason)
                  }
                  description={sheet}
                />
              ))}
            </Flex>
          )}
          {(unknown || blocked) && (
            <Alert
              showIcon
              type={blocked ? 'error' : 'warning'}
              title={
                scene === '结果未知'
                  ? messages.unknown
                  : scene === '已保存回读失败'
                    ? messages.saved
                    : messages.read
              }
              action={
                <Button size="small" icon={<ReloadOutlined />} onClick={reread}>
                  重新读取
                </Button>
              }
            />
          )}
        </Flex>
      </Modal>
    </Frame>
  );
}
