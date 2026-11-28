import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { ProForm } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Modal,
  Select,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { queryTickets } from '../config-list/data';
import { feedback, options } from '../measure-edit/data';
import FieldsEditor from '../measure-edit/FieldsEditor';
import { textType } from '../measure-edit/fieldRows';
import RoleSelect from '../measure-edit/RoleSelect';
import { Frame, go, ListBackdrop, useScene } from '../shared';
import {
  emptyTemplate,
  fixture,
  invalidSigner,
  readTemplate,
  saveTemplate,
  states,
  type Template,
  type TemplateScene,
} from './data';

const ticketOptions = options(queryTickets);
const alertText = {
  读取失败: feedback.read,
  结果未知: feedback.unknown,
  保存后回读失败: feedback.saved,
};

function Editor({
  scene,
  incomingTicket,
}: {
  scene: TemplateScene;
  incomingTicket: string;
}) {
  const [ticket, setTicket] = useState(
    incomingTicket || (scene === '选择票种' ? '' : '动火作业'),
  );
  const [draft, setDraft] = useState<Template | null>(() => {
    if (!ticket || scene === '未配置') return null;
    if (scene === '签字项无效') return emptyTemplate();
    return readTemplate(ticket) ?? (scene === '已配置' ? fixture() : null);
  });
  const [saved, setSaved] = useState(
    !!ticket &&
      scene !== '未配置' &&
      (!!readTemplate(ticket) || scene === '已配置'),
  );
  const [status, setStatus] = useState(scene);
  const [showValidation, setShowValidation] = useState(scene === '签字项无效');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const loading = status === '读取中';
  const busy = status === '处理中';
  const noRead = status === '读取失败';
  const problem =
    status === '读取失败' ||
    status === '结果未知' ||
    status === '保存后回读失败'
      ? alertText[status]
      : undefined;
  const blocked = loading || busy || !!problem;
  const statusLabel =
    noRead || status === '保存后回读失败'
      ? '读取失败'
      : loading
        ? '读取中'
        : saved
          ? '已配置'
          : '未配置';
  const badIndex = draft && showValidation ? invalidSigner(draft) : -1;
  const unsupportedField = draft?.fields.some(
    (field) => field.type !== textType,
  );
  const close = () =>
    go('config-list', incomingTicket ? { ticket: incomingTicket } : {});
  const read = (next: string) => {
    const data = next ? readTemplate(next) : null;
    setTicket(next);
    setDraft(data);
    setSaved(!!data);
    setShowValidation(false);
    setStatus(next ? (data ? '已配置' : '未配置') : '选择票种');
  };
  const save = () => {
    if (blocked || !draft || !ticket) return;
    if (
      unsupportedField ||
      invalidSigner(draft) >= 0 ||
      draft.signers.length === 0
    ) {
      setShowValidation(true);
      return;
    }
    setStatus('处理中');
    timer.current = setTimeout(() => {
      saveTemplate(ticket, draft);
      close();
    }, 350);
  };
  return (
    <>
      <ListBackdrop />
      <Modal
        open
        getContainer={false}
        rootClassName="measure-modal"
        width={780}
        title={
          <Space>
            新增措施模板
            {ticket && (
              <Tag
                color={
                  noRead || status === '保存后回读失败'
                    ? 'error'
                    : saved
                      ? 'green'
                      : 'default'
                }
              >
                {statusLabel}
              </Tag>
            )}
          </Space>
        }
        onCancel={() => {
          if (!busy) close();
        }}
        mask={{ closable: false }}
        closable={!busy}
        footer={
          <Flex justify="end" gap={8}>
            <Button disabled={busy} onClick={close}>
              取消
            </Button>
            <Button
              type="primary"
              loading={busy}
              disabled={!ticket || !draft || blocked}
              onClick={save}
            >
              {busy ? '处理中' : '保存'}
            </Button>
          </Flex>
        }
      >
        <ProForm
          layout="vertical"
          submitter={false}
          disabled={busy}
          onFinish={async () => {
            save();
          }}
        >
          <Space orientation="vertical" size={14} style={{ width: '100%' }}>
            <Card size="small">
              <Flex gap={12} align="center">
                <label htmlFor="template-ticket">
                  <Typography.Text strong>票种</Typography.Text>
                </label>
                <Select
                  id="template-ticket"
                  placeholder="请选择"
                  style={{ width: 210 }}
                  options={ticketOptions}
                  value={ticket || undefined}
                  disabled={busy}
                  onChange={(value) => read(value ?? '')}
                  allowClear
                />
              </Flex>
            </Card>
            {problem && (
              <Alert
                type={status === '结果未知' ? 'warning' : 'error'}
                showIcon
                title={problem}
                action={
                  <Button size="small" onClick={() => read(ticket)}>
                    重新读取
                  </Button>
                }
              />
            )}
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : !ticket ? (
              <Empty description="请选择" />
            ) : !draft ? (
              !problem && (
                <Empty description="暂无数据">
                  <Button
                    icon={<PlusOutlined />}
                    onClick={() => setDraft(emptyTemplate())}
                  >
                    新增模板
                  </Button>
                </Empty>
              )
            ) : (
              <>
                <Card title="自定义字段" size="small">
                  {showValidation && unsupportedField && (
                    <Alert type="error" showIcon title={feedback.invalid} />
                  )}
                  <FieldsEditor
                    value={draft.fields}
                    disabled={blocked}
                    onChange={(fields) => setDraft({ ...draft, fields })}
                  />
                </Card>
                <Card
                  title="签字人"
                  size="small"
                  extra={
                    <Button
                      type="link"
                      size="small"
                      disabled={blocked}
                      icon={<PlusOutlined />}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          signers: [
                            ...draft.signers,
                            { key: crypto.randomUUID(), roles: [] },
                          ],
                        })
                      }
                    >
                      添加签字人
                    </Button>
                  }
                >
                  <Space
                    orientation="vertical"
                    size={10}
                    style={{ width: '100%' }}
                  >
                    {draft.signers.map((item, index) => (
                      <div key={item.key}>
                        <Flex align="center" gap={10} wrap>
                          <Typography.Text>签字人 {index + 1}</Typography.Text>
                          <div style={{ flex: 1, minWidth: 280 }}>
                            <RoleSelect
                              value={item.roles}
                              disabled={blocked}
                              label={`签字人 ${index + 1} 资格`}
                              onChange={(roles) =>
                                setDraft({
                                  ...draft,
                                  signers: draft.signers.map((signer) =>
                                    signer.key === item.key
                                      ? { ...signer, roles }
                                      : signer,
                                  ),
                                })
                              }
                            />
                          </div>
                          <Button
                            type="text"
                            aria-label={`移除签字人 ${index + 1}`}
                            icon={<DeleteOutlined />}
                            disabled={blocked || draft.signers.length === 1}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                signers: draft.signers.filter(
                                  (signer) => signer.key !== item.key,
                                ),
                              })
                            }
                          />
                        </Flex>
                        {badIndex === index && (
                          <Alert
                            style={{ marginTop: 8 }}
                            type="error"
                            showIcon
                            title={`措施「新增措施模板」的签字项「${index + 1}」配置无效，请至少保留一个合格的签字人配置。`}
                          />
                        )}
                      </div>
                    ))}
                  </Space>
                </Card>
              </>
            )}
          </Space>
        </ProForm>
      </Modal>
    </>
  );
}

export default function NewMeasureTemplate() {
  const [scene, setScene] = useScene(states);
  const incoming =
    new URLSearchParams(window.location.search).get('ticket') ?? '';
  const ticket = ticketOptions.some((option) => option.value === incoming)
    ? incoming
    : '';
  return (
    <Frame page="P07" states={states} scene={scene} onScene={setScene}>
      <Editor
        key={`${scene}:${ticket}`}
        scene={scene}
        incomingTicket={ticket}
      />
    </Frame>
  );
}
