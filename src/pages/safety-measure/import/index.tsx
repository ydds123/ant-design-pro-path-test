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
import {
  baseRows,
  Frame,
  go,
  ListBackdrop,
  readRows,
  useScene,
  writeRows,
} from '../shared';
import {
  demoFilename,
  demoHeaderIssue,
  demoRowIssues,
  messages,
  type SheetIssue,
  states,
} from './data';
import { checkFile, downloadTemplate, exampleSheet, readFile } from './files';

export default function ImportPage() {
  const [scene, setScene] = useScene(states);
  const [file, setFile] = useState<File>();
  const [issues, setIssues] = useState<SheetIssue[]>();
  const generation = useRef(0);
  const submitting = useRef(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const switching = (next: (typeof states)[number]) => {
    generation.current++;
    submitting.current = false;
    setFile(undefined);
    setIssues(undefined);
    setScene(next);
  };
  const leave = () => {
    generation.current++;
    go('config-list');
  };
  const submit = async () => {
    if (submitting.current || scene !== '已选文件') return;
    const revision = ++generation.current;
    submitting.current = true;
    setScene('处理中');
    try {
      const sheets = file
        ? await readFile(file)
        : exampleSheet(baseRows.map((row) => ({ ...row, group: '' })));
      if (revision !== generation.current) return;
      const current = readRows();
      const result = checkFile(sheets, current);
      if (result.issues.length) {
        setIssues(result.issues);
        setScene(
          result.issues.some((issue) => issue.line === undefined)
            ? '表头错误'
            : '逐行错误',
        );
        return;
      }
      writeRows([...current, ...result.rows]);
      go('config-list', { imported: String(result.rows.length) });
    } catch {
      if (revision === generation.current) setScene('读取失败');
    } finally {
      if (revision === generation.current) submitting.current = false;
    }
  };

  const uploading = scene === '处理中';
  const complete = scene === '导入成功';
  const unknown = scene === '结果未知' || scene === '已保存回读失败';
  const blocked = scene === '读取失败';
  const errors =
    scene === '表头错误' || scene === '逐行错误'
      ? (issues ?? (scene === '表头错误' ? [demoHeaderIssue] : demoRowIssues))
      : [];
  const replacementAllowed = !uploading && !unknown && !complete;
  const filename = file?.name || demoFilename;
  const reread = async () => {
    if (unknown) {
      leave();
      return;
    }
    const revision = ++generation.current;
    try {
      if (file) await readFile(file);
      if (revision !== generation.current) return;
      setIssues(undefined);
      setScene('已选文件');
    } catch {
      if (revision === generation.current) setScene('读取失败');
    }
  };
  const download = async () => {
    try {
      await downloadTemplate();
    } catch {
      setScene('读取失败');
    }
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
              onClick={download}
              disabled={uploading}
            >
              下载模板
            </Button>
          </Flex>
          {!complete && (
            <>
              <Typography.Text strong>导入文件</Typography.Text>
              <Upload.Dragger
                accept=".xls,.xlsx"
                maxCount={1}
                multiple={false}
                disabled={!replacementAllowed}
                openFileDialogOnClick={replacementAllowed}
                showUploadList={false}
                beforeUpload={(next) => {
                  generation.current++;
                  submitting.current = false;
                  setFile(next);
                  setIssues(undefined);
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
              title="导入结果"
              bordered
              column={1}
              size="small"
              items={[
                { key: 'file', label: '文件', children: filename },
                {
                  key: 'count',
                  label: '已导入',
                  children: <Tag color="success">{baseRows.length} 条措施</Tag>,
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
