import { LoadingOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Input,
  Modal,
  Spin,
  Typography,
} from 'antd';
import { useState } from 'react';
import { issueLabel } from '../../engine/rules/publishValidation';
import { countChars, normalizeMultiLine } from '../../engine/rules/valueRules';
import { ledgerService } from '../../engine/service';
import type {
  PublishPreview,
  ServiceError,
  ValidationIssue,
} from '../../engine/serviceContract';
import type { ID } from '../../engine/types';
import { useServiceRequest } from '../../shared/useServiceRequest';
import { useWorkbench } from '../WorkbenchContext';

const NOTE_MAX = 200;

export interface PublishModalProps {
  ledgerId: ID;
  onClose(): void;
}

/** 发布确认框（PRD 3.5，原型 rId156）。 */
export default function PublishModal({ ledgerId, onClose }: PublishModalProps) {
  const { message, modal } = App.useApp();
  const { snapshot, reportIssues, reloadLatest } = useWorkbench();
  const request = useServiceRequest(
    () => ledgerService.preparePublish(ledgerId),
    [ledgerId],
  );
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const preview: PublishPreview | undefined = request.data;
  const noteLength = countChars(normalizeMultiLine(note));
  const noteTooLong = noteLength > NOTE_MAX;

  const finishPublished = (version: number) => {
    message.success(`已发布 V${version}`);
    onClose();
    void reloadLatest();
  };

  const verifyTimeoutResult = async (nextVersion: number) => {
    try {
      const history = await ledgerService.listPublishHistory(ledgerId);
      const done = history.find((version) => version.version === nextVersion);
      if (done) {
        finishPublished(done.version);
        return;
      }
    } catch {
      // 查询也失败时按失败处理。
    }
    message.error('本次发布失败：网络超时。请核对后重新发布');
  };

  const handleValidation = (error: ServiceError) => {
    const first = error.issues[0];
    if (!first) {
      message.error(error.message);
      return;
    }
    if (first.target === 'note') {
      setNoteError(first.message);
      return;
    }
    const issues: ValidationIssue[] = error.issues;
    reportIssues(issues);
    onClose();
    message.error(
      `${issueLabel(first, snapshot)}：${first.message}。请修正后重新发布`,
    );
  };

  const handleFailure = async (error: ServiceError, nextVersion: number) => {
    switch (error.code) {
      case 'VALIDATION':
        handleValidation(error);
        return;
      case 'CONFLICT':
        onClose();
        modal.confirm({
          title: '草稿已更新',
          content: error.message,
          okText: '继续编辑',
          cancelText: '载入最新草稿',
          onCancel: () => {
            void reloadLatest();
          },
        });
        return;
      case 'FORBIDDEN':
        message.error(error.message);
        return;
      case 'TIMEOUT':
        await verifyTimeoutResult(nextVersion);
        return;
      case 'FAILED':
        message.error(`本次发布失败：${error.message}。请核对后重新发布`);
        return;
      default:
        message.error(error.message);
    }
  };

  const handleConfirm = async () => {
    if (!preview || submitting || noteTooLong) {
      return;
    }
    setNoteError(undefined);
    setSubmitting(true);
    try {
      const version = await ledgerService.publish({
        ledgerId,
        baseDraftRev: preview.draftRev,
        note,
      });
      finishPublished(version.version);
    } catch (failure) {
      const nextVersion = Number(preview.nextVersionLabel.replace('V', ''));
      await handleFailure(failure as ServiceError, nextVersion);
    } finally {
      setSubmitting(false);
    }
  };

  const renderBody = () => {
    if (request.loading && !preview) {
      return (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <Spin />
          <div style={{ marginTop: 12, color: '#8c8c8c' }}>正在加载…</div>
        </div>
      );
    }
    if (request.error && !preview) {
      return (
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <Typography.Text type="danger">加载失败，请重新加载</Typography.Text>
          <div style={{ marginTop: 12 }}>
            <Button onClick={request.reload}>重新加载</Button>
          </div>
        </div>
      );
    }
    if (!preview) {
      return null;
    }
    return (
      <>
        <Descriptions
          column={1}
          size="small"
          bordered
          items={[
            {
              key: 'current',
              label: '当前正式版本',
              children: preview.currentVersionLabel,
            },
            {
              key: 'next',
              label: '拟发布版本',
              children: preview.nextVersionLabel,
            },
          ]}
        />
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 4 }}>版本说明</div>
          <Input.TextArea
            rows={4}
            value={note}
            placeholder="请输入版本说明，有控制台权限的人员均可查看"
            onChange={(event) => {
              setNote(event.target.value);
              setNoteError(undefined);
            }}
          />
          <div
            style={{
              marginTop: 4,
              textAlign: 'right',
              color: noteTooLong ? '#ff4d4f' : '#8c8c8c',
            }}
          >
            {noteLength}/{NOTE_MAX}
          </div>
          {noteTooLong || noteError ? (
            <div style={{ color: '#ff4d4f' }}>
              {noteTooLong ? '版本说明最多 200 字符，请缩短后发布' : noteError}
            </div>
          ) : null}
        </div>

        <Typography.Paragraph style={{ marginTop: 16, marginBottom: 0 }}>
          {`确认将『${snapshot.menu.name}』发布为 ${preview.nextVersionLabel}？发布成功后，各启用端将使用该版本。`}
        </Typography.Paragraph>

        {preview.categorySourceChanged ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 12 }}
            title="本次更换了分类来源，记录将按新来源及所用字段中的有效值归类，无有效分类值的记录将显示在『未分类』中。"
          />
        ) : null}

        {preview.pendingDeleteFields.length > 0 ? (
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 12 }}
            title="发布成功将永久清除以下字段的历史值"
            description={
              <div>
                {preview.pendingDeleteFields.map((field) => (
                  <div key={field.fieldId}>
                    {field.name}：影响 {field.impacts.join('、')}
                  </div>
                ))}
              </div>
            }
          />
        ) : null}
      </>
    );
  };

  return (
    <Modal
      open
      title="发布确认"
      width={560}
      onCancel={() => {
        if (!submitting) {
          onClose();
        }
      }}
      footer={[
        <Button
          key="cancel"
          disabled={submitting}
          onClick={() => {
            onClose();
          }}
        >
          取消
        </Button>,
        <Button
          key="confirm"
          type="primary"
          disabled={!preview || noteTooLong || submitting}
          icon={submitting ? <LoadingOutlined spin /> : undefined}
          onClick={() => {
            void handleConfirm();
          }}
        >
          {submitting ? '发布中…' : '确认发布'}
        </Button>,
      ]}
    >
      {renderBody()}
    </Modal>
  );
}
