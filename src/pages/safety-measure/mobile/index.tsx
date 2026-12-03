import { history, useLocation } from '@umijs/max';
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { applicabilityOptions } from '../applicability';
import { blankMarker, contentKind, contentParts } from '../measureContent';
import {
  baseRows,
  type Measure as ConfiguredMeasure,
  loadDemo,
} from '../shared';
import {
  type Applicability,
  activeSigners,
  available,
  availableNames,
  initialGroups,
  type Key,
  keyOf,
  levelsFor,
  type Measure,
  nodeStatus,
  roleOptions,
  type Scene,
  type Signer,
  scenes,
  setupMeasures,
  ticketOptions,
  writeSignatures,
} from './demo';
import styles from './mobile.module.css';

type Screen = 'handling' | 'add' | 'identify' | 'detail';
type Panel = 'choose' | 'select' | 'people' | '';

function readScene(search: URLSearchParams): Scene {
  const initial = search.get('scene');
  return scenes.find((item) => item === initial) || 'ready';
}

function readScreen(scene: Scene): Screen {
  if (scene === 'add' || scene === 'identify' || scene === 'detail')
    return scene;
  return 'handling';
}

function StatusBar() {
  return (
    <div aria-hidden="true" className={styles.statusbar}>
      <span className={styles.clock}>2:16</span>
      <span className={styles.island}>
        <i />
      </span>
      <div className={styles.connection}>
        <span className={styles.signal}>
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>5G</span>
        <span className={styles.signal}>
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>5G</span>
        <span className={styles.wifi}>
          <i />
        </span>
        <span className={styles.battery}>
          <i />
        </span>
      </div>
    </div>
  );
}

function Header({
  title,
  status,
  back,
  submit,
  form,
  disabled,
}: {
  title: string;
  status?: string;
  back: () => void;
  submit?: () => void;
  form?: string;
  disabled?: boolean;
}) {
  return (
    <header className={styles.header}>
      <StatusBar />
      <div className={styles.toolbar}>
        <button
          type="button"
          aria-label="返回"
          className={styles.back}
          onClick={back}
        >
          <span className={styles.backLine} aria-hidden="true" />
        </button>
        <h1>{title}</h1>
        {status && (
          <span className={styles.status} aria-live="polite">
            {status}
          </span>
        )}
        {(submit || form) && (
          <button
            type={form ? 'submit' : 'button'}
            className={styles.submit}
            form={form}
            disabled={disabled}
            onClick={submit}
          >
            提交
          </button>
        )}
      </div>
    </header>
  );
}

function SignatureImage({ variant }: { variant: number }) {
  const target = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = target.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#242938';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (variant % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(9, 37);
      ctx.bezierCurveTo(38, 29, 36, 10, 31, 10);
      ctx.bezierCurveTo(27, 10, 19, 30, 27, 33);
      ctx.bezierCurveTo(39, 37, 43, 16, 47, 20);
      ctx.bezierCurveTo(52, 26, 39, 31, 55, 31);
      ctx.bezierCurveTo(65, 30, 61, 20, 72, 19);
      ctx.bezierCurveTo(64, 24, 65, 40, 87, 30);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(9, 31);
      ctx.bezierCurveTo(25, 17, 39, 11, 34, 25);
      ctx.bezierCurveTo(29, 31, 27, 39, 35, 36);
      ctx.bezierCurveTo(49, 26, 52, 11, 53, 17);
      ctx.bezierCurveTo(46, 36, 56, 34, 62, 28);
      ctx.bezierCurveTo(65, 24, 74, 16, 75, 25);
      ctx.bezierCurveTo(73, 33, 77, 34, 88, 29);
      ctx.stroke();
    }
  }, [variant]);
  return (
    <canvas
      ref={target}
      className={styles.signature}
      width={96}
      height={51}
      role="img"
      aria-label="签名图片"
    />
  );
}

type CardProps = {
  row: Measure;
  number: number;
  readOnly: boolean;
  checked: Set<string>;
  offered: Set<string>;
  selecting: boolean;
  select: (key: string) => void;
  apply: (id: string, value: Applicability) => void;
  fill: (id: string, value: string) => void;
  sign: (keys: Key[]) => void;
  clear: (id: string, signer: string) => void;
  people: (signer: Signer) => void;
  displayAttributes: boolean;
};

function MeasureCard({
  row,
  number,
  readOnly,
  checked,
  offered,
  selecting,
  select,
  apply,
  fill,
  sign,
  clear,
  people,
  displayAttributes,
}: CardProps) {
  const [before, ...tail] = contentParts(row.text);
  const after = tail.length ? tail.join(blankMarker) : undefined;
  const rowLocked = row.signers.some((signer) => signer.signed);
  return (
    <article
      className={styles.card}
      aria-label={`第 ${number} 条安全措施`}
      data-measure={row.id}
    >
      <h2>
        {number}.{' '}
        {row.blank !== undefined && after !== undefined ? (
          <>
            {before}（
            {readOnly ? (
              <span className={styles.blankValue}>{row.blank || '　'}</span>
            ) : (
              <input
                aria-label={`第 ${number} 条措施填空`}
                className={styles.inlineInput}
                placeholder="　"
                value={row.blank}
                onChange={(event) => fill(row.id, event.target.value)}
                disabled={row.applicability === '不涉及' || rowLocked}
              />
            )}
            ）{after}
          </>
        ) : (
          row.text
        )}
      </h2>
      <div className={styles.cardBody}>
        <fieldset className={styles.applicability}>
          <legend>是否涉及</legend>
          <div className={styles.checks}>
            {applicabilityOptions.map((value) => (
              <label className={styles.check} key={value}>
                <input
                  type="radio"
                  name={`applicability-${row.id}`}
                  checked={row.applicability === value}
                  onChange={() => apply(row.id, value)}
                  disabled={readOnly || rowLocked}
                />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {rowLocked && !readOnly && (
          <p className={styles.lockedHint}>
            已有签字，清除本条全部签字后可修改
          </p>
        )}

        {row.applicability &&
          activeSigners(row).map((signer, index) => {
            const key = keyOf({ id: row.id, signer: signer.key });
            const canSign = !readOnly && !signer.signed;
            return (
              <div className={styles.measureRow} key={signer.key}>
                {offered.has(key) && (
                  <label className={styles.batchCheck}>
                    <input
                      type="checkbox"
                      aria-label={`勾选第 ${number} 条${signer.name}`}
                      checked={checked.has(key)}
                      onChange={() => select(key)}
                    />
                  </label>
                )}
                {canSign && signer.roles.length > 0 && !selecting ? (
                  <button
                    type="button"
                    className={styles.signerName}
                    aria-label={`查看可签人员 · ${signer.name}`}
                    onClick={() => people(signer)}
                  >
                    {signer.name}
                  </button>
                ) : (
                  <span className={styles.signerName}>{signer.name}</span>
                )}
                <div className={styles.signerAction}>
                  {signer.roles.length > 0 && (
                    <span className={styles.signerRoles}>
                      {signer.roles.join('、')}
                    </span>
                  )}
                  <span
                    className={styles.signSpace}
                    data-signed={signer.signed}
                  >
                    {signer.signed ? (
                      <span className={styles.signatureWrap}>
                        <SignatureImage variant={index} />
                        {!readOnly && (
                          <button
                            type="button"
                            className={styles.signatureClose}
                            aria-label={`关闭${signer.name}的签字`}
                            title="关闭签字"
                            onClick={() => clear(row.id, signer.key)}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ) : canSign && !selecting ? (
                      <button
                        type="button"
                        onClick={() =>
                          sign([{ id: row.id, signer: signer.key }])
                        }
                      >
                        签字
                      </button>
                    ) : (
                      <span role="img" aria-label="待签，签名栏为空" />
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        {row.notes?.map(({ key, name, value }) => (
          <div key={key} className={styles.measureRow}>
            <span>{name}</span>
            <span className={styles.note}>{value}</span>
          </div>
        ))}
        {displayAttributes && row.ticket && (
          <div className={styles.measureRow}>
            <span>票种</span>
            <span className={styles.note}>
              {[row.ticket, row.level].filter(Boolean).join(' · ')}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

function Dialog({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className={styles.backdrop}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={styles.dialog}
      >
        <h2>{label}</h2>
        {children}
      </section>
    </div>
  );
}

let nextDemoId = 100;
function createSigner(): Signer {
  return {
    key: `signer-${++nextDemoId}`,
    name: '确认人',
    roles: [],
    signed: false,
    applicabilityOptions: [...applicabilityOptions],
  };
}

function NewMeasureForm({
  groups,
  currentGroup,
  defaultTicket,
  defaultLevel,
  cancel,
  add,
}: {
  groups: string[];
  currentGroup: string;
  defaultTicket: string;
  defaultLevel: string;
  cancel: () => void;
  add: (next: Measure) => void;
}) {
  const [ticket, setTicket] = useState(defaultTicket);
  const [level, setLevel] = useState(() => {
    const options = levelsFor(defaultTicket);
    return options.includes(defaultLevel) ? defaultLevel : (options[0] ?? '');
  });
  const [group, setGroup] = useState(currentGroup);
  const [text, setText] = useState('');
  const [signers, setSigners] = useState(() => [createSigner()]);
  const [error, setError] = useState('');
  const [specified, setSpecified] = useState<string[]>([]);
  const [picker, setPicker] = useState<'ticket' | 'level' | 'group' | ''>('');
  const [editing, setEditing] = useState('');
  const [rolePage, setRolePage] = useState(false);
  const [roleDraft, setRoleDraft] = useState<string[]>([]);
  const levels = levelsFor(ticket);
  const editingSigner = signers.find((signer) => signer.key === editing);
  const pickerOptions =
    picker === 'ticket'
      ? ticketOptions
      : picker === 'level'
        ? levels
        : picker === 'group'
          ? groups.length
            ? groups
            : ['现场新增措施']
          : [];
  const pickerValue =
    picker === 'ticket' ? ticket : picker === 'level' ? level : group;
  const pickerTitle =
    picker === 'ticket'
      ? '选择票种'
      : picker === 'level'
        ? '选择作业级别'
        : '选择分组';

  function updateSigner(key: string, edit: Partial<Signer>) {
    setSigners((all) =>
      all.map((item) => (item.key === key ? { ...item, ...edit } : item)),
    );
  }

  function selectOption(value: string) {
    if (picker === 'ticket') {
      setTicket(value);
      if (!levelsFor(value).includes(level)) setLevel('');
    } else if (picker === 'level') {
      setLevel(value);
    } else {
      setGroup(value);
    }
    setPicker('');
  }

  function addSigner() {
    const next = createSigner();
    setSigners((all) => [...all, next]);
    setRolePage(false);
    setEditing(next.key);
  }

  function removeSigner(key: string) {
    if (signers.length <= 1) return;
    setSigners((all) => all.filter((item) => item.key !== key));
    setSpecified((all) => all.filter((item) => item !== key));
    setRolePage(false);
    setEditing('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !text.trim() ||
      (levels.length > 0 && !level) ||
      signers.some(
        (signer) =>
          !signer.name.trim() ||
          !signer.applicabilityOptions?.length ||
          (specified.includes(signer.key) && signer.roles.length === 0),
      )
    ) {
      setError('请填写措施内容、适用级别、适用范围及有效的签字人信息。');
      return;
    }
    if (Array.from(text.trim()).length > 256) {
      setError('措施内容超过 256 字，请修改。');
      return;
    }
    add({
      id: `new-${++nextDemoId}`,
      group: group || '现场新增措施',
      ticket,
      level,
      text: text.trim(),
      applicability: '',
      blank: contentKind(text) === '填空' ? '' : undefined,
      signers: signers.map((signer) => ({
        ...signer,
        name: signer.name.trim(),
      })),
    });
  }

  return (
    <div className={styles.formMain}>
      <form
        id="mobile-new-measure"
        className={styles.addForm}
        onSubmit={submit}
      >
        <div className={styles.addScroll}>
          <section className={styles.addCard}>
            <button
              type="button"
              className={styles.addRow}
              onClick={() => setPicker('ticket')}
            >
              <span>票种</span>
              <span className={styles.addRowValue}>
                {ticket}
                <i className={styles.chevron} aria-hidden="true">
                  ›
                </i>
              </span>
            </button>
            <button
              type="button"
              className={styles.addRow}
              disabled={!levels.length}
              onClick={() => setPicker('level')}
            >
              <span>作业级别</span>
              <span className={styles.addRowValue}>
                {levels.length ? level || '请选择' : '—'}
                <i className={styles.chevron} aria-hidden="true">
                  ›
                </i>
              </span>
            </button>
            <button
              type="button"
              className={styles.addRow}
              onClick={() => setPicker('group')}
            >
              <span>分组</span>
              <span className={styles.addRowValue}>
                {group || '现场新增措施'}
                <i className={styles.chevron} aria-hidden="true">
                  ›
                </i>
              </span>
            </button>
          </section>

          <section className={styles.addCard}>
            <div className={styles.addCardHead}>
              <h2>措施内容</h2>
              <button
                type="button"
                className={styles.addLink}
                onClick={() => setText((current) => `${current}${blankMarker}`)}
              >
                ＋ 插入填空
              </button>
            </div>
            <textarea
              className={styles.addTextarea}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="请输入措施内容"
              rows={4}
            />
          </section>

          <section className={styles.addCard}>
            <h2 className={styles.addCardTitle}>签字人</h2>
            <div className={styles.signerList}>
              {signers.map((signer) => (
                <button
                  type="button"
                  key={signer.key}
                  className={styles.signerRow}
                  onClick={() => {
                    setRolePage(false);
                    setEditing(signer.key);
                  }}
                >
                  <span className={styles.signerRowMain}>
                    <span className={styles.signerRowName}>
                      {signer.name.trim() || '未命名签字人'}
                    </span>
                    <span className={styles.signerRowScope}>
                      适用范围：
                      {signer.applicabilityOptions?.length
                        ? signer.applicabilityOptions.join('、')
                        : '未选择'}
                    </span>
                  </span>
                  <span className={styles.signerRowRole}>
                    {signer.roles.length ? signer.roles.join('、') : '不限角色'}
                    <i className={styles.chevron} aria-hidden="true">
                      ›
                    </i>
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className={styles.addSigner}
              onClick={addSigner}
            >
              ＋ 新增签字人
            </button>
          </section>

          {error && (
            <p role="alert" className={styles.formError}>
              {error}
            </p>
          )}
        </div>
        <div className={styles.addActions}>
          <button type="button" className={styles.addCancel} onClick={cancel}>
            取消
          </button>
          <button type="submit" className={styles.addConfirm}>
            签字确认
          </button>
        </div>
      </form>

      {picker && (
        <div className={styles.sheetBackdrop} onClick={() => setPicker('')}>
          <section
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label={pickerTitle}
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className={styles.sheetTitle}>{pickerTitle}</h2>
            <div className={styles.pickerList}>
              {pickerOptions.map((option) => (
                <button
                  type="button"
                  key={option}
                  className={styles.pickerOption}
                  aria-pressed={pickerValue === option}
                  onClick={() => selectOption(option)}
                >
                  <span>{option || '—'}</span>
                  {pickerValue === option && (
                    <span className={styles.pickerCheck} aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={styles.sheetCancel}
              onClick={() => setPicker('')}
            >
              取消
            </button>
          </section>
        </div>
      )}

      {editingSigner && (
        <div className={styles.sheetBackdrop} onClick={() => setEditing('')}>
          <section
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="编辑签字人"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className={styles.sheetTitle}>编辑签字人</h2>
            <label className={styles.field}>
              签字人
              <input
                value={editingSigner.name}
                onChange={(event) =>
                  updateSigner(editingSigner.key, { name: event.target.value })
                }
              />
            </label>
            <fieldset className={styles.roleField}>
              <legend>关联角色</legend>
              <div className={styles.formChoices}>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`edit-roles-${editingSigner.key}`}
                    checked={!specified.includes(editingSigner.key)}
                    onChange={() => {
                      setSpecified((all) =>
                        all.filter((item) => item !== editingSigner.key),
                      );
                      setRolePage(false);
                      updateSigner(editingSigner.key, { roles: [] });
                    }}
                  />
                  <span>不限角色</span>
                </label>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`edit-roles-${editingSigner.key}`}
                    checked={specified.includes(editingSigner.key)}
                    onChange={() => {
                      setSpecified((all) => [...all, editingSigner.key]);
                      setRoleDraft(editingSigner.roles);
                      setRolePage(true);
                    }}
                  />
                  <span>指定角色</span>
                </label>
              </div>
              {specified.includes(editingSigner.key) && (
                <div className={styles.multiSelect}>
                  <button
                    type="button"
                    className={styles.multiSelectTrigger}
                    onClick={() => {
                      setRoleDraft(editingSigner.roles);
                      setRolePage(true);
                    }}
                  >
                    <span
                      className={
                        editingSigner.roles.length
                          ? styles.multiSelectValue
                          : styles.multiSelectPlaceholder
                      }
                    >
                      {editingSigner.roles.length
                        ? editingSigner.roles.join('、')
                        : '请选择角色'}
                    </span>
                    <i className={styles.chevron} aria-hidden="true">
                      ›
                    </i>
                  </button>
                </div>
              )}
            </fieldset>
            <fieldset className={styles.roleField}>
              <legend>适用范围</legend>
              <div className={styles.formChoices}>
                {applicabilityOptions.map((scope) => (
                  <label className={styles.check} key={scope}>
                    <input
                      type="checkbox"
                      checked={editingSigner.applicabilityOptions?.includes(
                        scope,
                      )}
                      onChange={() =>
                        updateSigner(editingSigner.key, {
                          applicabilityOptions:
                            editingSigner.applicabilityOptions?.includes(scope)
                              ? editingSigner.applicabilityOptions.filter(
                                  (item) => item !== scope,
                                )
                              : [
                                  ...(editingSigner.applicabilityOptions ?? []),
                                  scope,
                                ],
                        })
                      }
                    />
                    <span>{scope}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={styles.sheetActions}>
              {signers.length > 1 ? (
                <button
                  type="button"
                  className={styles.sheetDanger}
                  onClick={() => removeSigner(editingSigner.key)}
                >
                  删除
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                className={styles.sheetDone}
                onClick={() => setEditing('')}
              >
                完成
              </button>
            </div>
          </section>
        </div>
      )}

      {rolePage && editingSigner && (
        <div className={styles.rolePage}>
          <Header title="选择角色" back={() => setRolePage(false)} />
          <div className={styles.rolePageContent}>
            <section className={styles.addCard}>
              <h2 className={styles.addCardTitle}>可选角色</h2>
              {roleOptions.map((role) => (
                <label className={styles.rolePageRow} key={role}>
                  <span>{role}</span>
                  <input
                    type="checkbox"
                    checked={roleDraft.includes(role)}
                    onChange={() =>
                      setRoleDraft((all) =>
                        all.includes(role)
                          ? all.filter((item) => item !== role)
                          : [...all, role],
                      )
                    }
                  />
                </label>
              ))}
            </section>
            <p className={styles.rolePageHint}>
              已选 {roleDraft.length} 个角色，至少选择一个。
            </p>
          </div>
          <div className={styles.addActions}>
            <button
              type="button"
              className={styles.addCancel}
              onClick={() => setRolePage(false)}
            >
              取消
            </button>
            <button
              type="button"
              className={styles.addConfirm}
              disabled={!roleDraft.length}
              onClick={() => {
                updateSigner(editingSigner.key, { roles: roleDraft });
                setRolePage(false);
              }}
            >
              确定
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function configuredMeasures(configId: string | null): Measure[] {
  const configurations = loadDemo<ConfiguredMeasure[]>(
    'rows:primary',
    baseRows,
  );
  const permit = loadDemo('runtime-permit-type', {
    ticketType: '动火作业',
    level: '二级',
  });
  return configurations
    .filter(
      (row) =>
        row.viewable !== false &&
        (configId
          ? row.id === configId
          : row.ticket === permit.ticketType &&
            (!permit.level || row.levels.includes(permit.level))),
    )
    .map((row) => ({
      id: row.id,
      group: row.group || '未分组',
      text: row.text,
      applicability: '',
      blank: contentKind(row.text) === '填空' ? '' : undefined,
      notes: row.fields?.map(({ name, value }, index) => ({
        key: `field-${index}`,
        name,
        value,
      })),
      ticket: row.ticket,
      level: row.levels.includes(permit.level) ? permit.level : undefined,
      signers: row.signers.map((roles, index) => ({
        key: `signer-${index}`,
        name: row.signerNames?.[index] || '确认人',
        roles: roles.filter((role) => role !== '不限角色'),
        signed: false,
        applicabilityOptions: row.signerApplicabilities?.[index],
      })),
    }));
}

export default function SafetyMeasureMobile() {
  const query = new URLSearchParams(useLocation().search);
  const [scene] = useState(() => readScene(query));
  const fromConfig = query.get('source') === 'config';
  const [rows, setRows] = useState(() =>
    fromConfig
      ? configuredMeasures(query.get('configId'))
      : setupMeasures(scene),
  );
  const [groups, setGroups] = useState(() =>
    fromConfig ? [...new Set(rows.map((row) => row.group))] : initialGroups,
  );
  const [group, setGroup] = useState(groups[0] ?? '');
  const [screen, setScreen] = useState(() => readScreen(scene));
  const [panel, setPanel] = useState<Panel>(
    scene === 'choose' || scene === 'select' ? scene : '',
  );
  const [picked, setPicked] = useState(scene === 'select' ? '制定人' : '');
  const [checked, setChecked] = useState(
    () =>
      new Set(
        scene === 'select' ? available(rows, group, '制定人').map(keyOf) : [],
      ),
  );
  const [pending, setPending] = useState(() =>
    scene === 'identify' ? available(rows, group).slice(0, 1) : [],
  );
  const [notice, setNotice] = useState('');
  const [candidate, setCandidate] = useState<Signer>();
  const permit = loadDemo('runtime-permit-type', {
    ticketType: '动火作业',
    level: '二级',
  });
  const current = rows.find((row) => row.group === group && row.ticket);
  const defaultAddTicket =
    current?.ticket ??
    rows.find((row) => row.ticket)?.ticket ??
    permit.ticketType;
  const defaultAddLevel =
    current?.level ?? rows.find((row) => row.ticket)?.level ?? permit.level;
  const [recognition, setRecognition] = useState<'idle' | 'fail' | 'success'>(
    'idle',
  );
  const exporting = query.get('export') === '1';
  const status = nodeStatus(rows);
  const locked = status === '已完成';
  const readOnly = locked || screen === 'detail';
  const selected = available(rows, group, picked).filter((item) =>
    checked.has(keyOf(item)),
  );
  const offered = new Set(
    panel === 'select' && picked
      ? available(rows, group, picked).map(keyOf)
      : [],
  );

  function resetBatch() {
    setPanel('');
    setPicked('');
    setChecked(new Set());
  }

  function goBack() {
    if (screen === 'handling') {
      history.push('/prd-preview/safety-measure');
      return;
    }
    if (screen === 'identify' && recognition === 'success') resetBatch();
    setScreen('handling');
  }

  function apply(id: string, applicability: Applicability) {
    if (locked) return;
    const row = rows.find((item) => item.id === id);
    if (!row || row.applicability === applicability) return;
    if (row.signers.some((signer) => signer.signed)) {
      setNotice('该措施已有签字，请清除全部签字后再修改。');
      return;
    }
    resetBatch();
    setNotice('');
    setRows((all) =>
      all.map((item) => (item.id === id ? { ...item, applicability } : item)),
    );
  }

  function clearSignature(id: string, signer: string) {
    if (locked) return;
    setRows((all) =>
      all.map((row) =>
        row.id === id
          ? {
              ...row,
              signers: row.signers.map((item) =>
                item.key === signer ? { ...item, signed: false } : item,
              ),
            }
          : row,
      ),
    );
    setNotice('');
  }

  function fill(id: string, blank: string) {
    if (locked) return;
    const row = rows.find((item) => item.id === id);
    if (row?.signers.some((signer) => signer.signed)) return;
    setRows((all) =>
      all.map((item) => (item.id === id ? { ...item, blank } : item)),
    );
  }

  function sign(keys: Key[]) {
    if (locked || keys.length === 0) return;
    const unfilled = keys.some((key) => {
      const row = rows.find((item) => item.id === key.id);
      return (
        row?.applicability === '涉及' &&
        row.blank !== undefined &&
        !row.blank.trim()
      );
    });
    if (unfilled) {
      setNotice('请填写本条措施的全部填空后再签字。');
      return;
    }
    setPending(keys);
    setRecognition('idle');
    setScreen('identify');
  }

  function confirmIdentity() {
    if (recognition === 'success' || locked || pending.length === 0) return;
    const valid = new Set(available(rows, group).map(keyOf));
    if (pending.some((item) => !valid.has(keyOf(item)))) {
      setRecognition('fail');
      return;
    }
    setRows((old) => writeSignatures(old, pending));
    setRecognition('success');
    setNotice('签字成功');
    resetBatch();
  }

  function choose(name: string) {
    setPicked(name);
    setChecked(new Set(available(rows, group, name).map(keyOf)));
    setPanel('select');
  }

  function toggle(key: string) {
    const keys = new Set(checked);
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    setChecked(keys);
  }

  function add(next: Measure) {
    if (locked) return;
    setRows((all) => [...all, next]);
    if (!groups.includes(next.group)) setGroups((all) => [...all, next.group]);
    setGroup(next.group);
    setScreen('handling');
    setNotice('');
  }

  function showPeople(signer: Signer) {
    setCandidate(signer);
    setPanel('people');
  }

  return (
    <main
      className={styles.phone}
      data-mobile-scene={scene}
      data-mobile-screen={screen}
      data-node-status={status}
    >
      <Header
        title={
          screen === 'identify'
            ? '人员识别'
            : screen === 'detail'
              ? '安全措施详情'
              : screen === 'add'
                ? '新增安全措施'
                : '安全措施确认'
        }
        status={screen === 'handling' ? status : undefined}
        back={goBack}
        submit={
          screen === 'handling'
            ? () =>
                setNotice(
                  locked ? '安全措施已确认完成。' : '本页填写内容已暂存。',
                )
            : undefined
        }
        disabled={locked && screen === 'handling'}
      />

      {screen === 'add' ? (
        <NewMeasureForm
          groups={groups}
          currentGroup={group}
          defaultTicket={defaultAddTicket}
          defaultLevel={defaultAddLevel}
          cancel={goBack}
          add={add}
        />
      ) : screen === 'identify' ? (
        <div className={styles.identity}>
          <section className={styles.identityCard} aria-live="polite">
            <div aria-hidden="true" className={styles.identityIcon}>
              <span />
            </div>
            {recognition === 'success' ? (
              <>
                <h2>签字成功</h2>
                <button
                  type="button"
                  onClick={goBack}
                  className={styles.mainButton}
                >
                  返回安全措施
                </button>
              </>
            ) : (
              <>
                <h2>
                  {recognition === 'fail' ? '人员识别失败' : '请完成人员识别'}
                </h2>
                <div className={styles.identityActions}>
                  <button type="button" onClick={goBack}>
                    取消
                  </button>
                  {!exporting && (
                    <button
                      type="button"
                      className={styles.mainButton}
                      onClick={confirmIdentity}
                    >
                      模拟识别成功
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        <>
          <nav aria-label="安全措施分组" className={styles.tabs}>
            {groups.map((item) => (
              <button
                type="button"
                key={item}
                aria-pressed={item === group}
                onClick={() => {
                  setGroup(item);
                  resetBatch();
                }}
              >
                {item}
              </button>
            ))}
          </nav>
          <div className={styles.scroll} key={group}>
            {!rows.length && (
              <p className={styles.notice}>未匹配到安全措施，可现场新增。</p>
            )}
            {screen === 'handling' && (locked || notice) && (
              <p
                role="status"
                className={styles.notice}
                data-notice-tone={
                  notice.startsWith('措施「') ? 'warning' : 'info'
                }
              >
                {locked ? '安全措施已确认完成，当前节点只读。' : notice}
              </p>
            )}
            {rows
              .filter((item) => item.group === group)
              .map((row, index) => (
                <MeasureCard
                  key={row.id}
                  row={row}
                  number={index + 1}
                  readOnly={readOnly}
                  offered={offered}
                  selecting={panel === 'select'}
                  checked={checked}
                  select={toggle}
                  apply={apply}
                  fill={fill}
                  sign={sign}
                  clear={clearSignature}
                  people={showPeople}
                  displayAttributes={screen === 'detail'}
                />
              ))}
          </div>
          {screen === 'handling' && (
            <footer className={styles.footer}>
              <button
                type="button"
                className={styles.addButton}
                disabled={locked}
                onClick={() => {
                  resetBatch();
                  setScreen('add');
                }}
              >
                <span aria-hidden="true">+</span>新增
              </button>
              <div className={styles.batchFooter}>
                {panel === 'select' && (
                  <span className={styles.total} aria-live="polite">
                    将签 {selected.length} 项
                  </span>
                )}
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (!availableNames(rows, group).length) {
                      setNotice('当前没有可签项。');
                      return;
                    }
                    setPanel('choose');
                  }}
                >
                  批量签字
                </button>
              </div>
              <button
                type="button"
                className={styles.mainButton}
                disabled={locked || !selected.length || panel !== 'select'}
                onClick={() => sign(selected)}
              >
                签字确认
              </button>
            </footer>
          )}
        </>
      )}

      {panel === 'choose' && screen === 'handling' && (
        <Dialog label="选择签字栏">
          <div className={styles.chooseList}>
            {availableNames(rows, group).map((name) => (
              <button
                type="button"
                className={styles.chooseOption}
                key={name}
                onClick={() => choose(name)}
              >
                <span aria-hidden="true" />
                {name}
              </button>
            ))}
          </div>
          <div className={styles.formActions}>
            <button type="button" onClick={resetBatch}>
              取消
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'people' && candidate && screen === 'handling' && (
        <Dialog label="查看可签人员">
          <div className={styles.chooseList}>
            <p>演示签署员甲 · 示例作业组</p>
          </div>
          <div className={styles.formActions}>
            <button type="button" onClick={() => setPanel('')}>
              关闭
            </button>
          </div>
        </Dialog>
      )}
      <div className={styles.home} aria-hidden="true">
        <span />
      </div>
    </main>
  );
}
