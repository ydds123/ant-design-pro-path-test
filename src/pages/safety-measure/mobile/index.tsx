import { history, useLocation } from '@umijs/max';
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type Applicability,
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
  people,
  displayAttributes,
}: CardProps) {
  const [before, after] = row.text.split('（　）');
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
                disabled={row.applicability === '不涉及'}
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
            {(['涉及', '不涉及'] as const).map((value) => (
              <label className={styles.check} key={value}>
                <input
                  type="radio"
                  name={`applicability-${row.id}`}
                  checked={row.applicability === value}
                  onChange={() => apply(row.id, value)}
                  disabled={readOnly}
                />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {row.signers.map((signer, index) => {
          const key = keyOf({ id: row.id, signer: signer.key });
          const canSign =
            !readOnly && !signer.signed && row.applicability === '涉及';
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
                <span>{signer.name}</span>
              )}
              <span className={styles.signSpace} data-signed={signer.signed}>
                {signer.signed ? (
                  <SignatureImage variant={index} />
                ) : canSign && !selecting ? (
                  <button
                    type="button"
                    onClick={() => sign([{ id: row.id, signer: signer.key }])}
                  >
                    签字
                  </button>
                ) : (
                  <span
                    role="img"
                    aria-label={
                      row.applicability === '涉及'
                        ? '待签，签名栏为空'
                        : '签名栏为空'
                    }
                  />
                )}
              </span>
            </div>
          );
        })}
        {row.note && (
          <div className={styles.measureRow}>
            <span>现场提示</span>
            <span className={styles.note}>{row.note}</span>
          </div>
        )}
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
    name: '签字人',
    roles: [],
    signed: false,
  };
}

function NewMeasureForm({
  groups,
  currentGroup,
  cancel,
  add,
}: {
  groups: string[];
  currentGroup: string;
  cancel: () => void;
  add: (next: Measure) => void;
}) {
  const [ticket, setTicket] = useState('动火作业');
  const [level, setLevel] = useState('二级');
  const [group, setGroup] = useState(currentGroup);
  const [text, setText] = useState('');
  const [signers, setSigners] = useState(() => [createSigner()]);
  const [error, setError] = useState('');
  const [specified, setSpecified] = useState<string[]>([]);
  const levels = levelsFor(ticket);

  function updateSigner(key: string, edit: Partial<Signer>) {
    setSigners((all) =>
      all.map((item) => (item.key === key ? { ...item, ...edit } : item)),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !text.trim() ||
      (levels.length > 0 && !level) ||
      signers.some(
        (signer) =>
          !signer.name.trim() ||
          (specified.includes(signer.key) && signer.roles.length === 0),
      )
    ) {
      setError('请填写措施内容、适用级别及有效的签字人信息。');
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
      signers: signers.map((signer) => ({
        ...signer,
        name: signer.name.trim(),
      })),
    });
  }

  return (
    <div className={styles.formMain}>
      <form id="mobile-new-measure" className={styles.form} onSubmit={submit}>
        <h2>新增安全措施</h2>
        <label className={styles.field}>
          票种
          <select
            value={ticket}
            onChange={(event) => {
              const next = event.target.value;
              setTicket(next);
              if (!levelsFor(next).includes(level)) setLevel('');
            }}
          >
            {ticketOptions.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          作业级别
          <select
            value={level}
            disabled={!levels.length}
            onChange={(event) => setLevel(event.target.value)}
          >
            <option value="">{levels.length ? '请选择' : '—'}</option>
            {levels.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          分组
          <select
            value={group}
            onChange={(event) => setGroup(event.target.value)}
            disabled={!groups.length}
          >
            {(groups.length ? groups : ['现场新增措施']).map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          措施内容
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="请输入"
            rows={2}
          />
        </label>
        {signers.map((signer, index) => (
          <div key={signer.key} className={styles.signerFields}>
            <label className={styles.field}>
              签字人
              <input
                value={signer.name}
                onChange={(event) =>
                  updateSigner(signer.key, { name: event.target.value })
                }
              />
            </label>
            <fieldset className={styles.roleField}>
              <legend>关联角色</legend>
              <div className={styles.formChoices}>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`roles-${index}`}
                    checked={!specified.includes(signer.key)}
                    onChange={() => {
                      setSpecified((all) =>
                        all.filter((item) => item !== signer.key),
                      );
                      updateSigner(signer.key, { roles: [] });
                    }}
                  />
                  <span>不限角色</span>
                </label>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`roles-${index}`}
                    checked={specified.includes(signer.key)}
                    onChange={() => setSpecified((all) => [...all, signer.key])}
                  />
                  <span>指定角色</span>
                </label>
              </div>
              {specified.includes(signer.key) && (
                <div className={styles.formChoices}>
                  {roleOptions.map((role) => (
                    <label className={styles.check} key={role}>
                      <input
                        type="checkbox"
                        checked={signer.roles.includes(role)}
                        onChange={() =>
                          updateSigner(signer.key, {
                            roles: signer.roles.includes(role)
                              ? signer.roles.filter((item) => item !== role)
                              : [...signer.roles, role],
                          })
                        }
                      />
                      <span>{role}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            {index > 0 && (
              <button
                type="button"
                className={styles.fieldAction}
                onClick={() =>
                  setSigners((all) =>
                    all.filter((item) => item.key !== signer.key),
                  )
                }
              >
                删除签字人
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className={styles.fieldAction}
          onClick={() => setSigners((all) => [...all, createSigner()])}
        >
          ＋ 添加签字人
        </button>
        {error && (
          <p role="alert" className={styles.formError}>
            {error}
          </p>
        )}
        <div className={styles.formActions}>
          <button type="button" onClick={cancel}>
            取消
          </button>
          <button type="submit">确认</button>
        </div>
      </form>
    </div>
  );
}

function initialSigning(scene: Scene, rows: Measure[]) {
  return scene === 'identify'
    ? available(rows, initialGroups[0]).slice(0, 1)
    : [];
}

function revocationNotice(row: Measure) {
  return `措施「${row.text}」的适用性已修改，原签字已作废。`;
}

export default function SafetyMeasureMobile() {
  const query = new URLSearchParams(useLocation().search);
  const [scene] = useState(() => readScene(query));
  const [rows, setRows] = useState(() => setupMeasures(scene));
  const [groups, setGroups] = useState(initialGroups);
  const [group, setGroup] = useState(groups[0]);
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
  const [pending, setPending] = useState(() => initialSigning(scene, rows));
  const [notice, setNotice] = useState(
    scene === 'revoked' ? revocationNotice(rows[0]) : '',
  );
  const [candidate, setCandidate] = useState<Signer>();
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
      setNotice(revocationNotice(row));
    } else setNotice('');
    setRows((all) =>
      all.map((item) =>
        item.id === id
          ? {
              ...item,
              applicability,
              signers: item.signers.map((signer) => ({
                ...signer,
                signed: false,
              })),
            }
          : item,
      ),
    );
  }

  function fill(id: string, blank: string) {
    if (!locked)
      setRows((all) =>
        all.map((item) => (item.id === id ? { ...item, blank } : item)),
      );
  }

  function sign(keys: Key[]) {
    if (locked || keys.length === 0) return;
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
              : '安全措施确认'
        }
        status={screen === 'handling' ? status : undefined}
        back={goBack}
        form={screen === 'add' ? 'mobile-new-measure' : undefined}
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
