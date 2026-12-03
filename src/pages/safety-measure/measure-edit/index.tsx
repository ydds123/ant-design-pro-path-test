import { ProForm } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Typography,
  theme,
} from 'antd';
import { type CSSProperties, useRef, useState } from 'react';
import {
  customTicket,
  hasTicketLevels,
  queryTickets,
} from '../config-list/data';
import { blankMarker, contentKind } from '../measureContent';
import {
  baseRows,
  Frame,
  go,
  ListBackdrop,
  type Measure,
  readRows,
  useScene,
  writeRows,
} from '../shared';
import {
  duplicateMessage,
  duplicateOf,
  feedback,
  options,
  roleError,
  sameDuplicateKey,
  states,
  stopped,
  textLength,
  ticketLevels,
} from './data';
import styles from './editor.module.css';
import FieldTable from './FieldTable';
import {
  defaultSignature,
  fieldApplicability,
  invalidFieldRows,
  signatureType,
  toConfigRows,
  withConfigRows,
} from './fieldRows';

function loadForm(scene: string) {
  const rows = readRows();
  const requested = new URLSearchParams(window.location.search).get('id');
  const found = requested
    ? rows.find((row) => row.id === requested)
    : (scene === '编辑回显' &&
        rows.find((row) => row.id === 'C' && row.editable)) ||
      rows.find((row) => row.editable);
  let record = structuredClone(found ?? baseRows[0]);
  const isNew = ['新建', '无作业级别', '重复配置'].includes(scene);
  if (isNew) record.id = crypto.randomUUID();
  if (!isNew && !found) {
    return {
      record: {
        ...record,
        id: requested || '',
        ticket: '',
        levels: [],
        group: '',
        text: '',
        signers: [],
        fields: [],
      },
      isNew,
      legacyCopy: undefined,
      unavailable: true,
    };
  }
  if (['最后一项', '失效角色', '资格未选'].includes(scene)) {
    delete record.configFields;
    delete record.signerApplicabilities;
  }
  if (scene === '新建' || scene === '无作业级别') {
    record = withConfigRows(
      {
        ...record,
        ticket: scene === '无作业级别' ? customTicket : '',
        levels: [],
        group: '',
        text: '',
      },
      [defaultSignature()],
    );
  } else if (scene === '最后一项') {
    record.signers = [['制定人']];
    record.signerNames = ['确认人'];
  } else if (scene === '失效角色') {
    record.signers = [[stopped], ['落实人']];
    record.signerNames = ['制定人', '落实人'];
  } else if (scene === '资格未选') {
    record.signers = [[]];
    record.signerNames = ['确认人'];
  } else if (scene === '超长正文') {
    record.text = baseRows[0].text.repeat(
      Math.ceil(257 / baseRows[0].text.length),
    );
  }
  const legacyCopy =
    scene === '存量重复' ? { ...record, id: 'legacy-copy' } : undefined;
  const unavailable = !isNew && !found?.editable;
  return { record, isNew, legacyCopy, unavailable };
}

function Editor({ scene }: { scene: string }) {
  const { token } = theme.useToken();
  const [initial] = useState(() => loadForm(scene));
  const [draft, setDraft] = useState(initial.record);
  const [phase, setPhase] = useState(scene);
  const [attempted, setAttempted] = useState(false);
  const committing = useRef(false);
  const [notice, setNotice] = useState('');
  const busy = phase === '处理中';
  const recheck =
    ['读取失败', '保存结果未知', '已保存回读失败'].includes(phase) ||
    initial.unavailable;
  const locked = busy || recheck;
  const referenceRows = readRows();
  if (initial.legacyCopy) referenceRows.push(initial.legacyCopy);
  const duplicate = duplicateOf(draft, referenceRows);
  const legacy = !initial.isNew && sameDuplicateKey(draft, initial.record);
  const length = textLength(draft.text);
  const fields = toConfigRows(draft);
  const withLevels = hasTicketLevels(draft.ticket);
  const invalidRoles = roleError(draft);
  const invalidFields = invalidFieldRows(fields);
  const missingApplicability = fields.findIndex(
    (field) =>
      field.type === signatureType && !fieldApplicability(field).length,
  );
  const entryFailure = [
    '失效角色',
    '资格未选',
    '重复配置',
    '超长正文',
  ].includes(scene);
  const conflictText = duplicate && !legacy ? duplicateMessage(duplicate) : '';
  const error =
    (attempted || entryFailure) &&
    (length > 256
      ? feedback.length
      : missingApplicability >= 0
        ? `第 ${missingApplicability + 1} 行签字字段至少选择一个适用范围。`
        : invalidRoles || (invalidFields ? feedback.invalid : conflictText));
  const warning =
    legacy && duplicate
      ? `该配置与第 ${referenceRows.findIndex((row) => row.id === duplicate.id) + 1} 条重复，建议清理`
      : '';
  const response =
    phase === '读取失败' || initial.unavailable
      ? feedback.read
      : phase === '保存结果未知'
        ? feedback.unknown
        : phase === '已保存回读失败'
          ? feedback.saved
          : notice || error || warning;
  const change = (patch: Partial<Measure>) => {
    setDraft({ ...draft, ...patch });
    setNotice('');
  };
  function reread() {
    if (initial.unavailable || phase === '已保存回读失败') {
      go('config-list');
      return;
    }
    const latest = readRows().find((row) => row.id === draft.id);
    if (!initial.isNew && !latest?.editable) {
      setPhase('读取失败');
      return;
    }
    if (phase === '读取失败' && latest) setDraft(structuredClone(latest));
    setPhase('编辑回显');
    setNotice('');
  }
  function save() {
    if (locked || committing.current) return;
    setAttempted(true);
    if (length > 256 || invalidFields || invalidRoles || conflictText) return;
    if (
      !draft.text.trim() ||
      !queryTickets.includes(draft.ticket) ||
      (withLevels &&
        (!draft.levels.length ||
          draft.levels.some(
            (level) => !ticketLevels[draft.ticket].includes(level),
          )))
    ) {
      setNotice(feedback.invalid);
      return;
    }
    const rows = readRows();
    if (
      !initial.isNew &&
      !rows.some((row) => row.id === draft.id && row.editable)
    ) {
      setPhase('读取失败');
      return;
    }
    const currentDuplicate = duplicateOf(draft, rows);
    if (currentDuplicate && !legacy) {
      setNotice(duplicateMessage(currentDuplicate));
      return;
    }
    const record = {
      ...withConfigRows(draft, fields),
      contentType: contentKind(draft.text),
    };
    committing.current = true;
    setPhase('处理中');
    writeRows(
      initial.isNew
        ? [...rows, record]
        : rows.map((row) => (row.id === record.id ? record : row)),
    );
    go('config-list');
  }
  return (
    <Modal
      open
      getContainer={false}
      rootClassName="measure-modal"
      width={1050}
      title={initial.isNew ? '新增措施' : '修改措施'}
      mask={{ closable: false }}
      closable={!busy}
      onCancel={() => go('config-list')}
      styles={{
        body: {
          maxHeight: 'min(63vh, 565px)',
          overflowY: 'auto',
          paddingRight: 4,
        },
      }}
      footer={
        <div>
          {response && (
            <Alert
              style={{ marginBottom: 9, textAlign: 'left' }}
              showIcon
              type={
                response === warning || phase === '保存结果未知'
                  ? 'warning'
                  : 'error'
              }
              title={response}
              action={
                recheck ? (
                  <Button size="small" onClick={reread}>
                    重新读取
                  </Button>
                ) : undefined
              }
            />
          )}
          <div className={styles.actions}>
            <Button disabled={busy} onClick={() => go('config-list')}>
              取消
            </Button>
            <Button
              type="primary"
              disabled={locked}
              loading={busy}
              onClick={save}
            >
              {busy ? '处理中' : '保存'}
            </Button>
          </div>
        </div>
      }
    >
      <ProForm submitter={false} component={false} layout="vertical">
        <div
          className={styles.editor}
          style={
            { '--measure-editor-divider': token.colorSplit } as CSSProperties
          }
        >
          <section className={styles.section}>
            <h3>适用范围</h3>
            <div className={styles.inputs}>
              <Form.Item label="票种" required>
                <Select
                  aria-label="票种"
                  style={{ width: '100%' }}
                  disabled={locked}
                  value={draft.ticket || undefined}
                  placeholder="请选择票种"
                  options={options(queryTickets)}
                  onChange={(ticket) => change({ ticket, levels: [] })}
                />
              </Form.Item>
              <Form.Item label="适用等级" required={withLevels}>
                <Select
                  aria-label="适用等级"
                  style={{ width: '100%' }}
                  mode="multiple"
                  disabled={locked || !withLevels}
                  value={draft.levels}
                  options={options(ticketLevels[draft.ticket] || [])}
                  placeholder={
                    draft.ticket && !withLevels ? '该票种无作业级别' : '请选择'
                  }
                  onChange={(levels) => change({ levels })}
                />
              </Form.Item>
            </div>
            <Form.Item label="分组">
              <Input
                aria-label="分组"
                disabled={locked}
                value={draft.group}
                placeholder="请输入分组"
                onChange={(e) => change({ group: e.target.value })}
              />
            </Form.Item>
          </section>
          <section className={styles.section}>
            <h3>措施内容</h3>
            <Space size="small" style={{ marginBottom: 6 }}>
              <Typography.Text type="secondary">
                内容类型：{contentKind(draft.text)}
              </Typography.Text>
              <Button
                disabled={locked}
                onClick={() => change({ text: `${draft.text}${blankMarker}` })}
              >
                插入填空
              </Button>
            </Space>
            <Input.TextArea
              aria-label="措施内容"
              rows={2}
              value={draft.text}
              disabled={locked}
              status={length > 256 ? 'error' : undefined}
              onChange={(e) => change({ text: e.target.value })}
            />
            <div style={{ textAlign: 'right' }}>
              <Typography.Text type={length > 256 ? 'danger' : 'secondary'}>
                {length} / 256
              </Typography.Text>
            </div>
          </section>
          <section className={`${styles.section} ${styles.tableSection}`}>
            <Space style={{ marginBottom: 6 }}>
              <h3 style={{ margin: 0 }}>字段配置</h3>
              <Typography.Text type="secondary">
                角色来源：角色管理
              </Typography.Text>
            </Space>
            <FieldTable
              value={fields}
              disabled={locked}
              inactive={scene === '失效角色'}
              onChange={(next) => change(withConfigRows(draft, next))}
            />
            <Typography.Text
              type="secondary"
              style={{ display: 'block', marginTop: 8 }}
            >
              至少保留一行人员签字，最后一行不可删除，也不能改为单行文本。
            </Typography.Text>
          </section>
        </div>
      </ProForm>
    </Modal>
  );
}

export default function MeasureEdit() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P02" states={states} scene={scene} onScene={setScene}>
      <ListBackdrop />
      <Editor key={scene} scene={scene} />
    </Frame>
  );
}
