import { PrinterOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { Frame, useScene } from '../shared';
import { itemName } from '../single-sign/data';
import {
  type AuditEntry,
  activeSignerIndices,
  demoTicket,
  displayFields,
  implementer,
  preparedText,
  readTicket,
  type Ticket,
  type TicketMeasure,
  ticketNumber,
  timeLabel,
  unit,
  validSignature,
} from '../ticket';
import { legacyRows } from '../ticket-detail/data';
import { longContent, printTypes, states } from './data';
import styles from './print.module.css';

function Signature({
  record,
}: {
  record: Pick<AuditEntry, 'name' | 'time'> | undefined;
}) {
  if (!record) return null;
  return (
    <div className={styles.signature}>
      <svg
        viewBox="0 0 130 32"
        width="91"
        height="25"
        role="img"
        aria-label={`${record.name}的示意签名`}
      >
        <title>示意签名</title>
        <path
          d={
            record.name === implementer
              ? 'M6 23 Q25 -2 17 21 T37 13 Q30 42 63 11 Q56 27 75 17 T116 14'
              : 'M5 23 Q13 14 31 5 L20 26 Q38 12 42 15 Q29 31 55 18 Q68 6 63 19 T96 16 Q104 21 121 13'
          }
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <div>{record.name}</div>
      <small>{timeLabel(record.time, true)}</small>
    </div>
  );
}

function Sheet({
  ticket,
  type,
  rows,
  legacy,
  part,
}: {
  ticket: Ticket;
  type: string;
  rows: TicketMeasure[];
  legacy: boolean;
  part?: number;
}) {
  const printableSignerIndices = (m: TicketMeasure) =>
    m.applicability
      ? activeSignerIndices(m)
      : m.signers.map((_, index) => index);
  const labelsFor = (m: TicketMeasure) =>
    printableSignerIndices(m).map((index) => itemName(m, index));
  const mixed =
    !legacy &&
    rows.some(
      (m) =>
        m.fields?.length ||
        new Set(labelsFor(m)).size < printableSignerIndices(m).length,
    );
  const labels = legacy
    ? ['确认人', '人员签字']
    : [...new Set(rows.flatMap(labelsFor))];
  return (
    <article className={styles.paper}>
      <h2>
        {type.endsWith('票')
          ? type
          : type === '动火'
            ? '二级动火票'
            : `${type}作业票`}
      </h2>
      <div className={styles.meta}>
        <span>票号　{type === '动火' ? ticketNumber : `DEMO-${type}-02`}</span>
        <span>作业单位　{unit}</span>
      </div>
      <h3>安全措施{part === 2 ? '（续）' : ''}</h3>
      <table>
        <thead>
          <tr>
            <th>序号 / 分组</th>
            <th>措施内容</th>
            <th>是否涉及</th>
            {mixed ? (
              <th>字段与签字记录</th>
            ) : (
              labels.map((label) => <th key={label}>{label}</th>)
            )}
          </tr>
        </thead>
        <tbody>
          {legacy
            ? legacyRows.map((m) => (
                <tr key={m.id}>
                  <td>
                    {(legacy ? legacyRows : ticket.measures).findIndex(
                      (row) => row.id === m.id,
                    ) + 1}
                    　{m.group}
                  </td>
                  <td>{m.text}</td>
                  <td>{m.applicability}</td>
                  <td>
                    <Signature
                      record={
                        m.confirmed
                          ? { name: m.confirmed, time: m.time }
                          : undefined
                      }
                    />
                  </td>
                  <td>
                    <Signature
                      record={
                        m.custom ? { name: m.custom, time: m.time } : undefined
                      }
                    />
                  </td>
                </tr>
              ))
            : rows.map((m) => (
                <tr key={m.id}>
                  <td>
                    {(legacy ? legacyRows : ticket.measures).findIndex(
                      (row) => row.id === m.id,
                    ) + 1}
                    　{m.group}
                  </td>
                  <td>
                    {part && m.id === 'A'
                      ? longContent[part - 1]
                      : preparedText(m)}
                    {m.ticketType && (
                      <div>
                        {[m.ticketType, m.level].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </td>
                  <td>{m.applicability}</td>
                  {mixed ? (
                    <td>
                      {displayFields(m, { includeUnselected: true }).map(
                        ({ kind, index }) => (
                          <div key={kind + String(index)}>
                            {kind === 'value' ? (
                              m.fields?.[index]?.value
                            ) : (
                              <>
                                {itemName(m, index)}
                                {(part !== 1 || m.id !== 'A') && (
                                  <Signature
                                    record={validSignature(ticket, m.id, index)}
                                  />
                                )}
                              </>
                            )}
                          </div>
                        ),
                      )}
                    </td>
                  ) : (
                    labels.map((label) => (
                      <td key={label}>
                        {(part !== 1 || m.id !== 'A') && (
                          <Signature
                            record={validSignature(
                              ticket,
                              m.id,
                              printableSignerIndices(m).find(
                                (index) => itemName(m, index) === label,
                              ) ?? -1,
                            )}
                          />
                        )}
                      </td>
                    ))
                  )}
                </tr>
              ))}
        </tbody>
      </table>
      {part && <footer>{part} / 2</footer>}
    </article>
  );
}

export default function Print() {
  const [scene, setScene] = useScene(states);
  const [other, setOther] = useState('');
  const params = new URLSearchParams(location.search);
  const live = params.get('from') === 'detail';
  const source = params.get('source');
  const legacy =
    scene === '历史票面' ||
    (scene === '动火票面' && live && source === '历史票');
  const ticket =
    scene === '动火票面' && live && (!source || source === '本票详情')
      ? readTicket()
      : demoTicket(
          scene === '未填写与不涉及' ||
            (scene === '动火票面' && source === '未签留白')
            ? 'empty'
            : 'complete',
        );
  const type =
    other ||
    (live && ticket.ticketType !== '动火作业'
      ? ticket.ticketType.replace(/作业$/, '')
      : scene === '高处票面'
        ? '高处'
        : '动火');
  if (scene === '未填写与不涉及' && ticket.measures[1])
    ticket.measures[1].applicability = '不涉及';
  if (type !== '动火' && !legacy && !live) {
    // Other ticket faces reuse the fictitious units and people with their own measure wording.
    for (const m of ticket.measures) {
      m.text = m.id === 'A' ? '核对作业区隔离标识' : '确认现场联络方式';
      m.blank = '';
    }
  }
  const error = scene === '模型无法识别' || scene === '读取失败';
  return (
    <Frame
      page="P14"
      scene={scene}
      states={states}
      onScene={(s) => {
        setOther('');
        setScene(s);
      }}
    >
      {error ? (
        <Alert
          type="error"
          showIcon
          title={
            scene === '读取失败'
              ? '读取失败，请重新读取。'
              : '无法识别本票使用的措施模型，请重新读取。'
          }
          action={
            <Button onClick={() => setScene('动火票面')}>重新读取</Button>
          }
        />
      ) : (
        <>
          <Flex justify="space-between" className={styles.toolbar}>
            <Space>
              <Typography.Text>票面</Typography.Text>
              <Select
                aria-label="票面"
                style={{ width: 160 }}
                options={printTypes.map((v) => ({
                  value: v,
                  label: v.endsWith('票') ? v : `${v}作业票`,
                }))}
                value={type}
                onChange={(v) => {
                  setScene(v === '高处' ? '高处票面' : '动火票面');
                  setOther(v);
                }}
              />
            </Space>
            <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
              打印
            </Button>
          </Flex>
          {scene === '长文跨页' ? (
            <>
              <Sheet
                ticket={ticket}
                type={type}
                rows={ticket.measures.slice(0, 1)}
                legacy={legacy}
                part={1}
              />
              <Sheet
                ticket={ticket}
                type={type}
                rows={ticket.measures}
                legacy={legacy}
                part={2}
              />
            </>
          ) : (
            <Sheet
              ticket={ticket}
              type={type}
              rows={ticket.measures}
              legacy={legacy}
            />
          )}
        </>
      )}
    </Frame>
  );
}
