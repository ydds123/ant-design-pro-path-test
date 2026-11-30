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
  Frame,
  go,
  ListBackdrop,
  readRows,
  useScene,
  writeRows,
} from '../shared';
import {
  checkImport,
  demoFilename,
  demoHeaderIssue,
  demoRowIssues,
  demoRows,
  headers,
  messages,
  type SheetIssue,
  states,
} from './data';
import { downloadTemplate } from './files';

export default function ImportPage() {
  const [scene, setScene] = useScene(states);
  const [filename, setFilename] = useState(demoFilename);
  const [resultIssues, setResultIssues] = useState<SheetIssue[]>([]);
  const [count, setCount] = useState(demoRows.length);
  const [saved, setSaved] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);

  const switching = (next: (typeof states)[number]) => {
    clearTimeout(pending.current);
    pending.current = undefined;
    setFilename(demoFilename);
    setResultIssues([]);
    setCount(demoRows.length);
    setSaved(false);
    setScene(next);
  };
  const leave = () => go('config-list');
  const submit = () => {
    if (pending.current !== undefined || scene !== '已选文件') return;
    setScene('处理中');
    pending.current = setTimeout(() => {
      pending.current = undefined;
      const existing = readRows();
      const { accepted, issues } = checkImport(demoRows, existing);
      if (issues.length) {
        setResultIssues(issues);
        setScene('逐行错误');
        return;
      }
      writeRows([...existing, ...accepted]);
      setCount(accepted.length);
      setSaved(true);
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
        ? resultIssues.length
          ? resultIssues
          : demoRowIssues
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
            <Button
              type="primary"
              onClick={() =>
                go('config-list', saved ? { imported: String(count) } : {})
              }
            >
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
              <Space wrap size={[4, 2]} aria-label="模板列">
                {Object.values(headers).map((heading) => (
                  <Tag key={heading}>{heading}</Tag>
                ))}
              </Space>
              <Typography.Text type="secondary">
                无作业级别的票种，作业级别留空。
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
                  if (!/\.xlsx?$/i.test(next.name)) {
                    setScene('文件格式错误');
                    return false;
                  }
                  setFilename(next.name);
                  setResultIssues([]);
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
                  {scene === '选择文件'
                    ? '.xls / .xlsx'
                    : '使用示例数据演示导入'}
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
                  children: <Tag color="success">{count} 条措施</Tag>,
                },
                {
                  key: 'default',
                  label: '每条措施自动带入的字段',
                  children: '确认人／人员签字／不限角色',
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
          {scene === '文件格式错误' && (
            <Alert type="error" showIcon title="请选择 .xls 或 .xlsx 文件。" />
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
